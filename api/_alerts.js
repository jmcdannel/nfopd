// Powder alerts: decides who hears about which resort. api/alerts.js runs it every half hour.
//
// A device is checked from 6:00 to 8:59 am in its own time zone and gets at most one alert a day. A favorite counts when
//   - the resort reports at least the device's threshold (6" by default) in the last 24 hours, or
//   - the NFOPD blend expects at least that much in the next 24.
// Checking all morning means a report posted at 7 still gets through when nothing was up at 6.
const { RBYID, blendOf, reportFor, readReport, setFor, round, fmtIn, ft2m } = require('./_resorts');

const FROM = 6, TO = 9;

function localTime(now, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}
const due = (sub, now) => { const { hour } = localTime(now, sub.tz); return hour >= FROM && hour < TO; };

// What is known about one resort: { fell, coming } in inches, null when unknown.
// Some resorts leave an old storm total up for days. A report is dropped when even the snowiest model has less than a
// quarter of it falling in the same 24 hours.
function facts(report, models) {
  const next = blendOf(models.next)?.v, past = Object.values(models.past), said = report?.new24;
  const believable = said > 0 && past.length > 0 && Math.max(...past) >= said / 4;
  return { fell: believable ? said : null, coming: next == null ? null : round(next, 1) };
}

// The notification for one device, or null when none of its favorites qualify. The biggest number leads.
function message(sub, byId, day) {
  const best = x => Math.max(x.fell ?? 0, x.coming ?? 0);
  const hits = sub.favs.map(id => ({ r: RBYID[id], ...byId[id] })).filter(x => x.r && best(x) >= sub.min).sort((a, b) => best(b) - best(a));
  if (!hits.length) return null;
  const line = x => {
    const fell = x.fell >= 1 ? `${fmtIn(x.fell)}" new` : '', coming = x.coming >= 1 ? `${fmtIn(x.coming)}" ${fell ? 'more ' : ''}expected in the next 24 hours` : '';
    return `${x.r.name}: ${[fell, coming].filter(Boolean).join(', ')}`;
  };
  const more = hits.length - 3;
  return {
    title: hits[0].fell >= sub.min ? 'Powder day' : 'Powder on the way',
    body: hits.slice(0, 3).map(line).join('\n') + (more > 0 ? `\nand ${more} more` : ''),
    url: hits.length === 1 ? `/#${hits[0].r.id}` : '/#home', tag: `powder-${day}`,
  };
}

// A report's snow numbers and its own timestamp, as one string. Null when there is too little to tell two reports apart.
const mark = (r, v) => (v?.updated || v?.season != null ? JSON.stringify([r.id, ...['new24', 'overnight', 'new48', 'new7d', 'base', 'summit', 'season', 'updated'].map(k => v[k] ?? null)]) : null);
const OLD = 18 * 36e5;

// Runs fn over items, a few at a time.
async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { while (queue.length) await fn(queue.shift()); }));
}

// Models and reports for a set of resorts. A resort whose models fail is left out, so the next run tries it again.
// A report that hasn't changed since the morning before is yesterday's snow, so its total is ignored.
async function lookUp(ids, { now, store, computeNow, cached, read = r => { const a = reportFor(r); return a ? readReport(a) : null; }, log }) {
  const groups = {}, byId = {};
  for (const id of ids) { const r = RBYID[id]; if (r) (groups[setFor(r)] ??= []).push(r); }
  for (const [set, all] of Object.entries(groups)) for (let i = 0; i < all.length; i += 40) {
    const list = all.slice(i, i + 40), q = { set, lat: list.map(r => r.flat.toFixed(4)), lon: list.map(r => r.flon.toFixed(4)), elev: list.map(r => Math.round(ft2m(r.summit))) };
    try {
      const rows = await computeNow(q);
      await pool(list.map((r, k) => [r, rows[k]]), 6, async ([r, models]) => {
        const report = await cached(`alert-report|${r.id}`, 600, async () => { const v = await read(r); return { new24: v?.new24 ?? null, mark: mark(r, v) }; }).then(h => (h.stale ? null : h.value), e => { log(`report ${r.id}: ${e.message}`); return null; });
        const seen = report?.new24 > 0 && report.mark ? await store.firstSeen(report.mark, now).catch(e => { log(`report ${r.id}: ${e.message}`); return now; }) : now;
        byId[r.id] = facts(now - seen > OLD ? null : report, models);
      });
    } catch (e) { log(`models ${set}: ${e.message}`); }
  }
  return byId;
}

async function run({ now = Date.now(), store, send, gone, log = console.error, ...sources }) {
  const subs = (await store.allSubs()).filter(s => s.favs.length && due(s, now));
  const count = { due: subs.length, sent: 0, removed: 0, failed: 0 };
  if (!subs.length) return count;
  const byId = await lookUp(new Set(subs.flatMap(s => s.favs)), { ...sources, now, store, log });
  await pool(subs, 20, async s => {
    const { day } = localTime(now, s.tz), msg = message(s, byId, day);
    try {
      if (!msg || !(await store.claim(day, s.id))) return;
      try { await send(s.sub, msg); count.sent++; } catch (e) {
        if (gone(e)) { await store.dropSub(s.id); count.removed++; } else { await store.release(day, s.id); throw e; }
      }
    } catch (e) { count.failed++; log(`send: ${e.statusCode || ''} ${e.message}`); }
  });
  return count;
}

module.exports = { run, message, facts, due, localTime, lookUp };

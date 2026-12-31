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
  const favs = new Set(sub.favs.map(id => RBYID[id]).filter(Boolean)); // an old id leads to the resort it became
  const hits = [...favs].map(r => ({ r, ...byId[r.id] })).filter(x => best(x) >= sub.min).sort((a, b) => best(b) - best(a));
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

// What tells one report from the next. The season total grows with every new inch, so with the 24-hour number it is enough;
// the timestamp isn't used then, because many resorts update it without new snow. Null when there is too little to go by.
function mark(r, v) {
  if (v?.season >= v?.new24) return JSON.stringify([r.id, v.new24, v.season]);
  return v?.updated ? JSON.stringify([r.id, ...['new24', 'overnight', 'new48', 'new7d', 'base', 'summit', 'updated'].map(k => v[k] ?? null)]) : null;
}
// A report first seen longer ago than this is from the day before. Late in the morning, at NOTE o'clock, reports are looked at
// once more without alerting anyone, so one posted after the alerts ended is also known to be old the next day.
const OLD = 17 * 36e5, NOTE = 11;

// Runs fn over items, a few at a time.
async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { while (queue.length) await fn(queue.shift()); }));
}

// A resort's report, or null when it won't load or is left over from the day before.
async function freshReport(r, { now, store, cached, read = r => { const a = reportFor(r); return a ? readReport(a) : null; }, log }) {
  try {
    const { value: v, stale } = await cached(`alert-report|${r.id}`, 600, async () => { const v = await read(r); return { new24: v?.new24 ?? null, mark: mark(r, v) }; });
    if (stale || !(v.new24 > 0)) return null;
    const seen = v.mark ? await store.firstSeen(v.mark, now).catch(e => { log(`report ${r.id}: ${e.message}`); return now; }) : now;
    return now - seen > OLD ? null : v;
  } catch (e) { log(`report ${r.id}: ${e.message}`); return null; }
}

// Models and reports for a set of resorts. A resort whose models fail is left out, so the next run tries it again.
async function lookUp(ids, { computeNow, ...o }) {
  const { log } = o;
  const groups = {}, byId = {};
  for (const id of ids) { const r = RBYID[id]; if (r) (groups[setFor(r)] ??= []).push(r); }
  for (const [set, all] of Object.entries(groups)) for (let i = 0; i < all.length; i += 40) {
    const list = all.slice(i, i + 40), q = { set, lat: list.map(r => r.flat.toFixed(4)), lon: list.map(r => r.flon.toFixed(4)), elev: list.map(r => Math.round(ft2m(r.summit))) };
    try {
      const rows = await computeNow(q);
      await pool(list.map((r, k) => [r, rows[k]]), 6, async ([r, models]) => {
        byId[r.id] = facts(await freshReport(r, o), models);
      });
    } catch (e) { log(`models ${set}: ${e.message}`); }
  }
  return byId;
}

async function run({ now = Date.now(), store, send, gone, log = console.error, ...sources }) {
  const all = (await store.allSubs()).filter(s => s.favs.length), subs = all.filter(s => due(s, now)), o = { ...sources, now, store, log };
  const note = new Set(all.filter(s => localTime(now, s.tz).hour === NOTE).flatMap(s => s.favs));
  await pool([...note].map(id => RBYID[id]).filter(Boolean), 6, r => freshReport(r, o));
  const count = { due: subs.length, sent: 0, removed: 0, failed: 0 };
  if (!subs.length) return count;
  const byId = await lookUp(new Set(subs.flatMap(s => s.favs)), o);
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

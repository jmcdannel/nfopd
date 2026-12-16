// Refit NFOPD's snow-conversion constants (api/_snow.js) against SNOTEL snow-depth gain.
//
//   node tools/refit-snow.mjs   fetch (cached in tools/.refit-cache), grid-search, write tools/refit-snow-results.md
//
// To rerun later in the season, move M_END/S_END and the `late` window below forward. Last run: 2026-12-16,
// 28 gauges, Oct 1 - Dec 15: the current constants held up (see tools/refit-snow-results.md).
//
// Model: snow(hour) = liquid x snowFraction(wet bulb; LO..HI) x min(CAP, MULT x Kuchera(T)), summed by local day,
// exactly as computeModels/byDay do, using Open-Meteo's historical-forecast API at each gauge's real elevation.
// Observed: NRCS daily values are end-of-day readings (date D == the hourly reading at the next midnight), so
//   corrected: snow on D = max(0, SNWD[D] - SNWD[D-1])
//   old:       snow on D = max(0, SNWD[D+1] - SNWD[D])   (values read as start-of-day: one day early)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url)), CACHE = path.join(DIR, '.refit-cache');
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'snow-calibration-script/1.0';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ~Ski-area SNOTEL gauges across the West. [triplet, nearby ski area]
const STATIONS = [
  ['370:ID:SNTL', 'Brundage'], ['978:ID:SNTL', 'Bogus Basin'], ['738:ID:SNTL', 'Schweitzer'], ['490:ID:SNTL', 'Sun Valley (Galena Summit)'],
  ['590:MT:SNTL', 'Big Sky'], ['365:MT:SNTL', 'Bridger Bowl'], ['482:MT:SNTL', 'Whitefish (Flattop)'],
  ['689:WY:SNTL', 'Jackson Hole'], ['1082:WY:SNTL', 'Grand Targhee'], ['822:WY:SNTL', 'Togwotee Pass'],
  ['766:UT:SNTL', 'Snowbird'], ['366:UT:SNTL', 'Brighton'], ['814:UT:SNTL', 'Park City (Thaynes)'], ['332:UT:SNTL', 'Snowbasin/Powder Mtn (Ben Lomond)'],
  ['415:CO:SNTL', 'Copper'], ['842:CO:SNTL', 'Vail'], ['602:CO:SNTL', 'Loveland'], ['874:CO:SNTL', 'Wolf Creek'], ['737:CO:SNTL', 'Crested Butte (Schofield)'], ['825:CO:SNTL', 'Steamboat (Tower)'],
  ['791:WA:SNTL', 'Stevens Pass'], ['679:WA:SNTL', 'Crystal/Paradise'], ['672:WA:SNTL', 'Snoqualmie (Olallie)'],
  ['651:OR:SNTL', 'Mt Hood Meadows/Timberline'], ['526:OR:SNTL', 'Hoodoo (Hogg Pass)'],
  ['518:CA:SNTL', 'Heavenly'], ['541:CA:SNTL', 'Palisades/Northstar (Independence Lk)'], ['652:NV:SNTL', 'Mt Rose'],
];
const MODELS = [['gfs_seamless', 'gfs'], ['ecmwf_ifs025', 'ecmwf'], ['ncep_nbm_conus', 'nbm']]; // ncep_hrrr_conus came back identical to gfs_seamless here
const M_START = '2026-10-01', M_END = '2026-12-15';           // model days
const S_START = '2026-09-29', S_END = '2026-12-16';           // SNOTEL days (one extra each side for differencing)
const WINDOWS = { orig: ['2026-10-09', '2026-11-25'], late: ['2026-11-26', '2026-12-15'], full: ['2026-10-01', '2026-12-15'] };
const CURRENT = { mult: 0.75, cap: 10, lo: 31, hi: 34 };
const GRID = { mult: range(0.6, 1.0, 0.05), cap: range(8, 14, 1), lo: range(30, 32, 0.5), hi: range(33, 35, 0.5) };
function range(a, b, s) { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v * 100) / 100); return o; }

async function getJson(url, file) {
  const f = path.join(CACHE, file);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const wait of [0, 5000, 20000, 60000]) {
    if (wait) await sleep(wait);
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await sleep(1500); return j; }
    console.error(`${r.status} ${url.slice(0, 120)}`);
  }
  throw new Error('fetch failed: ' + file);
}

// ---------------------------------------------------------------- data
async function load() {
  const meta = JSON.parse(fs.readFileSync(path.join(CACHE, 'stations.json'), 'utf8'));
  const out = [];
  for (const [trip, area] of STATIONS) {
    const s = meta.find(x => x.stationTriplet === trip);
    const sn = await getJson(`https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data?stationTriplets=${encodeURIComponent(trip)}&elements=SNWD,WTEQ,PREC&duration=DAILY&beginDate=${S_START}&endDate=${S_END}`, `snotel_${trip.replace(/:/g, '_')}.json`);
    const el = code => Object.fromEntries(((sn[0]?.data || []).find(x => x.stationElement.elementCode === code)?.values || []).filter(v => v.value != null).map(v => [v.date.slice(0, 10), v.value]));
    const om = await getJson('https://historical-forecast-api.open-meteo.com/v1/forecast?' + new URLSearchParams({
      latitude: s.latitude, longitude: s.longitude, elevation: String(Math.round(s.elevation * 0.3048)),
      hourly: 'precipitation,temperature_2m,wet_bulb_temperature_2m', models: MODELS.map(m => m[0]).join(','),
      start_date: M_START, end_date: M_END, timezone: 'auto', temperature_unit: 'fahrenheit', precipitation_unit: 'inch',
    }), `om_${trip.replace(/:/g, '_')}.json`);
    out.push({ trip, area, name: s.name, state: s.stateCode, elev: s.elevation, snwd: el('SNWD'), wteq: el('WTEQ'), prec: el('PREC'), om });
  }
  return out;
}

const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// Observed depth gain on model day D. lag 0 = corrected (end-of-day); lag 1 = old (one day early). null = missing/bad.
function obsSnow(st, D, lag) {
  const a = st.snwd[addDay(D, lag - 1)], b = st.snwd[addDay(D, lag)];
  if (a == null || b == null || Math.abs(b - a) > 30 || a < 0 || b < 0) return null;
  return Math.max(0, b - a);
}
function obsWater(st, D, lag) {
  for (const src of [st.prec, st.wteq]) {
    const a = src[addDay(D, lag - 1)], b = src[addDay(D, lag)];
    if (a != null && b != null && b - a >= 0 && b - a < 6) return b - a;
  }
  return null;
}

function kuchera(tF) {
  const k = (tF - 32) / 1.8 + 273.15;
  return Math.max(3, Math.min(25, k > 271.16 ? 12 + 2 * (271.16 - k) : 12 + (271.16 - k)));
}

// Per station x model: the wet hours, pre-digested so a parameter set is a cheap loop.
function prep(stations) {
  for (const st of stations) {
    const h = st.om.hourly;
    st.dates = []; const dayOf = h.time.map(t => { const d = t.slice(0, 10); if (st.dates[st.dates.length - 1] !== d) st.dates.push(d); return st.dates.length - 1; });
    st.series = MODELS.map(([key, id]) => {
      const P = h['precipitation_' + key], T = h['temperature_2m_' + key], W = h['wet_bulb_temperature_2m_' + key];
      const n = new Array(st.dates.length).fill(0), liq = new Array(st.dates.length).fill(0), wet = [];
      if (P && T) for (let i = 0; i < P.length; i++) {
        if (P[i] == null || T[i] == null) continue;
        n[dayOf[i]]++; liq[dayOf[i]] += P[i];
        if (P[i] > 0) wet.push({ d: dayOf[i], p: P[i], K: kuchera(T[i]), x: W && W[i] != null ? W[i] : T[i] - 1 }); // no wet bulb: air temp, thresholds +1 (as the app)
      }
      return { id, ok: n.map(c => c >= 20), liq, wet };
    });
    // Observations per alignment, indexed like st.dates
    st.obs = [0, 1].map(lag => st.dates.map(D => obsSnow(st, D, lag)));
    st.wat = [-1, 0, 1, 2].map(lag => st.dates.map(D => obsWater(st, D, lag)));
  }
}

function modelSnow(ser, nDays, { mult, cap, lo, hi }) {
  const s = new Float64Array(nDays), span = hi - lo;
  for (const w of ser.wet) {
    const f = w.x <= lo ? 1 : w.x >= hi ? 0 : (hi - w.x) / span;
    if (f) s[w.d] += w.p * f * Math.min(cap, mult * w.K);
  }
  return s;
}

// Storms: runs of observed snow days (>= 1"), merged across a single quiet day, padded one day each side.
function storms(obs, inWin) {
  const idx = []; obs.forEach((o, i) => { if (inWin[i] && o != null && o >= 1) idx.push(i); });
  const runs = [];
  for (const i of idx) { const r = runs[runs.length - 1]; if (r && i - r[1] <= 2) r[1] = i; else runs.push([i, i]); }
  return runs.map(([a, b]) => { const days = []; for (let i = a - 1; i <= b + 1; i++) if (i >= 0 && i < obs.length && inWin[i] && obs[i] != null) days.push(i); return days; });
}

// Score one parameter set. Returns metrics keyed by `${win}|${lag}` over the given station subset.
function score(stations, params, subset, cache) {
  const acc = {};
  for (const st of stations) {
    if (subset && !subset.has(st.trip)) continue;
    const sims = st.series.map(ser => modelSnow(ser, st.dates.length, params));
    for (const [win, [a, b]] of Object.entries(WINDOWS)) {
      const inWin = st.dates.map(d => d >= a && d <= b);
      for (const lag of [0, 1]) {
        const k = `${win}|${lag}`, m = (acc[k] ??= { sdN: 0, sdAE: 0, sdE: 0, sdO: 0, adN: 0, adAE: 0, adE: 0, adO: 0, stN: 0, stAE: 0, stE: 0, stO: 0 });
        const obs = st.obs[lag], sts = cache.get(`${st.trip}|${win}|${lag}`) ?? (cache.set(`${st.trip}|${win}|${lag}`, storms(obs, inWin)), cache.get(`${st.trip}|${win}|${lag}`));
        st.series.forEach((ser, j) => {
          const s = sims[j];
          for (let i = 0; i < obs.length; i++) {
            if (!inWin[i] || obs[i] == null || !ser.ok[i]) continue;
            const e = s[i] - obs[i];
            m.adN++; m.adAE += Math.abs(e); m.adE += e; m.adO += obs[i];
            if (obs[i] >= 1) { m.sdN++; m.sdAE += Math.abs(e); m.sdE += e; m.sdO += obs[i]; }
          }
          for (const days of sts) {
            if (!days.every(i => ser.ok[i])) continue;
            let so = 0, sm = 0; for (const i of days) { so += obs[i]; sm += s[i]; }
            m.stN++; m.stAE += Math.abs(sm - so); m.stE += sm - so; m.stO += so;
          }
        });
      }
    }
  }
  const out = {};
  for (const [k, m] of Object.entries(acc)) out[k] = { snowDays: m.sdN, mae: m.sdAE / m.sdN, bias: m.sdE / m.sdO, allMae: m.adAE / m.adN, allBias: m.adE / m.adO, storms: m.stN, stormMae: m.stAE / m.stN, stormBias: m.stE / m.stO };
  return out;
}

// ---------------------------------------------------------------- main
const stations = await load();
prep(stations);
const sorted = [...stations].sort((a, b) => a.state.localeCompare(b.state) || a.trip.localeCompare(b.trip));
const FOLD_A = new Set(sorted.filter((_, i) => i % 2 === 0).map(s => s.trip)), FOLD_B = new Set(sorted.filter((_, i) => i % 2 === 1).map(s => s.trip));
const SUBSETS = { all: null, A: FOLD_A, B: FOLD_B };
const combos = [];
for (const mult of GRID.mult) for (const cap of GRID.cap) for (const lo of GRID.lo) for (const hi of GRID.hi) if (hi > lo) combos.push({ mult, cap, lo, hi });
const isCur = p => p.mult === CURRENT.mult && p.cap === CURRENT.cap && p.lo === CURRENT.lo && p.hi === CURRENT.hi;
if (!combos.some(isCur)) combos.push({ ...CURRENT });

console.error(`stations ${stations.length}, combos ${combos.length}`);
const cache = new Map(), results = combos.map(p => ({ p, r: Object.fromEntries(Object.entries(SUBSETS).map(([n, s]) => [n, score(stations, p, s, cache)])) }));
const cur = results.find(x => isCur(x.p));
// Objective: snow-day daily MAE and storm-total MAE, each relative to the current constants, equal weight.
const J = (x, sub, k) => x.r[sub][k].mae / cur.r[sub][k].mae + x.r[sub][k].stormMae / cur.r[sub][k].stormMae;
const best = (sub, k) => results.reduce((b, x) => (J(x, sub, k) < J(b, sub, k) ? x : b));

// ---------------------------------------------------------------- report
const f2 = v => v.toFixed(2), pc = v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%', ps = p => `${p.mult} x K, cap ${p.cap}, wet bulb ${p.lo}-${p.hi} F`;
const L = [];
L.push('# NFOPD snow-constant refit vs SNOTEL', '', `Generated ${new Date().toISOString()} by refit.mjs. Models: ${MODELS.map(m => m[0]).join(', ')} (pooled). Observed = SNOTEL snow-depth gain.`, '');
L.push(`Current: ${ps(CURRENT)}. Grid: mult ${GRID.mult[0]}-${GRID.mult.at(-1)} by 0.05, cap ${GRID.cap[0]}-${GRID.cap.at(-1)}, all-snow ${GRID.lo[0]}-${GRID.lo.at(-1)}, none ${GRID.hi[0]}-${GRID.hi.at(-1)} (0.5 F steps); ${combos.length} combos.`);
L.push('Objective J = snow-day MAE / current + storm-total MAE / current (lower is better; current = 2.00).', '');
L.push('## Stations', '', '| triplet | name | area | elev ft | fold |', '|---|---|---|---|---|');
for (const s of sorted) L.push(`| ${s.trip} | ${s.name} | ${s.area} | ${s.elev} | ${FOLD_A.has(s.trip) ? 'A' : 'B'} |`);

// Timing check: which day label lines up best with the model? (correlation of model liquid vs SNOTEL water gain)
L.push('', '## Timing check', '', 'Correlation of model daily liquid (each model) with SNOTEL water gain labelled D+k, where the gain labelled D is value[D] - value[D-1]. k = 0 is the corrected reading, k = +1 the old one. Also depth gain vs model snow at the current constants.', '');
L.push('| model | k=-1 | k=0 | k=+1 | k=+2 | depth k=0 | depth k=+1 (old) |', '|---|---|---|---|---|---|---|');
const corr = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; } return sxy / Math.sqrt(sxx * syy); };
MODELS.forEach(([, id], j) => {
  const row = [-1, 0, 1, 2].map((_, li) => { const xs = [], ys = []; for (const st of stations) st.dates.forEach((_, i) => { const w = st.wat[li][i]; if (w != null && st.series[j].ok[i]) { xs.push(st.series[j].liq[i]); ys.push(w); } }); return corr(xs, ys).toFixed(3); });
  const drow = [0, 1].map(lag => { const xs = [], ys = []; for (const st of stations) { const s = modelSnow(st.series[j], st.dates.length, CURRENT); st.dates.forEach((_, i) => { const o = st.obs[lag][i]; if (o != null && st.series[j].ok[i]) { xs.push(s[i]); ys.push(o); } }); } return corr(xs, ys).toFixed(3); });
  L.push(`| ${id} | ${row.join(' | ')} | ${drow.join(' | ')} |`);
});

const AL = { 0: 'corrected', 1: 'old (1 day early)' };
L.push('', '## Current vs best fit (all stations)', '', 'MAE = mean abs error on snow days (obs >= 1"), inches; bias = sum(model-obs)/sum(obs) on snow days (biased low by construction: conditioned on observed snow); all-day = over every day with a valid reading (the fair bias measure); storm = padded storm totals.', '');
L.push('| window | alignment | snow days | storms | params | J | snow-day MAE | bias | all-day MAE | all-day bias | storm MAE | storm bias |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
const row = (win, lag, x, label, sub = 'all') => { const m = x.r[sub][`${win}|${lag}`]; return `| ${win} | ${AL[lag]} | ${m.snowDays} | ${m.storms} | ${label}${ps(x.p)} | ${J(x, sub, `${win}|${lag}`).toFixed(3)} | ${f2(m.mae)} | ${pc(m.bias)} | ${f2(m.allMae)} | ${pc(m.allBias)} | ${f2(m.stormMae)} | ${pc(m.stormBias)} |`; };
for (const win of ['orig', 'full', 'late']) for (const lag of [0, 1]) { L.push(row(win, lag, cur, 'CURRENT ')); L.push(row(win, lag, best('all', `${win}|${lag}`), 'best ')); }

L.push('', '## Top 10 (full window, corrected, all stations)', '', '| params | J | snow-day MAE | bias | storm MAE | storm bias |', '|---|---|---|---|---|---|');
for (const x of [...results].sort((a, b) => J(a, 'all', 'full|0') - J(b, 'all', 'full|0')).slice(0, 10)) { const m = x.r.all['full|0']; L.push(`| ${ps(x.p)} | ${J(x, 'all', 'full|0').toFixed(3)} | ${f2(m.mae)} | ${pc(m.bias)} | ${f2(m.stormMae)} | ${pc(m.stormBias)} |`); }

// One-at-a-time sensitivity around current, full|0
L.push('', '## One-parameter sensitivity (others at current; full window, corrected, all stations)', '');
for (const key of ['mult', 'cap', 'lo', 'hi']) {
  const xs = results.filter(x => ['mult', 'cap', 'lo', 'hi'].every(k => k === key || x.p[k] === CURRENT[k])).sort((a, b) => a.p[key] - b.p[key]);
  L.push(`- ${key}: ` + xs.map(x => `${x.p[key]} -> J ${J(x, 'all', 'full|0').toFixed(3)}, snow-day bias ${pc(x.r.all['full|0'].bias)}, all-day bias ${pc(x.r.all['full|0'].allBias)}`).join('; '));
}

// Held-out checks
L.push('', '## Held-out checks (corrected alignment)', '', 'Fit on one fold, score on the other. Improvement = J on the held-out data relative to the current constants (2.00).', '');
L.push('| fit on | test on | fitted params | test J (current = 2.000) | test snow-day MAE cur -> fit | test storm MAE cur -> fit | test bias cur -> fit |', '|---|---|---|---|---|---|---|');
const ho = [];
for (const [fitSub, testSub, fitK, testK] of [['A', 'B', 'full|0', 'full|0'], ['B', 'A', 'full|0', 'full|0'], ['all', 'all', 'orig|0', 'late|0'], ['A', 'B', 'orig|0', 'late|0'], ['B', 'A', 'orig|0', 'late|0']]) {
  const b = best(fitSub, fitK), mc = cur.r[testSub][testK], mb = b.r[testSub][testK];
  ho.push(J(b, testSub, testK));
  L.push(`| ${fitSub} stations, ${fitK.split('|')[0]} | ${testSub} stations, ${testK.split('|')[0]} | ${ps(b.p)} | ${J(b, testSub, testK).toFixed(3)} | ${f2(mc.mae)} -> ${f2(mb.mae)} | ${f2(mc.stormMae)} -> ${f2(mb.stormMae)} | ${pc(mc.bias)} -> ${pc(mb.bias)} |`);
}

// Per-model at current vs full-window best
const B = best('all', 'full|0');
L.push('', `## Per model, full window, corrected (current vs ${ps(B.p)})`, '', '| model | snow-day MAE cur -> best | bias cur -> best | storm MAE cur -> best | storm bias cur -> best |', '|---|---|---|---|---|');
MODELS.forEach(([key, id]) => {
  const one = p => { const saved = stations.map(s => s.series); stations.forEach(s => (s.series = s.series.filter(x => x.id === id))); const r = score(stations, p, null, new Map())['full|0']; stations.forEach((s, i) => (s.series = saved[i])); return r; };
  const a = one(CURRENT), b = one(B.p);
  L.push(`| ${id} | ${f2(a.mae)} -> ${f2(b.mae)} | ${pc(a.bias)} -> ${pc(b.bias)} | ${f2(a.stormMae)} -> ${f2(b.stormMae)} | ${pc(a.stormBias)} -> ${pc(b.stormBias)} |`);
});

fs.writeFileSync(path.join(DIR, 'refit-snow-results.md'), L.join('\n') + '\n');
console.log(L.join('\n'));

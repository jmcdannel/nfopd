// Tests the pure helpers behind the excuse card, Beat the Blend, ski days and the pass filter in nfopd.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const pure = (name, out) => new Function(`${page.match(new RegExp(`// ${name}:pure-start\\n([\\s\\S]*?)// ${name}:pure-end`))[1]}\nreturn { ${out} };`)();
const { EXCUSES, excuseLine } = pure('excuse', 'EXCUSES, excuseLine');
const { guessWindow, gaugeGain, guessWinners } = pure('guess', 'guessWindow, gaugeGain, guessWinners');
const { parseGpx, parseNodes, unzip, splitDays, rideStats } = pure('tracks', 'parseGpx, parseNodes, unzip, splitDays, rideStats');

test('every excuse reads as a sentence, and the list wraps both ways', () => {
  for (const [who, kinds] of Object.entries(EXCUSES)) for (const [kind, list] of Object.entries(kinds)) {
    list.forEach((_, i) => assert.match(excuseLine(who, kind, i, '7'), /^[A-Z].*\.$/));
    assert.equal(excuseLine(who, kind, -1, '7'), excuseLine(who, kind, list.length - 1, '7'));
  }
  assert.ok(EXCUSES.boss.fresh.map(f => f('1')).some(t => t.includes('1 inch ')));
});

const days = v => v.map((x, i) => ({ key: `2027-01-0${i + 1}`, v: x }));
test('a guess never starts today and needs a storm worth guessing', () => {
  assert.deepEqual(guessWindow(days([8, 0, 2, 3, 1, 0])), { from: '2027-01-03', to: '2027-01-05', keys: ['2027-01-03', '2027-01-04', '2027-01-05'], v: 6 });
  assert.equal(guessWindow(days([8, 0, 1, 1, 0, 0])), null);
  assert.equal(guessWindow(days([0, 0, 0, 0, 0, 5])), null, 'not enough days left');
  assert.equal(guessWindow(days([0, 4, null, 1, 0])), null, 'a missing day');
});
test('the gauge counts gains only, across a year end, and waits for every reading', () => {
  const d = { '2026-12-30': 40, '2026-12-31': 46, '2027-01-01': 44, '2027-01-02': 47 };
  assert.equal(gaugeGain(d, '2026-12-31', '2027-01-02'), 9);
  assert.equal(gaugeGain({ ...d, '2027-01-01': null }, '2026-12-31', '2027-01-02'), null);
});
test('closest guess wins, ties share it, and a missing forecast is left out', () => {
  assert.deepEqual(guessWinners({ mine: 6, nfopd: 9, nws: 3, got: 7 }), ['you']);
  assert.deepEqual(guessWinners({ mine: 6, nfopd: 8, nws: null, got: 7 }), ['you', 'nfopd']);
});

const T0 = Date.parse('2027-01-03T17:00:00Z');
// Laps of 600 m with 3 m of GPS wobble.
const laps = n => { const out = []; let t = T0; for (let l = 0; l < n; l++) for (const up of [true, false]) for (let i = 0; i <= 60; i++) out.push({ t: t += 10e3, lat: 45, lon: -116.1, ele: 1700 + (up ? i : 60 - i) * 10 + (i % 2 ? 3 : -3) }); return out; };
const gpx = pts => `<gpx><trk><trkseg>${pts.map(p => `<trkpt lon="${p.lon}" lat='${p.lat}'><ele>${p.ele}</ele><time>${new Date(p.t).toISOString()}</time></trkpt>`).join('\n')}</trkseg></trk></gpx>`;
test('GPX points are read, and ones without a time or altitude are skipped', () => {
  const pts = laps(1);
  assert.deepEqual(parseGpx(gpx(pts)), pts);
  assert.equal(parseGpx('<trkpt lat="45" lon="-116"><ele>1</ele></trkpt><trkpt lat="45" lon="-116"><time>2027-01-03T17:00:00Z</time></trkpt>').length, 0);
});
test('runs and vertical ignore GPS wobble', () => {
  const s = rideStats(laps(3));
  assert.equal(s.runs, 3);
  // 1,800 m is 5,906 ft. Smoothing clips these knife-sharp turnarounds a little, so it reads low, but never high from wobble.
  assert.ok(s.vert <= 5906 && s.vert > 5906 * 0.96, `vertical ${s.vert}`);
  assert.equal(rideStats(laps(1).slice(0, 5)), null);
  assert.equal(rideStats(laps(1).map(p => ({ ...p, ele: 1700 }))).runs, 0);
});
test('a day goes by the sun where the track is, not UTC', () => {
  const at = iso => ({ t: Date.parse(iso), lat: 45, lon: -116, ele: 1 });
  assert.deepEqual(splitDays([at('2027-01-04T02:00:00Z'), at('2027-01-03T17:00:00Z'), at('2027-01-04T17:00:00Z')]).map(d => [d.day, d.pts.length]), [['2027-01-03', 2], ['2027-01-04', 1]]);
});

function zip(name, text, deflate) {
  const n = Buffer.from(name), raw = Buffer.from(text), data = deflate ? deflateRawSync(raw) : raw, how = deflate ? 8 : 0;
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(how, 8); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(how, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(c.length + n.length, 12); e.writeUInt32LE(30 + n.length + data.length, 16);
  return new Uint8Array(Buffer.concat([l, n, data, c, n, e])).buffer;
}
test("Ski Tracks' SKIZ is unpacked and read", async () => {
  const csv = '1798995600.5,45.0,-116.1,1700.0,90,3.2,5,5\n\nbad,row,here,x,1,2\n';
  for (const d of [true, false]) assert.equal(await unzip(zip('Nodes.csv', csv, d), 'Nodes.csv'), csv);
  assert.equal(await unzip(zip('Other.txt', csv, true), 'Nodes.csv'), null);
  assert.equal(await unzip(new Uint8Array(40).buffer, 'Nodes.csv'), null);
  assert.deepEqual(parseNodes(csv), [{ t: 1798995600500, lat: 45, lon: -116.1, ele: 1700 }]);
});

test('every resort on a pass list is in the catalog, once', async () => {
  const PASSES = new Function(`${page.match(/^const PASSES = \{[\s\S]*?^\};/m)[0]}\nreturn PASSES;`)();
  const { RESORTS } = await import('../api/_resorts.js'), known = new Set(RESORTS.map(r => r.id));
  for (const [k, p] of Object.entries(PASSES)) {
    const ids = Array.isArray(p.ids) ? p.ids : p.ids.split(' ');
    assert.ok(ids.length > 20, k);
    assert.deepEqual(ids.filter(i => !known.has(i)), [], k);
    assert.equal(new Set(ids).size, ids.length, k);
  }
});

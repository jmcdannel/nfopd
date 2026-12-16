// Tests the pure "near me" helpers in nfopd.html: the block between `// near:pure-start` and `// near:pure-end`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const block = page.match(/\/\/ near:pure-start\n([\s\S]*?)\/\/ near:pure-end/)?.[1];
const kmSrc = page.match(/^function km\(.*$/m)?.[0];
const { nearest, distLabel, useMiles, initialFavs } = new Function(`${kmSrc}\n${block}\nreturn { nearest, distLabel, useMiles, initialFavs };`)();

const LIST = [
  { id: 'tamarack', lat: 44.671, lon: -116.123 },
  { id: 'bogus-basin', lat: 43.7644, lon: -116.0879 },
  { id: 'brundage', lat: 45.005, lon: -116.155 },
  { id: '@43.62,-116.21', lat: 43.62, lon: -116.21, spot: true },
  { id: 'whistler', lat: 50.06, lon: -122.95 },
];
const BOISE = { lat: 43.61, lon: -116.2 };

test('nearest sorts by distance and skips map-pin spots', () => {
  const got = nearest(BOISE, LIST, 3);
  assert.deepEqual(got.map(x => x.r.id), ['bogus-basin', 'tamarack', 'brundage']);
  assert.ok(got[0].km > 15 && got[0].km < 25);
});
test('nearest respects n and works far from every resort', () => {
  assert.equal(nearest(BOISE, LIST, 1).length, 1);
  const far = nearest({ lat: 0, lon: 0 }, LIST, 3);
  assert.equal(far.length, 3);
  assert.ok(far.every(x => Number.isFinite(x.km) && x.km > 5000));
});
test('distLabel', () => {
  assert.equal(distLabel(67.6, true), '42 mi');
  assert.equal(distLabel(0.4, true), '<1 mi');
  assert.equal(distLabel(10, false), '10 km');
});
test('useMiles', () => {
  assert.equal(useMiles('US'), true);
  assert.equal(useMiles('CA'), false);
  assert.equal(useMiles(undefined, 'en-US'), true);
  assert.equal(useMiles(undefined, 'en-GB'), false);
});
test('initialFavs: saved, returning without favorites, brand new', () => {
  assert.deepEqual(initialFavs(['vail'], true), { favs: ['vail'], seed: false });
  assert.deepEqual(initialFavs([], false), { favs: [], seed: false });
  assert.deepEqual(initialFavs(null, true), { favs: ['tamarack', 'brundage'], seed: true });
  // Saved even when empty, so a later visit (after other settings exist) isn't mistaken for a returning visitor.
  assert.deepEqual(initialFavs(null, false), { favs: [], seed: true });
});

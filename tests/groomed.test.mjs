// Tests the groomed-run readers in nfopd.html: the block between `// groom:pure-start` and `// groom:pure-end`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const block = page.match(/\/\/ groom:pure-start\n([\s\S]*?)\/\/ groom:pure-end/)?.[1];
const { groomedRuns, groomedByLevel, runLevel, groomedReportPal, groomedJackson, groomedLookout, groomedSunValley } =
  new Function(`${block}\nreturn { groomedRuns, groomedByLevel, runLevel, groomedReportPal, groomedJackson, groomedLookout, groomedSunValley };`)();

const HEAD = ['Trail', 'Difficulty', 'Condition', 'Status'];

test('groomedRuns keeps only the runs marked groomed', () => {
  assert.deepEqual(groomedRuns(HEAD, [
    ['Adrenaline', 'Advanced', '', 'Open'],
    ['Canoe Ridge', 'Beginner', 'Groomed', 'Open'],
    ['Oo-La-La', 'Advanced', 'Groomed', 'Closed'],
    ['Vista', 'Advanced', 'Ungroomed', 'Open'],
    ['Tango', 'Advanced', 'Not groomed', 'Open'],
  ]), [{ name: 'Canoe Ridge', level: 'Beginner', open: true }, { name: 'Oo-La-La', level: 'Advanced', open: false }]);
});
test('groomedRuns tells "none groomed" from "not a trail table"', () => {
  assert.deepEqual(groomedRuns(HEAD, [['Vista', 'Advanced', '', 'Open']]), []);
  assert.equal(groomedRuns(['Lift', 'Status'], [['Summit Express', 'Open']]), null);
  assert.equal(groomedRuns(HEAD, []), null);
});
test('groomedByLevel lists the easiest runs first', () => {
  const run = (name, level) => ({ name, level, open: true });
  assert.deepEqual(groomedByLevel([run('a', 'Advanced'), run('b', 'Beginner'), run('c', null), run('d', 'Intermediate'), run('e', 'Beginner')]).map(([l, r]) => [l, r.map(x => x.name)]),
    [['Beginner', ['b', 'e']], ['Intermediate', ['d']], ['Advanced', ['a']], [null, ['c']]]);
});
test('runLevel gives every feed the same difficulty names', () => {
  for (const [raw, want] of [['novice', 'Beginner'], ['GREEN_CIRCLE', 'Beginner'], ['green_blue', 'Lower intermediate'], ['Blue', 'Intermediate'], ['DOUBLE_BLUE_SQUARE', 'Upper intermediate'],
    ['advanced intermediate', 'Upper intermediate'], ['blue_black', 'Upper intermediate'], ['BLACK_DIAMOND', 'Advanced'], ['Double Black', 'Expert'], ['TERRAIN_PARKS', 'Terrain park'], ['Bald Mountain', 'Bald Mountain'], ['', null], [null, null]])
    assert.equal(runLevel(raw), want, String(raw));
});
test('ReportPal: groomed trails from every area but Nordic, including areas with no trails', () => {
  const area = (name, trail) => ({ name, trails: { trail } });
  assert.deepEqual(groomedReportPal({ facilities: { areas: { area: [
    area('Crest 6', [{ name: 'Pacific Highway', status: 'Open', difficulty: 'Blue', groomed: true }, { name: 'Wintergreen', status: 'Open', difficulty: 'Blue', groomed: false }]),
    area('Porcupine', null), area('Solo', { name: 'One Run', status: 'Closed', difficulty: 'Green', groomed: true }), area('Nordic', [{ name: 'Loop', status: 'Open', groomed: true }]),
  ] } } }), [{ name: 'Pacific Highway', level: 'Intermediate', open: true }, { name: 'One Run', level: 'Beginner', open: false }]);
  assert.equal(groomedReportPal({}), null);
});
test('Jackson Hole: AM and PM grooming both count', () => {
  const t = (name, groomingStatus) => ({ name, groomingStatus, openingStatus: 'OPEN', trailLevel: 'BLUE_SQUARE' });
  assert.deepEqual(groomedJackson({ trails: { a: t('Easy Does It', 'Groomed AM'), b: t('Hanging Rock', 'Groomed PM'), c: t('Nez Perce', ''), d: { name: 'Yeti or Not' } } }).map(x => x.name), ['Easy Does It', 'Hanging Rock']);
  assert.equal(groomedJackson({}), null);
});
test('Lookout Pass: slopes marked "1"', () => {
  assert.deepEqual(groomedLookout([{ name: 'Success Triple', slopes: { 1: { name: 'Success', open: '1', groomed: '1', difficulty: 'green' }, 2: { name: 'Silver Spur', difficulty: 'black' } } }, { name: 'Carpet' }]),
    [{ name: 'Success', level: 'Beginner', open: true }]);
  assert.equal(groomedLookout([]), null);
});
test('Sun Valley: rows with a trail status, not the key or the headings', () => {
  const row = (mountain, ...cells) => ({ mountain, cells });
  assert.deepEqual(groomedSunValley([row('Bald Mountain', 'Trail Name', 'Status', '', ''), row('Bald Mountain', 'Bowl Lane', 'Trail Expected', 'Groomed'), row('Bald Mountain', 'Inhibition', 'Trail Closed', ''),
    row('Dollar Mountain', 'New Bowl', 'Trail Expected', 'Groomed'), row(null, 'Groomed', 'Snowmaking in Effect')]),
  [{ name: 'Bowl Lane', level: 'Bald Mountain', open: true }, { name: 'New Bowl', level: 'Dollar Mountain', open: true }]);
  assert.equal(groomedSunValley([row(null, 'Lift', 'Open')]), null);
});

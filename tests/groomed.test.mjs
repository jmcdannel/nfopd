// Tests the run list readers in nfopd.html: the block between `// groom:pure-start` and `// groom:pure-end`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const block = page.match(/\/\/ groom:pure-start\n([\s\S]*?)\/\/ groom:pure-end/)?.[1];
const { runsFromTable, runsByLevel, runLevel, runsReportPal, runsJackson, runsLookout, runsSunValley, runsMtnPowder, runsAspen, runsBrundage, runsTarghee, downhillRuns, tamarackDownhill } =
  new Function(`${block}\nreturn { runsFromTable, runsByLevel, runLevel, runsReportPal, runsJackson, runsLookout, runsSunValley, runsMtnPowder, runsAspen, runsBrundage, runsTarghee, downhillRuns, tamarackDownhill };`)();

const HEAD = ['Trail', 'Difficulty', 'Condition', 'Status'];

test('runsFromTable lists every run and says which were groomed', () => {
  assert.deepEqual(runsFromTable(HEAD, [
    ['Adrenaline', 'Advanced', '', 'Open'],
    ['Canoe Ridge', 'Beginner', 'Groomed', 'Open'],
    ['Blaze', 'Advanced', '–', 'Closed'],
    ['Vista', 'Advanced', 'Ungroomed', 'Open'],
    ['Tango', 'Advanced', 'Not groomed', ''],
  ]), [
    { name: 'Adrenaline', level: 'Advanced', groomed: false, open: true }, { name: 'Canoe Ridge', level: 'Beginner', groomed: true, open: true },
    { name: 'Blaze', level: 'Advanced', groomed: false, open: false }, { name: 'Vista', level: 'Advanced', groomed: false, open: true }, { name: 'Tango', level: 'Advanced', groomed: false, open: null },
  ]);
});
test('runsFromTable is null when it is not a trail table', () => {
  assert.equal(runsFromTable(['Lift', 'Status'], [['Summit Express', 'Open']]), null);
  assert.equal(runsFromTable(HEAD, []), null);
});
test('runsByLevel goes easiest first, A to Z inside each level', () => {
  const run = (name, level) => ({ name, level });
  assert.deepEqual(runsByLevel([run('a', 'Advanced'), run('e', 'Beginner'), run('c', null), run('d', 'Intermediate'), run('b', 'Beginner')]).map(([l, r]) => [l, r.map(x => x.name)]),
    [['Beginner', ['b', 'e']], ['Intermediate', ['d']], ['Advanced', ['a']], [null, ['c']]]);
});
test('runLevel gives every feed the same difficulty names', () => {
  for (const [raw, want] of [['novice', 'Beginner'], ['GREEN_CIRCLE', 'Beginner'], ['green_blue', 'Lower intermediate'], ['Blue', 'Intermediate'], ['DOUBLE_BLUE_SQUARE', 'Upper intermediate'],
    ['advanced intermediate', 'Upper intermediate'], ['blue_black', 'Upper intermediate'], ['BLACK_DIAMOND', 'Advanced'], ['Double Black', 'Expert'], ['TERRAIN_PARKS', 'Terrain park'], ['Bald Mountain', 'Bald Mountain'], ['', null], [null, null]])
    assert.equal(runLevel(raw), want, String(raw));
});
test('ReportPal: trails from every area but Nordic, including areas with no trails', () => {
  const area = (name, trail) => ({ name, trails: { trail } });
  const feed = (...a) => ({ facilities: { areas: { area: a } } });
  assert.deepEqual(runsReportPal(feed(
    area('Crest 6', [{ name: 'Pacific Highway', status: 'Open', difficulty: 'Blue', groomed: true }, { name: 'Wintergreen', status: 'Open', difficulty: 'Blue', groomed: null }]),
    area('Porcupine', null), area('Solo', { name: 'One Run', status: 'Closed', difficulty: 'Green', groomed: false }), area('Nordic', [{ name: 'Loop', status: 'Open', groomed: true }]),
  )), [{ name: 'Pacific Highway', level: 'Intermediate', groomed: true, open: true }, { name: 'Wintergreen', level: 'Intermediate', groomed: false, open: true }, { name: 'One Run', level: 'Beginner', groomed: false, open: false }]);
  assert.equal(runsReportPal({}), null);
  assert.equal(runsReportPal(feed(area('Crest 6', [{ name: 'A', status: 'Open' }]))), null, 'no grooming in the feed');
});
test('Jackson Hole: AM and PM grooming both count', () => {
  const t = (name, groomingStatus) => ({ name, groomingStatus, openingStatus: 'OPEN', trailLevel: 'BLUE_SQUARE' });
  assert.deepEqual(runsJackson({ trails: { a: t('Easy Does It', 'Groomed AM'), b: t('Hanging Rock', 'Groomed PM'), c: t('Nez Perce', ''), d: { name: 'Yeti or Not' } } }).map(x => [x.name, x.groomed]),
    [['Easy Does It', true], ['Hanging Rock', true], ['Nez Perce', false]]);
  assert.equal(runsJackson({}), null);
});
test('Lookout Pass: "1" means groomed or open, no key means not', () => {
  assert.deepEqual(runsLookout([{ name: 'Success Triple', slopes: { 1: { name: 'Success', open: '1', groomed: '1', difficulty: 'green' }, 2: { name: 'Silver Spur', difficulty: 'black' } } }, { name: 'Carpet' }]),
    [{ name: 'Success', level: 'Beginner', groomed: true, open: true }, { name: 'Silver Spur', level: 'Advanced', groomed: false, open: false }]);
  assert.equal(runsLookout([]), null);
});
test('Sun Valley: rows with a trail status, not the key or the headings', () => {
  const row = (mountain, ...cells) => ({ mountain, cells });
  assert.deepEqual(runsSunValley([row('Bald Mountain', 'Trail Name', 'Status', '', ''), row('Bald Mountain', 'Bowl Lane', 'Trail Expected', 'Groomed'), row('Bald Mountain', 'Inhibition', 'Trail Closed', ''), row(null, 'Groomed', 'Snowmaking in Effect'), row(null)]),
    [{ name: 'Bowl Lane', level: 'Bald Mountain', groomed: true, open: true, status: 'Expected' }, { name: 'Inhibition', level: 'Bald Mountain', groomed: false, open: false }]);
  assert.equal(runsSunValley([row(null, 'Lift', 'Open')]), null);
});
test('MTNPowder: trails from every mountain area, by trail icon, without Nordic or uphill routes', () => {
  const t = (Name, o = {}) => ({ Name, StatusEnglish: 'open', Status: 'Open', Difficulty: 'Intermediate', TrailIcon: 'BlueSquare', Grooming: 'No', Nordic: 'No', Touring: 'No', ...o });
  assert.deepEqual(runsMtnPowder({ MountainAreas: [
    { Name: 'Palisades Peak', Trails: [t("Bill's Boardwalk", { Grooming: 'Yes' }), t('Chute', { TrailIcon: 'DoubleBlackDiamond', Difficulty: 'Expert', StatusEnglish: 'closed' }), t('Loop', { Nordic: 'Yes' }), t('Skate', { TrailIcon: 'NordicTrail' })] },
    { Name: 'Nordic Center', Trails: [t('River Loop', { Grooming: 'Yes' })] },
    { Name: 'High Camp', Trails: [t('Skinny', { Touring: 'Yes' }), t('Odd Sign', { TrailIcon: 'Mystery', Difficulty: 'Very Difficult', StatusEnglish: 'expected' })] }, { Name: 'Empty' },
  ] }), [
    { name: "Bill's Boardwalk", level: 'Intermediate', groomed: true, open: true }, { name: 'Chute', level: 'Expert', groomed: false, open: false },
    { name: 'Odd Sign', level: 'Advanced', groomed: false, open: true, status: 'Expected' },
  ]);
  assert.equal(runsMtnPowder({ MountainAreas: [{ Trails: [{ Name: 'A', Status: 'Open' }] }] }), null, 'no grooming in the feed');
  assert.equal(runsMtnPowder({}), null);
});
test('Aspen: open and groomed flags from the grooming feed', () => {
  assert.deepEqual(runsAspen({ areas: [{ trails: [{ name: 'Coffee Pot (Lower)', isOpen: true, isGroomed: true, difficulty: 'intermediate' }, { name: 'Uphill Route', isOpen: true, isGroomed: false }] }, { trails: [{ name: 'Rock Island', isOpen: false, isGroomed: false, difficulty: 'terrain-park' }] }, {}] }),
    [{ name: 'Coffee Pot (Lower)', level: 'Intermediate', groomed: true, open: true }, { name: 'Rock Island', level: 'Terrain park', groomed: false, open: false }]);
  assert.equal(runsAspen({}), null);
});
test('Brundage: groomed means open, on hold means not, and lifts are skipped', () => {
  assert.deepEqual(runsBrundage([['North Lodge Lane', 'Green', 'Groomed This Morning'], ['North', 'Blue', '', 'Groomed Last Night'], ['Stair Step', 'Black', 'Open'], ['Terminator', 'Black', 'On Hold'], ['Bear Chair', '', 'Open']]), [
    { name: 'North Lodge Lane', level: 'Beginner', groomed: true, open: true }, { name: 'North', level: 'Intermediate', groomed: true, open: true },
    { name: 'Stair Step', level: 'Advanced', groomed: false, open: true }, { name: 'Terminator', level: 'Advanced', groomed: false, open: false, status: 'On hold' }]);
  assert.equal(runsBrundage([]), null);
});
test('Grand Targhee: AM and PM grooming, blank means not groomed', () => {
  assert.deepEqual(runsTarghee([['Rock Garden', 'Groomed (AM)', 'Open', 'Intermediate'], ['Bobcat', 'Closed', 'Expert'], ['Blackfoot', '9:00am - 3:30pm', 'Open']]),
    [{ name: 'Rock Garden', level: 'Intermediate', groomed: true, open: true }, { name: 'Bobcat', level: 'Expert', groomed: false, open: false }]);
});
test('Nordic trails are caught by name or level in any list', () => {
  const g = (name, level = null) => ({ name, level, groomed: true, open: true });
  assert.deepEqual(downhillRuns([g('Nordic Connector'), g('Cross Country Loop'), g('Snowshoe Trail'), g('Loop', 'Nordic'), g('Crosscut'), g('North')]).map(x => x.name), ['Crosscut', 'North']);
  assert.equal(downhillRuns([g('Nordic Loop')]), null);
  assert.equal(downhillRuns(null), null);
});
test('Tamarack: Nordic Center trails go, by name or by the hiking icon, and downhill Discovery stays', async () => {
  const { createRequire } = await import('node:module');
  const { REPORTS, readReport } = createRequire(import.meta.url)('../api/_resorts.js');
  await readReport({ load: async () => ({}) }); // loads the server's DOM parser
  const row = (n, icon = 'beginner') => `<tr><td>${n}</td><td><img src="/i/${icon}.svg" alt="Beginner"></td><td><img src="/i/front_loader.svg" alt="Groomed"></td><td><img src="/i/check_circle.svg" alt="Open"></td></tr>`;
  const table = (...x) => `<table><thead><tr><th>Trail</th><th>Difficulty</th><th>Condition</th><th>Status</th></tr></thead><tbody>${x.join('')}</tbody></table>`;
  const names = (...t) => REPORTS.tamarack.parse(`<html><body><div class="sr-summary"></div>${t.join('')}</body></html>`).runs.map(x => x.name);
  assert.deepEqual(names(table(row('Discovery'), row('Homestead'), row('Tula Tracks'), row('Heron'), row('New Loop', 'hiking'))), ['Discovery', 'Homestead', 'Tula Tracks']);
  assert.deepEqual(names(table(row('Discovery'), row('Homestead')), table(row('Discovery'), row('Osprey'), row('Wolf Track'))), ['Discovery', 'Homestead']);
  assert.deepEqual(tamarackDownhill([{ name: 'Tamarack' }]).length, 1);
});
test('Grand Targhee: the whole report leaves out its Nordic area, wherever it sits', async () => {
  const { createRequire } = await import('node:module');
  const { REPORTS, readReport } = createRequire(import.meta.url)('../api/_resorts.js');
  const trail = (n, l) => `<div class="t"><span>${n}</span><span>Groomed (AM)</span><span>Open</span><span>${l}</span></div>`;
  const area = (n, ...x) => `<section><h3>${n}</h3><div>${x.join('')}</div></section>`;
  const html = `<html><body><nav><a>Nordic</a></nav>${area('Blackfoot', trail('Arrowhead', 'Advanced'))}${area('Nordic', trail('Hamster Loop', 'Beginner'), trail('Brand New Loop', 'Beginner'), trail('Nordic Connector', 'Intermediate'))}${area('Mary’s', trail('K1', 'Advanced'))}</body></html>`;
  await readReport({ load: async () => ({}) }); // loads the server's DOM parser
  const v = REPORTS['grand-targhee'].parse('<html><body></body></html>', { trails: html });
  assert.deepEqual(v.runs.map(x => x.name), ['Arrowhead', 'K1']);
  assert.deepEqual(runsTarghee([['Hamster Loop', 'Groomed (AM)', 'Open', 'Beginner'], ['K1', 'Closed', 'Advanced']]).map(x => x.name), ['K1']);
});
test('the alert job reads the snow report without fetching run list pages', async t => {
  const { createRequire } = await import('node:module');
  const { REPORTS, readReport } = createRequire(import.meta.url)('../api/_resorts.js'), asked = [];
  t.mock.method(globalThis, 'fetch', async u => { asked.push(String(u)); return new Response(JSON.stringify({ snow24Hours: 3 })); });
  const v = await readReport(REPORTS['aspen-snowmass']);
  assert.equal(v.new24, 3); assert.equal(v.runs, null); assert.equal(asked.length, 1);
});
test('Brundage and Jackson Hole keep their snow numbers when the run list page is junk', async () => {
  const { createRequire } = await import('node:module');
  const api = createRequire(import.meta.url)('../api/_resorts.js'), { REPORTS } = api;
  await api.readReport({ url: 'data:', parse: () => ({}), load: async () => ({}) }); // loads the server's DOM parser
  const app = JSON.stringify({ snow: { twentyFourHour: '4' }, lifts: [], trails: [] }), snow = JSON.stringify({ snow: { tramSummit: { newSnowLast24H: { value: 6 } } } });
  for (const junk of ['plain text', '{}', 'null', '<!doctype html>', '<!-- -->', '', undefined]) {
    assert.equal(REPORTS.brundage.parse(app, { groom: junk }).new24, 4, String(junk));
    assert.equal(REPORTS['jackson-hole'].parse(snow, { lifts: junk }).new24, 6, String(junk));
  }
  const page = '<html><body><p>Last updated 12/30/26 at 8:43 AM</p><table><tr><td>North</td><td>Blue</td><td>Groomed Last Night</td></tr></table></body></html>';
  const v = REPORTS.brundage.parse(app, { groom: page });
  assert.deepEqual([v.runs.length, v.runs[0].groomed, v.runsAt], [1, true, 'Dec 30, 8:43 AM']);
});

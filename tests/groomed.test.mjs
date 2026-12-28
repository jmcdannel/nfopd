// Tests groomedRuns() and groomedByLevel() in nfopd.html: the block between `// groom:pure-start` and `// groom:pure-end`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const block = page.match(/\/\/ groom:pure-start\n([\s\S]*?)\/\/ groom:pure-end/)?.[1];
const { groomedRuns, groomedByLevel } = new Function(`${block}\nreturn { groomedRuns, groomedByLevel };`)();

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
    [['Beginner', ['b', 'e']], ['Intermediate', ['d']], ['Advanced', ['a']], ['Other runs', ['c']]]);
});

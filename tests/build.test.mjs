// build.py gives every release its own browser-cache version, so old cached results are dropped on deploy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url);
test('index.html CACHE_V is the hash of nfopd.html', () => {
  execFileSync('python3', ['build.py'], { cwd: root, stdio: 'ignore' });
  const page = readFileSync(new URL('nfopd.html', root), 'utf8'), out = readFileSync(new URL('index.html', root), 'utf8');
  const want = 'b' + createHash('sha1').update(page, 'utf8').digest('hex').slice(0, 8) + ':';
  assert.match(out, new RegExp(`const CACHE_V = '${want}';`));
  assert.doesNotMatch(out, /const CACHE_V = 'v6:'/);
  assert.match(page, /const CACHE_V = 'v6:';/); // the source (and the local server) keeps the fixed version
});

// The page's inline scripts must parse. A syntax error here blanks the whole site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const file of ['nfopd.html', 'index.html']) {
  test(`${file}: every inline script parses`, () => {
    const page = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    const scripts = [...page.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.ok(scripts.length > 0, 'no inline scripts found');
    scripts.forEach((js, i) => assert.doesNotThrow(() => new Function(js), `script ${i + 1} of ${file}`));
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const where = createRequire(import.meta.url)('../api/where.js');

function call(headers) {
  const res = { headers: {}, statusCode: 200, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  where({ headers, url: '/api/where' }, res);
  return { res, json: JSON.parse(res.body) };
}

test('where returns parsed headers', () => {
  const { res, json } = call({ 'x-vercel-ip-latitude': '43.61', 'x-vercel-ip-longitude': '-116.2', 'x-vercel-ip-city': 'Boise%20City', 'x-vercel-ip-country-region': 'ID', 'x-vercel-ip-country': 'US' });
  assert.deepEqual(json, { lat: 43.61, lon: -116.2, city: 'Boise City', region: 'ID', country: 'US' });
  assert.equal(res.headers['cache-control'], 'private, no-store');
});

test('where returns {} without numeric coords', () => {
  assert.deepEqual(call({}).json, {});
  assert.deepEqual(call({ 'x-vercel-ip-latitude': 'abc', 'x-vercel-ip-longitude': '-116.2' }).json, {});
});

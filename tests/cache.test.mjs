import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { fetchedAt } = createRequire(import.meta.url)('../api/_cache.js');

test('fetchedAt is now for a fresh fetch', () => {
  assert.ok(Math.abs(fetchedAt({ age: 0 }) - Date.now()) < 50);
});
test('fetchedAt goes back by the copy age, stale copies included', () => {
  assert.ok(Math.abs(fetchedAt({ age: 120, stale: true }) - (Date.now() - 120000)) < 50);
});

/**
 * Offline unit tests for the accesscheck probe engine.
 *
 * `runManifest` is the only moving part; it reaches the network through the
 * global `fetch`. Each test replaces `fetch` with a small stub that returns a
 * canned status, so the finding logic is exercised with no live server and no
 * dependencies — exactly what runs in CI.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runManifest } from '../src/probe.js';

/** Install a fake fetch that maps "METHOD path" -> status, and restore after. */
function withFetch(routes, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const path = new URL(url).pathname;
    const key = `${opts.method} ${path}`;
    const status = routes[key] ?? 404;
    return { status };
  };
  return Promise.resolve(fn()).finally(() => { globalThis.fetch = real; });
}

const principals = [
  { name: 'anon' },
  { name: 'alice', headers: { Authorization: 'Bearer a' } },
  { name: 'bob', headers: { Authorization: 'Bearer b' } },
];

test('anonymous caller allowed on a write → critical missing-authentication', async () => {
  const manifest = {
    baseUrl: 'http://x',
    principals,
    checks: [{ name: 'edit product', method: 'PUT', path: '/api/Products/1', owner: 'admin', body: {} }],
  };
  await withFetch({ 'PUT /api/Products/1': 200 }, async () => {
    const { findings } = await runManifest(manifest, { allowWrites: true });
    const anon = findings.filter((f) => f.principal === 'anon');
    assert.equal(anon.length, 1);
    assert.equal(anon[0].severity, 'critical');
    assert.equal(anon[0].kind, 'missing-authentication');
  });
});

test('a different logged-in user allowed → high broken-access-control (IDOR)', async () => {
  const manifest = {
    baseUrl: 'http://x',
    principals,
    checks: [{ name: "bob's basket", method: 'GET', path: '/rest/basket/2', owner: 'bob' }],
  };
  await withFetch({ 'GET /rest/basket/2': 200 }, async () => {
    const { findings } = await runManifest(manifest);
    // owner bob is skipped; anon + alice both reach it
    const alice = findings.find((f) => f.principal === 'alice');
    assert.ok(alice);
    assert.equal(alice.severity, 'high');
    assert.equal(alice.kind, 'broken-access-control');
    assert.ok(!findings.some((f) => f.principal === 'bob'));
  });
});

test('refused request (403) produces no finding', async () => {
  const manifest = {
    baseUrl: 'http://x',
    principals,
    checks: [{ name: 'admin only', method: 'GET', path: '/admin', owner: 'admin' }],
  };
  await withFetch({ 'GET /admin': 403 }, async () => {
    const { findings } = await runManifest(manifest);
    assert.equal(findings.length, 0);
  });
});

test('mutating check without --allow-writes is skipped, not flagged', async () => {
  const manifest = {
    baseUrl: 'http://x',
    principals,
    checks: [{ name: 'delete', method: 'DELETE', path: '/api/Products/1', owner: 'admin' }],
  };
  await withFetch({ 'DELETE /api/Products/1': 200 }, async () => {
    const { findings, ran } = await runManifest(manifest, { allowWrites: false });
    assert.equal(findings.length, 0);
    assert.equal(ran, 0);
  });
});

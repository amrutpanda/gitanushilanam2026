const test = require('node:test');
const assert = require('node:assert/strict');
const createCache = require('../js/admin-read-cache.js');
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const ok = value => json({ success: true, value });

test('reuses snapshots without extending expiry, and expiry does not poll', async () => {
    let time = 1000, calls = 0;
    const cache = createCache({ now: () => time }), load = () => { calls++; return ok(calls); };
    const first = await cache.read('/admin/api/summary', load, 'session');
    assert.equal(first.headers.get('X-Admin-Fetched-At'), '1000');
    time += 44000;
    assert.equal((await (await cache.read('/admin/api/summary', load, 'session')).json()).value, 1);
    time += 1001;
    await Promise.resolve(); assert.equal(calls, 1, 'Expiration alone must never fetch');
    assert.equal((await (await cache.read('/admin/api/summary', load, 'session')).json()).value, 2);
});

test('coalesces identical in-flight reads and returns independently readable responses', async () => {
    let finish, calls = 0;
    const cache = createCache(), load = () => { calls++; return new Promise(resolve => { finish = resolve; }); };
    const a = cache.read('/admin/api/registrations?page=1&search=School', load, 'session');
    const b = cache.read('/admin/api/registrations?search=School&page=1', load, 'session');
    assert.equal(calls, 1); finish(ok('shared'));
    assert.equal((await (await a).json()).value, 'shared');
    assert.equal((await (await b).json()).value, 'shared');
});

test('separates pages/filters and bounds the least recently used snapshots', async () => {
    let calls = 0;
    const cache = createCache({ maxEntries: 2 }), load = () => ok(++calls);
    const read = path => cache.read('/admin/api/registrations?' + path, load, 'session');
    await read('page=1'); await read('page=2'); await read('page=1'); await read('page=1&search=Other');
    assert.equal(calls, 3); await read('page=2'); assert.equal(calls, 4);
});

test('changing the session never reuses another account snapshot', async () => {
    let calls = 0; const cache = createCache(), load = () => ok(++calls);
    await cache.read('/admin/api/summary', load, 'admin-a');
    await cache.read('/admin/api/summary', load, 'admin-b');
    await cache.read('/admin/api/summary', load, 'admin-a');
    assert.equal(calls, 3);
});

test('invalidating during a read rejects stale data and cannot refill the cleared cache', async () => {
    let finish; const cache = createCache();
    const old = cache.read('/admin/api/summary', () => new Promise(resolve => { finish = resolve; }), 'session');
    const rejected = assert.rejects(old, /Dashboard data changed/);
    cache.clear();
    await cache.read('/admin/api/summary', () => ok('fresh'), 'session');
    finish(ok('stale')); await rejected;
    const current = await cache.read('/admin/api/summary', () => { throw Error('Unexpected fetch'); }, 'session');
    assert.equal((await current.json()).value, 'fresh');
});

test('does not cache HTTP failures, application errors, or invalid JSON', async () => {
    for (const loadResponse of [() => json({ success: false }, 403), () => json({ success: false }), () => new Response('invalid')]) {
        let calls = 0; const cache = createCache(), load = () => { calls++; return loadResponse(); };
        await cache.read('/admin/api/summary', load, 'session');
        await cache.read('/admin/api/summary', load, 'session');
        assert.equal(calls, 2);
    }
});

test('only the three approved read endpoints are eligible', () => {
    const cache = createCache();
    for (const path of ['/api/admin/session', '/api/admin/login', '/admin/api/admins', '/admin/api/audit-log', '/admin/api/registrations/1', '/admin/api/submissions', '/admin/api/email-campaigns', '//elsewhere/admin/api/summary']) assert.equal(cache.accepts(path), false, path);
    for (const path of ['/admin/api/summary', '/admin/api/filter-options', '/admin/api/registrations?page=2']) assert.equal(cache.accepts(path), true, path);
});

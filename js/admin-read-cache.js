/* Read snapshots live only in this tab. Authentication and writes always use the API. */
(function (root) {
    'use strict';
    function createAdminReadCache({ ttlMs = 45000, maxEntries = 20, now = Date.now } = {}) {
        const entries = new Map(), pending = new Map();
        const allowed = new Set(['/admin/api/summary', '/admin/api/filter-options', '/admin/api/registrations']);
        let generation = 0, session = '';
        function clear() { generation++; entries.clear(); pending.clear(); }
        function accepts(path) {
            return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
                && allowed.has(new URL(path, 'https://admin.invalid').pathname);
        }
        function response(value) {
            return new Response(value.body, { status: value.status, statusText: value.statusText, headers: value.headers });
        }
        async function read(path, load, token) {
            if (!accepts(path) || !token) throw new Error('This request cannot use the dashboard cache.');
            if (session !== token) { clear(); session = token; }
            const version = generation, url = new URL(path, 'https://admin.invalid');
            url.searchParams.sort();
            const key = url.pathname + url.search;
            for (const [name, value] of entries) if (now() - value.fetchedAt >= ttlMs) entries.delete(name);
            if (entries.has(key)) {
                const value = entries.get(key); entries.delete(key); entries.set(key, value);
                return response(value);
            }
            let request = pending.get(key);
            if (!request) {
                request = (async () => {
                    const original = await load(), body = await original.text();
                    const value = { body, status: original.status, statusText: original.statusText,
                        headers: [...original.headers], fetchedAt: now() };
                    let successful = false;
                    try { successful = original.status === 200 && JSON.parse(body).success === true; } catch { /* Do not cache invalid responses. */ }
                    if (successful) {
                        value.headers.push(['X-Admin-Fetched-At', String(value.fetchedAt)]);
                        if (generation === version) {
                            entries.set(key, value);
                            while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
                        }
                    }
                    return value;
                })();
                pending.set(key, request);
            }
            try {
                const value = await request;
                if (generation !== version || session !== token) throw new Error('Dashboard data changed. Refresh to load the latest records.');
                return response(value);
            } finally {
                if (pending.get(key) === request) pending.delete(key);
            }
        }
        return { accepts, read, clear };
    }
    if (typeof module === 'object' && module.exports) module.exports = createAdminReadCache;
    else root.createAdminReadCache = createAdminReadCache;
})(globalThis);

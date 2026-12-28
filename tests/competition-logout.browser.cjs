// Local page files with synthetic sessions. All requests are intercepted.
const { chromium } = require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const site = process.env.ADMIN_WEBSITE_DIR || path.resolve(__dirname, '..');
const staged = process.env.ADMIN_STAGED_DIR || site;

async function check(browser, scenario) {
    const local = scenario === 'local';
    const origin = local ? 'http://127.0.0.1:5500' : 'https://organizer.test';
    const key = local ? 'gitanushilanam_local_competition_admin' : 'gitanushilanam_admin_session';
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [], requests = [];
    let finishSession;
    const sessionGate = new Promise(resolve => { finishSession = resolve; });
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(6000);
    await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin === origin) {
            if (url.pathname === '/fixture') return route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' });
            const candidate = path.join(staged, url.pathname);
            const file = fs.existsSync(candidate) ? candidate : path.join(site, url.pathname);
            return fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort();
        }
        const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type' };
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (url.pathname === '/admin/api/competitions/session') {
            if (scenario === 'loading') await sessionGate;
            return route.fulfill({ headers, json: { success: true, admin: { name: 'Fixture organizer' },
                rounds: [{ id: 'main-quiz-r1', mode: 'online', title: 'Quiz' }] } });
        }
        if (url.pathname === '/admin/api/competitions/summary') return route.fulfill({ headers, json: { success: true, registered: 5 } });
        if (url.pathname === '/api/admin/logout') {
            requests.push([req.method(), req.headers().authorization]);
            if (scenario === 'failed') return route.abort('failed');
            if (scenario === 'stalled' || scenario === 'loading') return;
            return route.fulfill({ headers, json: { success: true } });
        }
        return route.abort();
    });
    await page.goto(origin + '/fixture');
    await page.evaluate(key => sessionStorage.setItem(key, 'synthetic-session'), key);
    await page.goto(origin + '/admin-competitions.html');
    if (scenario !== 'loading') await page.locator('.cm-card').first().waitFor();
    await page.getByRole('button', { name: 'Log out' }).click();
    if (scenario === 'stalled') {
        assert.ok(await page.locator('#cmLogout').isDisabled());
        assert.ok(await page.locator('#cmWorkspace').isHidden());
        assert.equal(await page.locator('#cmView').innerText(), '');
        assert.equal(await page.evaluate(key => sessionStorage.getItem(key), key), null);
    }
    if (scenario === 'loading') finishSession();
    if (local) {
        await page.getByText('Signed out.', { exact: true }).waitFor();
        assert.ok(await page.locator('#cmLocalLogin').isVisible());
    } else {
        await page.waitForURL(origin + '/admin-login.html');
        assert.ok(await page.locator('#adminLoginForm').isVisible());
    }
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), key), null);
    assert.equal(await page.locator('#cmWorkspace:visible').count(), 0);
    assert.equal(await page.getByText('Fixture organizer').count(), 0);
    assert.deepEqual(requests, local ? [] : [['POST', 'Bearer synthetic-session']]);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS', scenario);
}

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
    try {
        for (const scenario of ['success', 'failed', 'stalled', 'loading', 'local']) await check(browser, scenario);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

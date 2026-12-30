// Mock API only: this check never connects to a real database or sends emails.
const { chromium } = require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const site = process.env.ADMIN_WEBSITE_DIR || path.resolve(__dirname, '..');
const staged = process.env.ADMIN_STAGED_DIR || site;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
    try {
        for (const { role, auxiliaryFailure = false } of [{ role: 'super_admin' }, { role: 'admin' }, { role: 'super_admin', auxiliaryFailure: true }]) {
            const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), calls = [], errors = [];
            page.setDefaultTimeout(7000);
            page.on('pageerror', error => errors.push(error.message));
            await page.clock.install();
            await page.addInitScript(() => { if (window.top === window && location.origin === 'http://127.0.0.1:5500') sessionStorage.setItem('gitanushilanam_admin_session', 'mock-admin-session'); });
            let version = 1, counted, draft;
            await page.route('**/*', async route => {
                const request = route.request(), url = new URL(request.url());
                if (url.origin === 'http://127.0.0.1:8787') {
                    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': 'http://127.0.0.1:5500', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
                    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
                    calls.push({ path: url.pathname, method: request.method(), query: url.search });
                    let data = { success: true };
                    // Reproduce the real startup race: the school POST finishes while dashboard GETs are loading.
                    if (['/admin/api/summary', '/admin/api/filter-options', '/admin/api/registrations'].includes(url.pathname)) await new Promise(resolve => setTimeout(resolve, 100));
                    if (url.pathname === '/admin/api/school-registrations') await new Promise(resolve => setTimeout(resolve, 40));
                    if (auxiliaryFailure && url.pathname === '/admin/api/admins') return route.fulfill({ status: 500, headers, body: JSON.stringify({ success: false, message: 'Admin accounts temporarily unavailable.' }) });
                    if (url.pathname === '/api/admin/session') data.admin = { role, name: 'Fixture Admin', email: 'fixture@example.test' };
                    else if (url.pathname === '/admin/api/summary') data = { ...data, summary: { total: 60, quiz: 60, shloka_recitation: 2, animated_bg_video: 1, treasure_hunt: 0 }, participant_groups: {}, review: {}, daily_registrations: [], participants_by_state: [] };
                    else if (url.pathname === '/admin/api/filter-options') data = { ...data, countries: ['India'], states: ['Odisha'] };
                    else if (url.pathname === '/admin/api/registrations') {
                        const number = Number(url.searchParams.get('page')) || 1;
                        data = { ...data, page: number, total_pages: 2, total: 60, registrations: [{ id: number, name: `Participant ${number} v${version}`, email: 'fixture@example.test', phone: '0000000000', registration_type: 'individual', participant_group: 'junior', bhagavad_gita_quiz: 1 }] };
                        if (url.searchParams.get('search') === 'Concurrent') await new Promise(resolve => setTimeout(resolve, 70));
                    } else if (url.pathname.startsWith('/admin/api/registrations/')) version++;
                    else if (url.pathname === '/admin/api/school-registrations') data = { ...data, schools: [], students: [], total: 0, page_size: 30 };
                    else if (url.pathname === '/admin/api/email-campaigns/rounds') {
                        data.rounds=[
                            {id:'main-quiz-r1',competition:'bhagavad_gita_quiz',label:'Qualified for Round 2'},
                            {id:'quiz-r2',competition:'bhagavad_gita_quiz',label:'Qualified for Final interview'},
                            {id:'shloka-r1',competition:'shloka_recitation',label:'Qualified for Round 2'}
                        ];
                    } else if (url.pathname === '/admin/api/email-campaigns/count') {
                        counted=request.postDataJSON();
                        data={...data,recipient_count:73,unique_email_count:73};
                    } else if (url.pathname === '/admin/api/email-campaigns' && request.method() === 'POST') {
                        draft=request.postDataJSON();
                        data.campaign_id='draft';
                    } else if (url.pathname === '/admin/api/email-campaigns/draft') {
                        data.campaign={audience:'Bhagavad Gita Quiz · Sub-Junior · Individual · All schools',recipient_count:73,unique_email_count:73};
                        data.preview={subject:draft.subject,html:'<p>Sample email</p>'};
                    } else if (url.pathname === '/admin/api/email-campaigns') data.campaigns = [];
                    else if (url.pathname === '/admin/api/email-campaigns/usage') data.usage = { available: false, message: 'No allowance configured.' };
                    else if (url.pathname === '/admin/api/admins') data.admins = [];
                    else if (url.pathname === '/admin/api/audit-log') data.entries = [];
                    else if (url.pathname === '/admin/api/submissions') data = { ...data, page: 1, total_pages: 1, total: 0, participants: [], counts: { eligible_participants: 0, submitted_links: 0, missing_links: 0 } };
                    return route.fulfill({ status: 200, headers, body: JSON.stringify(data) });
                }
                if (url.origin !== 'http://127.0.0.1:5500') return route.abort();
                const relative = decodeURIComponent(url.pathname).replace(/^\//, '');
                const candidate = path.join(staged, relative), file = fs.existsSync(candidate) ? candidate : path.join(site, relative);
                if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
                const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
                return route.fulfill({ path: file, contentType: types[path.extname(file)] });
            });
            await page.goto('http://127.0.0.1:5500/admin.html');
            await page.getByText('Participant 1 v1', { exact: true }).waitFor();
            await page.waitForFunction(() => !document.getElementById('refreshDashboardButton').disabled);
            assert.equal(await page.locator('#totalRegistrations').innerText(), '60', 'Summary must appear on initial load without pressing Refresh');
            assert.equal(calls.filter(c => c.path === '/admin/api/school-registrations').length, role === 'super_admin' ? 1 : 0);
            assert.equal(calls.filter(c => c.path === '/admin/api/summary').length, 1, 'Startup must not need a retry');
            if (auxiliaryFailure) assert.match(await page.locator('#dashboardStatus').innerText(), /Admin accounts temporarily unavailable/);
            const refreshButton = page.locator('#refreshDashboardButton');
            assert.equal(await refreshButton.isVisible(), true);
            assert.equal(await refreshButton.evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
            if (role === 'super_admin' && !auxiliaryFailure) {
                await page.screenshot({ path: '/tmp/admin-dashboard-initial-load/desktop.png' });
                await page.setViewportSize({ width: 390, height: 844 });
                const box = await refreshButton.boundingBox();
                assert.ok(box.width >= 160 && box.height >= 44 && box.x >= 0 && box.x + box.width <= 390, 'Refresh must be large and fit the mobile screen');
                await page.screenshot({ path: '/tmp/admin-dashboard-initial-load/mobile.png' });
                await page.setViewportSize({ width: 1440, height: 900 });
            }
            assert.equal(await page.locator('#submissions').isVisible(), role === 'admin');
            assert.equal(await page.locator('a[href="#submissions"]').isVisible(), role === 'admin');
            assert.equal(await page.locator('a[href="admin-competitions.html"]').isVisible(), role === 'super_admin');
            assert.equal(calls.filter(c => c.path === '/admin/api/submissions').length, role === 'admin' ? 1 : 0);
            assert.match(await page.locator('#summaryFetchedAt').innerText(), /IST/);
            assert.match(await page.locator('#registrationsFetchedAt').innerText(), /IST/);
            const registrations = () => calls.filter(c => c.path === '/admin/api/registrations').length;
            await page.click('#nextPageButton'); await page.getByText('Participant 2 v1', { exact: true }).waitFor();
            await page.click('#previousPageButton'); await page.getByText('Participant 1 v1', { exact: true }).waitFor();
            assert.equal(registrations(), 2, 'Returning to page one must reuse the snapshot');
            const beforeExpiry = calls.length;
            await page.clock.fastForward(46000);
            assert.equal(calls.length, beforeExpiry, 'Expiry must not poll any API');
            await page.evaluate(() => loadRegistrations(1));
            assert.equal(registrations(), 3, 'Next read after expiry must fetch');
            const beforeRefresh = calls.length;
            await page.click('#refreshDashboardButton');
            await page.waitForFunction(() => !document.getElementById('refreshDashboardButton').disabled);
            assert.equal(calls.length, beforeRefresh + 3, 'Refresh must fetch summary, filters and current page');
            const concurrentBefore = registrations();
            await page.evaluate(() => Promise.all(Array.from({ length: 3 }, () => adminFetch('/admin/api/registrations?page=1&search=Concurrent').then(r => r.json()))));
            assert.equal(registrations(), concurrentBefore + 1);
            const authBefore = calls.filter(c => c.path === '/api/admin/session').length;
            await page.evaluate(() => Promise.all([adminFetch('/api/admin/session'), adminFetch('/api/admin/session')]));
            assert.equal(calls.filter(c => c.path === '/api/admin/session').length, authBefore + 2, 'Session checks must not be cached');
            if (role === 'super_admin') {
                const beforeWrite = registrations();
                await page.evaluate(async () => {
                    await adminFetch('/admin/api/registrations/1', { method: 'PATCH', body: '{}' });
                    await loadRegistrations(1);
                });
                await page.getByText('Participant 1 v2', { exact: true }).waitFor();
                assert.equal(registrations(), beforeWrite + 1, 'Writes must invalidate registration snapshots');
                await page.evaluate(() => adminFetch('/admin/api/registrations/1', { method: 'DELETE' }));
                await page.evaluate(() => loadRegistrations(1));
                assert.equal(registrations(), beforeWrite + 2, 'Deletes must also invalidate snapshots');
                const beforeSchoolRead = registrations();
                await page.evaluate(async () => {
                    await adminFetch('/admin/api/school-registrations', { method: 'POST', body: '{}' });
                    await adminFetch('/admin/api/school-registrations/export', { method: 'POST', body: '{}' });
                    await loadRegistrations(1);
                });
                assert.equal(registrations(), beforeSchoolRead, 'Read-only school POSTs must preserve dashboard snapshots');
                await page.evaluate(async () => {
                    await adminFetch('/admin/api/school-registrations/1000100001', { method: 'PATCH', body: '{}' });
                    await loadRegistrations(1);
                });
                assert.equal(registrations(), beforeSchoolRead + 1, 'School edits must still invalidate snapshots');
            }
            assert.equal(await page.isVisible('#emailParticipants'),role==='super_admin');
            if (role==='super_admin' && !auxiliaryFailure) {
                const filters={competition:'bhagavad_gita_quiz',participant_group:'sub_junior',registration_type:'individual',school:'all',qualification_round:'all'};
                assert.equal(calls.filter(c=>c.path.endsWith('/rounds')).length,0);
                await page.selectOption('#emailTemplate','subjuniorQuiz');
                assert.equal(await page.inputValue('#emailAudience'),'filtered');
                assert.match(await page.inputValue('#emailMessage'),/Sunday, 3 January 2027/);
                assert.match(await page.inputValue('#emailMessage'),/Arjunas-Chariot-Quest-Study-Booklet/);
                await page.setViewportSize({width:390,height:844});
                for (const select of await page.locator('#emailFilters select').all()) {
                    const box=await select.boundingBox();
                    assert.ok(box && box.x>=0 && box.x+box.width<=390,'Recipient filters must fit on mobile');
                }
                await page.click('#countEmailRecipients');
                await page.locator('#emailRecipientCount').getByText(/73 emails/).waitFor();
                assert.deepEqual(counted,{filters});
                assert.equal(draft,undefined,'Count must not prepare a draft');
                await page.setViewportSize({width:1440,height:900});
                await page.click('#sendEmailButton');
                await page.waitForSelector('#startCampaign:enabled');
                assert.equal(draft.audience,'filtered');
                assert.deepEqual(draft.filters,filters);
                assert.equal(draft.registration_ids,undefined);
                assert.match(await page.innerText('#campaignPreviewCount'),/Sub-Junior.*73 emails/);
                assert.match(await page.innerText('#previewAllowanceNote'),/173 emails/);
                await page.click('#reviewAllowance');
                assert.ok(await page.isVisible('#campaignAllowanceRemaining'));
                await page.selectOption('#emailQualification','main-quiz-r1');
                assert.equal(await page.innerText('#emailRecipientCount'),'');
                assert.equal(await page.isVisible('#campaignPreview'),false);
                assert.ok(await page.isDisabled('#startCampaign'));
                await page.selectOption('#emailGroup','junior');
                await page.selectOption('#emailSchool','jnv');
                await page.click('#countEmailRecipients');
                await page.locator('#emailRecipientCount').getByText(/73 emails/).waitFor();
                assert.deepEqual(counted.filters,{...filters,qualification_round:'main-quiz-r1',participant_group:'junior',school:'jnv'});
                await page.selectOption('#emailCompetition','shloka_recitation');
                assert.equal(await page.inputValue('#emailQualification'),'all');
                assert.deepEqual(await page.locator('#emailQualification option').evaluateAll(options=>options.map(o=>o.value)),['all','shloka-r1']);
                await page.selectOption('#emailQualification','shloka-r1');
                await page.selectOption('#emailTemplate','general');
                await page.selectOption('#emailTemplate','subjuniorQuiz');
                assert.equal(await page.inputValue('#emailQualification'),'all');
                assert.equal(calls.filter(c=>c.path.endsWith('/rounds')).length,1);
                await page.selectOption('#emailCompetition','all');
                assert.ok(await page.isDisabled('#emailQualification'));
                await page.selectOption('#emailAudience','selected');
                assert.equal(await page.isVisible('#emailFilters'),false);
                assert.equal(await page.isVisible('#manualEmailSelection'),true);
                assert.ok(!calls.some(c=>c.path.endsWith('/start')));
            }
            const beforeLeave = registrations();
            await page.evaluate(() => { dispatchEvent(new Event('pagehide')); });
            await page.evaluate(() => loadRegistrations(1));
            assert.equal(registrations(), beforeLeave + 1, 'Leaving must clear cached reads');
            assert.equal(await page.evaluate(() => localStorage.length), 0);
            assert.equal(await page.evaluate(() => sessionStorage.length), 1, 'Only the login token should be stored');
            assert.deepEqual(errors, []);
            await context.close();
            console.log('PASS:', role, auxiliaryFailure ? 'with unavailable admin panel' : '', 'automatic initial load with all dashboard scripts, visible refresh, visibility, request reuse, expiry without polling, refresh, request coalescing, fresh authentication, invalidation and storage checks.');
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

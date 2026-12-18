// Synthetic status responses only; no server, login credentials or database needed.
const { chromium } = require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const script = process.env.EXAM_UI_SCRIPT || path.resolve(__dirname, '../js/official-exam.js');
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
    try {
        const page = await browser.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
        await page.goto('http://127.0.0.1:5500/');
        await page.addScriptTag({ path: script });
        const now = Date.now(), future = now + 3600000;
        const submitted = { id: 'previous-paper', status: 'submitted', receipt: 'fixture', language: 'en', result: 'pending_publication' };
        const base = { server_time: now, exam: { opens_at: future, closes_at: future + 86400000, duration_ms: 1200000, step_ms: 60000 }, remaining_submissions: 8, can_start_new: false, unavailable: 'This examination has not opened yet.' };
        async function show(data) {
            await page.evaluate(async data => {
                window.testExam?.reset();
                document.querySelectorAll('dialog').forEach(node => node.remove());
                window.testCalls = [];
                window.testExam = createOfficialExam(async path => {
                    window.testCalls.push(path);
                    if (!path.endsWith('/status')) throw Error('This test must never start or submit an exam.');
                    return data;
                }, () => {}, () => 'Fixture Junior', { id: 'main-quiz-r1', category: 'Junior' }, 'fixture-junior');
                await window.testExam.open();
            }, data);
        }
        for (const attempt of [null, submitted]) {
            await show({ ...base, attempt });
            assert.match(await page.locator('#practiceInfo').innerText(), /has not opened yet/);
            assert.equal(await page.locator('#practiceStart').isDisabled(), true);
            assert.equal(await page.getByRole('heading', { name: 'Submission received', exact: true }).count(), 0);
            assert.equal(await page.locator('#practicePreviousSubmission').isVisible(), !!attempt);
            if (attempt) assert.match(await page.locator('#practicePreviousSubmission').innerText(), /remaining: 8/);
        }
        for (const unavailable of ['The examination start window has closed.', 'This examination is not open yet.']) {
            await show({ ...base, attempt: submitted, unavailable });
            assert.equal(await page.locator('#practiceInfo').innerText(), unavailable);
            assert.equal(await page.locator('#practiceStart').isDisabled(), true);
        }
        await show({ ...base, attempt: submitted, can_start_new: true, unavailable: null });
        assert.equal(await page.locator('#practiceStart').isEnabled(), true);
        assert.match(await page.locator('#practiceInfo').innerText(), /remaining: 8/);
        await show({ ...base, attempt: submitted, remaining_submissions: 0 });
        assert.equal(await page.locator('#practiceTitle').innerText(), 'Submission received');
        assert.match(await page.locator('#examResultMessage').innerText(), /No submissions remaining/);
        await show({ ...base, attempt: { ...submitted, status: 'active' }, unavailable: null });
        assert.equal(await page.locator('#practiceStart').innerText(), 'Resume exam');
        assert.equal(await page.locator('#practiceStart').isEnabled(), true);
        await show({ ...base, attempt: { ...submitted, status: 'incomplete' } });
        assert.equal(await page.locator('#practiceTitle').innerText(), 'Attempt incomplete');

        // A waiting returning participant automatically sees Start once opening arrives.
        await page.clock.install();
        await page.evaluate(async ({ base, submitted }) => {
            window.testExam.reset();
            document.querySelectorAll('dialog').forEach(node => node.remove());
            window.testCalls = [];
            window.testExam = createOfficialExam(async path => {
                window.testCalls.push(path);
                if (!path.endsWith('/status')) throw Error('Opening the window must not start an attempt.');
                const open = window.testCalls.length > 1;
                return { ...base, attempt: submitted, server_time: Date.now(), exam: { ...base.exam, opens_at: Date.now() + (open ? -1000 : 1000) }, can_start_new: open, unavailable: open ? null : base.unavailable };
            }, () => {}, () => 'Fixture Junior', { id: 'main-quiz-r1', category: 'Junior' }, 'fixture-junior');
            await window.testExam.open();
        }, { base, submitted });
        await page.clock.fastForward(1100);
        await page.waitForFunction(() => !document.getElementById('practiceStart').disabled);
        assert.equal(await page.evaluate(() => testCalls.length), 2);
        assert.deepEqual(errors, []);
        console.log('PASS: first login, returning participant, closed/paused windows, repeat attempt, exhausted allowance, resume, incomplete attempt and automatic opening. No exam writes.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

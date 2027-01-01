// Exercise the public UI with a simulated clock. All responses are local fixtures.
const { chromium } = require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:5500';
const minute = 60000;

async function check(browser, mode) {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install();
    const t = Date.now();
    const waiting = mode === 'waiting';
    const exam = { id:'main-quiz-r1', title:'Quiz', competition:'bhagavad_gita_quiz',
        opens_at:t+(waiting ? 90 : -1)*minute, closes_at:t+120*minute, duration_ms:20*minute,
        step_ms:minute, save_ms:5*minute, delivery_ms:minute };
    const participant = { name:'Fixture', category:'sub_junior', reference:'fixture', email:'test@example.test', phone:'fixture' };
    const submitted = mode === 'receipt';
    const replies = {
        login:{session_token:'fixture'},
        profile:{participant,exams:[exam],announcements:[]},
        'participant-submissions':{participant,competitions:[],server_time:new Date(t).toISOString()},
        status:{exam,attempt:submitted ? {id:'done',status:'submitted',receipt:'fixture'} : null,
            remaining_submissions:submitted ? 0 : 1, can_start_new:!waiting && !submitted,
            unavailable:waiting ? 'This examination has not opened yet.' : null},
        start:{attempt:{id:'fixture',language:'en',status:'active',position:0,started_at:t,deadline:t+20*minute,
                next_at:t+minute,delivery_ms:minute,attempt_no:1,session_version:1,revision:0},
            questions:Array.from({length:20},(_,i)=>({text:'Question '+i,options:['A','B','C','D']})),
            answers:Array(20).fill(0),step_ms:minute},
        save:{attempt:{status:'active',revision:1,saved_at:t+5*minute}},logout:{}
    };
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) {
            let file = path.join(site,url.pathname);
            if (!fs.existsSync(file) && process.env.WEBSITE_SOURCE) file = path.join(process.env.WEBSITE_SOURCE,url.pathname);
            return fs.existsSync(file) ? route.fulfill({path:file}) : route.abort();
        }
        if (url.origin !== 'http://127.0.0.1:8787') return route.abort();
        const reply = replies[url.pathname.split('/').pop()];
        return reply ? route.fulfill({json:{success:true,server_time:t,...reply}}) : route.abort();
    });
    await page.goto(origin + (mode==='submissions' ? '/submissions.html' : '/main-quiz.html'+(mode==='results'?'?view=result':'')));
    if (mode==='submissions') await page.evaluate(()=>window.onSubmissionLoginVerified('fixture'));
    await page.fill('#submissionEmail',participant.email);
    await page.fill('#submissionPhone','9000000104');
    await page.click('#submissionLoginForm button');
    await page.waitForSelector('#submissionAccount');
    if (submitted) await page.waitForSelector('#examResultMessage');
    if (waiting || mode==='ready') {
        await page.waitForSelector('#practiceStart');
        assert.equal(await page.isDisabled('#practiceStart'),waiting);
    }
    if (mode==='active') {
        await page.click('#practiceStart');
        await page.waitForSelector('#practiceQuestion');
        await page.clock.fastForward(6*minute);
        assert(await page.isVisible('#practiceQuestion'));
        assert.match(await page.innerText('#totalTime'),/^(13:59|14:00)$/);
    } else {
        const limit = (waiting || mode==='ready' ? 30 : 5)*minute;
        await page.clock.fastForward(limit-5000);
        assert(await page.isVisible('#submissionAccount'),mode+' signed out too soon');
        await page.mouse.move(135,112);
        await page.clock.fastForward(limit-5000);
        assert(await page.isVisible('#submissionAccount'),mode+' failed to count mouse movement');
        await page.clock.fastForward(8000);
        assert(await page.isVisible('#submissionLogin'),mode+' failed to sign out');
        assert.match(await page.innerText('#submissionLoginStatus'),/inactivity/);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',mode);
    await page.close();
}
(async()=>{
    const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome',args:['--no-sandbox']});
    try {
        for (const mode of ['waiting','ready','results','receipt','submissions','active']) await check(browser,mode);
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

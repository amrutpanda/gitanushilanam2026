// Mobile tab recovery against a synthetic exam. No accounts, Worker or DB required.
const { chromium } = require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const script = path.resolve(__dirname, '../js/official-exam.js');

(async () => {
    const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome', headless:true });
    try {
        for (const language of ['en','hi']) {
            const context = await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
            context.setDefaultTimeout(5000);
            await context.route('**/*', r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
            let attempt, owner, starts = 0;
            const exam = {id:'main-quiz-r1',title:'Fixture',duration_ms:1200000,step_ms:60000};
            const questions = Array.from({length:20},(_,i)=>({text:'Fixture '+i,marks:i===0?2:1,options:['First','Second']}));
            await context.exposeFunction('post', (url,data)=>{
                const server_time = Date.now();
                if (url.endsWith('/status')) return {attempt,server_time,exam,remaining_submissions:1};
                if (url.endsWith('/submit')) {
                    assert.equal(data.session,owner);
                    assert.equal(data.answers[0],1);
                    return {attempt:{...attempt,status:'submitted',receipt:'test-receipt'}};
                }
                assert.ok(url.endsWith('/start'));
                starts++;
                if (!attempt) {
                    owner = data.session;
                    attempt = {id:data.id,language:data.language,status:'active',session_version:1,attempt_no:1,revision:0,
                        started_at:server_time,deadline:server_time+exam.duration_ms,next_at:server_time+exam.step_ms,position:0};
                    throw Error('Lost first response');
                }
                assert.equal(data.id,attempt.id);
                assert.equal(data.session,owner);
                assert.equal(data.language,language);
                return {attempt,server_time,questions,step_ms:exam.step_ms,answers:questions.map(()=>0)};
            });
            async function open() {
                const p = await context.newPage();
                await p.goto('http://127.0.0.1:5500/');
                await p.addScriptTag({path:script});
                await p.evaluate(({exam,language})=>window.createOfficialExam(window.post,()=>{},()=> 'Test',exam,'fixture').open(language),{exam,language});
                assert.match(await p.innerText('#practiceBody'),language==='hi'?/34 अंक/:/34 marks/);
                await p.tap('#practiceStart');
                return p;
            }
            const failed = await open();
            await failed.waitForFunction(()=>document.querySelector('#practiceInfo')?.textContent.includes('Lost first response'));
            assert.equal(await failed.evaluate(async()=> (await navigator.locks.query()).held.length),0);
            const stored = await failed.evaluate(()=>JSON.stringify(localStorage));
            for (const secret of [owner,attempt.id,'fixture']) assert.ok(!stored.includes(secret));
            await failed.close();
            const resumed = await open();
            await resumed.locator('#practiceOptions input').first().check();
            assert.match(await resumed.innerText('#practiceKind'),language==='hi'?/2 अंक/:/2 marks/);
            await resumed.tap('#practiceNext');
            const second = await open();
            await second.waitForFunction(()=>document.querySelector('#practiceInfo')?.textContent.includes('another tab'));
            assert.equal(starts,2);
            await resumed.close();
            await second.tap('#practiceStart');
            await second.waitForFunction(()=>document.querySelector('#practiceCount')?.textContent.includes('1 / 20'));
            assert.equal(await second.textContent('#practiceTitle'),'Question 2 of 20');
            await second.tap('#practiceSubmit');
            await second.tap('#practiceFinish');
            await second.waitForSelector('#examResultMessage');
            assert.equal(await second.evaluate(()=>localStorage.length),0);
            await context.close();
        }
        console.log('PASS: mobile English and Hindi, lost Start response, competing tab, draft recovery and cleanup.');
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

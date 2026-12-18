// Simulate lost requests, lost acknowledgements, expiry and recovery without live logins.
const {chromium}=require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true});
    try {
        for (const mode of ['offline','invalid-receipt','retry','late','checkpoint','expired','delivery']) {
            const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
            p.setDefaultTimeout(5000);
            await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
            await p.goto('http://127.0.0.1:5500/');
            await p.addScriptTag({path:path.resolve(__dirname,'../js/official-exam.js')});
            await p.clock.install();
            await p.evaluate(async mode=>{
                const t=Date.now(), exam={id:'main-quiz-r1',title:'Test',category:'Junior',duration_ms:1200000,step_ms:60000};
                const previous={id:crypto.randomUUID(),attempt_no:1,status:'incomplete',language:'en',started_at:t-1300000,deadline:t-100000,
                    session_version:1,revision:0,position:0,saved_at:null,receipt:null,delivery_ms:60000};
                const questions=Array.from({length:20},(_,i)=>({text:'Q'+i,options:['A','B']}));
                window.submissions=[];
                let current=null;
                async function api(url,data){
                    if(url.endsWith('/status')){
                        const attempt=mode==='checkpoint'?{...previous,saved_at:t-1000000,position:5}:
                            mode==='delivery'?{...previous,status:'active',deadline:t-10000}:
                            mode==='expired'||submissions.length?previous:null;
                        return {server_time:t,exam,attempt,remaining_submissions:1,can_start_new:mode!=='expired',
                            recovery:mode==='checkpoint'?'checkpoint':submissions.length?'restart':null};
                    }
                    if(url.endsWith('/start')){
                        current={...previous,id:data.id,status:'active',started_at:t,deadline:t+1200000,next_at:t+60000};
                        return {server_time:t,attempt:current,step_ms:60000,questions,answers:Array(20).fill(0)};
                    }
                    if(!url.endsWith('/submit')) throw Error('Unexpected call');
                    submissions.push(JSON.parse(JSON.stringify(data)));
                    if(mode==='late')throw Object.assign(Error('Expired'),{status:410});
                    if(submissions.length===1) {
                        if(mode==='invalid-receipt') return {attempt:{...current,status:'submitted',receipt:null}};
                        throw Error('Failed to fetch');
                    }
                    return {attempt:{...current,status:'submitted',receipt:'synthetic-receipt'}};
                }
                await createOfficialExam(api,()=>{},()=> 'Test',exam,'fixture').open();
            },mode);
            if(mode==='checkpoint'){
                assert.equal(await p.innerText('#practiceStart'),'Resume exam');
                assert.match(await p.innerText('#practiceInfo'),/question 6 with 15:00/);
                assert.equal(await p.isDisabled('#practiceMedium'),true);
            }else if(mode==='expired'){
                assert.match(await p.innerText('#examResultMessage'),/No answers were saved/);
                assert.equal(await p.locator('#practiceStart').count(),0);
            }else if(mode==='delivery'){
                assert.match(await p.innerText('#practiceInfo'),/Answering time has ended/);
                assert.equal(await p.locator('#practiceQuestion').count(),0);
            }else{
                await p.tap('#practiceStart');
                await p.tap('#practiceOptions label:first-child');
                if(mode==='retry') await p.clock.fastForward(1200000);
                else {await p.tap('#practiceSubmit');await p.tap('#practiceFinish');}
                if(mode==='late'){
                    await p.waitForFunction(()=>document.querySelector('#practiceStart')?.textContent==='Start again');
                    assert.match(await p.innerText('#practiceInfo'),/No submission or saved answers/);
                }else{
                    await p.waitForFunction(()=>document.querySelector('#practiceNotice')?.textContent.includes('not confirmed'));
                    assert.equal(await p.locator('#examResultMessage').count(),0);
                    assert.ok(await p.evaluate(()=>document.querySelector('#practiceScroll').inert));
                    if(mode==='offline')await p.evaluate(()=>window.dispatchEvent(new Event('online')));
                    else await p.clock.fastForward(2100);
                    await p.waitForFunction(()=>document.querySelector('#practiceTitle')?.textContent==='Submission received');
                    const calls=await p.evaluate(()=>submissions);
                    assert.equal(calls.length,2);
                    assert.deepEqual(calls[0],calls[1]);
                    assert.equal(calls[0].answers[0],1);
                }
            }
            console.log('PASS',mode);
            await p.close();
        }
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

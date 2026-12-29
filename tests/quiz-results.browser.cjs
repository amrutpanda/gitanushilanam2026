// Local static files and synthetic responses only. Exercise real controls and XLSX output.
const {chromium}=require(process.env.EXAM_PLAYWRIGHT_MODULE || 'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site=path.resolve(__dirname,'..');
const origin='http://127.0.0.1:5500';
const round={id:'main-quiz-r1',title:'Quiz · Round 1',competition:'bhagavad_gita_quiz',mode:'online'};
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, GET, OPTIONS'};
async function screenshot(page,name) {
    if(!process.env.QUIZ_SCREENSHOTS)return;
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.screenshot({path:path.join(process.env.QUIZ_SCREENSHOTS,name+'.png'),fullPage:true});
}
const errors=[];
async function setup(browser,api,width=1280) {
    const page=await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===origin) {
            let file=path.join(site,url.pathname);
            if(!fs.existsSync(file) && process.env.WEBSITE_SOURCE)file=path.join(process.env.WEBSITE_SOURCE,url.pathname);
            if(!fs.existsSync(file))return route.abort();
            return route.fulfill({path:file});
        }
        if(url.origin!=='http://127.0.0.1:8787')return route.abort();
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
        const data=api(url,req);
        if(!data){errors.push('Unexpected request '+url.pathname);return route.abort();}
        return route.fulfill({status:data.status||200,headers,json:{success:true,...data}});
    });
    return page;
}
async function results(browser) {
    let selected=1,absent=false,marks=0,released=true;
    const page=await setup(browser,(url,req)=>{
        if(url.pathname.endsWith('/login'))return {session_token:'fixture'};
        if(url.pathname.endsWith('/logout'))return {};
        if(url.pathname.endsWith('/marks')){
            marks++;
            assert.equal(req.headers().authorization,'Bearer fixture');
            return released?{result:{score:selected?30:0,maximum:34}}:{status:403,success:false,message:'Marks are not available for your group yet.'};
        }
        if(url.pathname.endsWith('/profile'))return {
            participant:{reference:'registration:7',name:'Ananya',category:selected===null?'sub_junior':'junior'},exams:[round],
            announcements:selected===null?[]:[{round:round.id,qualified:selected,absent, ...(selected?{
                instructions:'Private joining instructions',next_round:{window:'10 January 2027',update:'We will post the exact time here on 5 January 2027.',format:'Online via Zoom and a live quiz platform',device:'Laptop or mobile phone with a stable internet connection'}}:{})}]
        };
    });
    await page.goto(origin+'/index.html');
    const nav=page.locator('#participants');
    assert.deepEqual(await nav.locator('a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),['main-quiz.html?view=result','main-quiz.html','sample-quiz.html']);
    await nav.locator('a').first().click();
    async function login(){
        await page.fill('#submissionEmail','example@example.test');
        await page.fill('#submissionPhone','9999999999');
        await page.click('#submissionLoginForm button[type=submit]');
        await page.locator('#submissionAccount:visible').waitFor();
    }
    async function checkHeading(text,color){
        const heading=page.getByRole('heading',{name:text,exact:true});
        assert.deepEqual(await heading.evaluate(el=>{
            const style=getComputedStyle(el);
            return [style.color,style.fontWeight];
        }),[color,'800']);
    }
    await login();
    await checkHeading('Congratulations! You’ve qualified for Round 2. 🎉','rgb(16, 80, 57)');
    assert.equal(marks,0);
    const schedule=page.locator('.qualified .quiz-schedule');
    assert.equal(await schedule.locator('h3').first().innerText(),'📅 Round 2');
    assert.equal(await schedule.locator('strong').innerText(),'10 January 2027');
    assert.equal(await schedule.locator('p').innerText(),'We will post the exact time here on 5 January 2027.');
    assert.equal(await page.locator('dialog[open]').count(),0);
    const show=page.getByRole('button',{name:'Show my marks'});
    await show.click();
    await page.getByText('Your marks: 30 / 34').waitFor();
    assert.equal(marks,1);
    await screenshot(page,'qualified');
    await page.getByRole('button',{name:'Hide my marks'}).click();
    assert.equal(await page.locator('#myQuizMarks').textContent(),'');
    await page.click('#submissionLogout');
    selected=0;
    await page.setViewportSize({width:390,height:844});
    await login();
    await checkHeading('You have not qualified for Round 2 this time.','rgb(146, 35, 53)');
    const text=await page.locator('#submissionAccount').innerText();
    assert.match(text,/Thank you for taking part in the quiz!/);
    assert.match(text,/Thank you for the time and care/);
    assert.match(text,/try again next time/);
    assert.doesNotMatch(text,/January 2027|Private joining|30 \/ 34|cutoff/i);
    await show.click();
    await page.getByText('Your marks: 0 / 34').waitFor();
    await screenshot(page,'encouragement');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByRole('button',{name:'Hide my marks'}).click();
    released=false;
    await show.click();
    await page.getByText('Marks are not available for your group yet.').waitFor();
    await page.click('#submissionLogout');
    absent=true;
    const beforeAbsence=marks;
    await login();
    await checkHeading('We missed you in Round 1!','rgb(163, 67, 6)');
    const missed=await page.locator('#submissionAccount').innerText();
    assert.match(missed,/Keep reading the Bhagavad Gita.*try again next time/);
    assert.doesNotMatch(missed,/taking part|qualified|selected|marks|January 2027|cutoff/i);
    assert.equal(await page.locator('.quiz-result button, #myQuizMarks').count(),0);
    assert.equal(marks,beforeAbsence);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await screenshot(page,'absent');
    await page.click('#submissionLogout');
    absent=false;
    selected=null;
    await login();
    assert.match(await page.locator('#submissionPageStatus').innerText(),/3 January 2027/);
    assert.equal(await page.locator('.quiz-result').count(),0);
    await page.close();
}
async function dashboard(browser){
    const people=Array.from({length:44},(_,i)=>({participant:'registration:'+(i+1),source:'registration',name:'Student '+(i+1),state:'Odisha',institution:'Lotus School',category:'junior',
        qualifications:{'main-quiz-r1':i===0?0:1,...(i?{'quiz-r2':null}:{}),'shloka-r1':i===43?1:0}}));
    const page=await setup(browser,url=>{
        if(url.pathname.endsWith('/session'))return {admin:{name:'Organizer'},rounds:[round]};
        if(url.pathname.endsWith('/qualifications')){
            const matches=url.searchParams.get('source')==='registration';
            const more=matches && !url.searchParams.get('after');
            return {people:matches?(more?people.slice(0,40):people.slice(40)):[],next:more?'40':null,publications:['v1']};
        }
        if(url.pathname.endsWith('/qualification-history'))return {items:[{round:round.id,qualified:1,score:31,maximum:34,published_at:1798473990250,reasons:['marks','manual']}]};
    });
    await page.addInitScript(()=>sessionStorage.setItem('gitanushilanam_local_competition_admin','fixture'));
    await page.goto(origin+'/admin-competitions.html#qualifications');
    await page.getByText('44 matching students').waitFor();
    assert.equal(await page.locator('.qualification-grid th select').count(),8);
    await page.getByLabel('Quiz R1 result').selectOption('1');
    await page.getByLabel('Quiz R2 result').selectOption('pending');
    await page.getByText('43 matching students').waitFor();
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export filtered Excel'}).click();
    const file=await download;
    const rows=await page.evaluate(async bytes=>competitionWorkbook.read(new File([Uint8Array.from(bytes)],'export.xlsx')),Array.from(fs.readFileSync(await file.path())));
    assert.equal(rows.length,43);
    assert.equal(rows[42]['quiz r1'],'1');
    assert.equal(rows[42]['quiz r2'],'');
    assert.equal(rows[42]['quiz final'],'N/A');
    await page.getByLabel('Qualified in multiple competitions').check();
    await page.getByText('1 matching student',{exact:true}).waitFor();
    assert(await page.locator('.qualification-grid th select').evaluateAll(nodes=>nodes.every(node=>node.offsetWidth>=130)));
    await screenshot(page,'dashboard');
    await page.getByRole('button',{name:'Student 44'}).click();
    await page.getByText('Marks, Manual approval').waitFor();
    assert.match(await page.locator('#cmDetail').innerText(),/31 \/ 34/);
    await page.click('#cmDetailClose');
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
    try {
        await results(browser);
        if(!process.argv.includes('--results-only'))await dashboard(browser);
        assert.deepEqual(errors,[]);
        console.log('Passed quiz result messages, score controls and login shortcuts.');
    } finally {await browser.close();}
})().catch(e=>{console.error(e,errors);process.exitCode=1;});

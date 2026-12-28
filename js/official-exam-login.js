(() => {
    const $=id=>document.getElementById(id), local=['localhost','127.0.0.1'].includes(location.hostname);
    const root=local?'http://127.0.0.1:8787':'https://gitanushilanam-portal.panda2amrut.workers.dev';
    let token='', verification='', exam=null, busy=false, lastActivity=Date.now(), leaving=false;
    const codes=[['+91','India'],['+1','USA / Canada'],['+44','United Kingdom'],['+971','United Arab Emirates'],['+61','Australia'],['+65','Singapore'],['+64','New Zealand'],['+974','Qatar'],['+966','Saudi Arabia'],['+968','Oman'],['+973','Bahrain'],['+965','Kuwait'],['+977','Nepal'],['+880','Bangladesh'],['+94','Sri Lanka'],['+60','Malaysia'],['+62','Indonesia'],['+66','Thailand'],['+81','Japan'],['+82','South Korea'],['+49','Germany'],['+33','France'],['+39','Italy'],['+34','Spain'],['+31','Netherlands'],['+41','Switzerland'],['+46','Sweden'],['+47','Norway'],['+45','Denmark'],['+358','Finland'],['+353','Ireland'],['+27','South Africa'],['+230','Mauritius'],['+254','Kenya'],['+234','Nigeria'],['+20','Egypt'],['+55','Brazil'],['+52','Mexico'],['+54','Argentina']];
    function countries(rows=[]) {
        const previous=$('submissionPhoneCountryCode').value||'+91';
        const choices=new Map(codes.map(([code,name])=>[code+'|'+name,{code,name}]));
        for(const c of rows) {
            const raw=c.phonecode??c.phoneCode??c.dialCode??c.dial_code;
            if(raw===undefined || typeof c.name!=='string') continue;
            const value=String(raw).split(',')[0].trim().replace(/[\s-]/g,''), code=value.startsWith('+')?value:'+'+value;
            if(/^\+\d{1,6}$/.test(code)) choices.set(code+'|'+c.name,{code,name:c.name});
        }
        $('submissionPhoneCountryCode').replaceChildren();
        [...choices.values()].sort((a,b)=>(a.code==='+91'?0:1)-(b.code==='+91'?0:1)||a.name.localeCompare(b.name)).forEach(({code,name})=>{
            const option=document.createElement('option');option.value=code;option.textContent=code+' '+name;$('submissionPhoneCountryCode').append(option);
        });
        $('submissionPhoneCountryCode').value=previous;
    }
    {
        countries();
        import('https://cdn.jsdelivr.net/npm/@countrystatecity/countries-browser@1.0.4/+esm').then(m=>m.getCountries()).then(countries).catch(()=>{});
    }
    const status=(id,message)=>{ $(id).textContent=message; };
    const clearCredentials=()=>{
        for(const id of ['submissionEmail','submissionPhone']) {
            const field=$(id);field.value='';field.replaceWith(field.cloneNode(false));
        }
    };
    function resetVerification() {
        verification='';
        if(local) return;
        try { window.turnstile?.reset(); } catch {}
    }
    window.onSubmissionLoginVerified=value=>{verification=value;status('submissionVerification','');};
    window.onSubmissionLoginExpired=()=>{verification='';status('submissionVerification','Complete security verification again.');};
    window.onSubmissionLoginError=()=>status('submissionVerification','Security verification could not load. Refresh and try again.');
    if(local) {
        $('examVerification').hidden=true;
        status('submissionVerification','Local exam preview. Only the synthetic test accounts are available.');
    } else {
        const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js';script.async=true;document.head.append(script);
    }
    async function post(path,body={},authenticated=true) {
        const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),30000);
        try {
            const response=await fetch(root+path,{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json',...(authenticated?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
            let data;
            try {data=await response.json();} catch {throw new Error('Unexpected server response. Retry in this tab.');}
            if(!response.ok || !data.success) {const error=new Error(data.message||'Unable to complete the request.');error.status=response.status;error.data=data;throw error;}
            return data;
        } catch(error) {
            if(error.name==='AbortError') throw new Error('The request timed out. Retry in this tab.');
            throw error;
        } finally {clearTimeout(timeout);}
    }
    function showTreasureHuntNotice() {
        let notice = $('treasureHuntNotice');
        if (!notice) {
            notice = document.createElement('dialog');
            notice.id = 'treasureHuntNotice';
            notice.className = 'practice official-coming-soon';
            notice.setAttribute('aria-labelledby', 'treasureHuntNoticeTitle');
            notice.setAttribute('aria-describedby', 'treasureHuntNoticeText');
            notice.innerHTML = `<div class="practice-sheet">
                <p class="practice-label">Treasure Hunt examination</p>
                <h2 id="treasureHuntNoticeTitle"><time datetime="2027-01-03">3 January 2027</time></h2>
                <p id="treasureHuntNoticeText">We will announce the start time separately.</p>
                <div class="practice-actions"><button class="button" type="button" autofocus>Got it</button></div>
                </div>`;
            notice.querySelector('button').onclick = () => notice.close();
            document.body.append(notice);
        }
        notice.showModal();
    }
    async function load() {
        $('retrySubmissionLoad').hidden=true;
        try {
            const data=await post('/api/exams/profile');
            if(leaving || !token) return;
            const participant=data.participant;
            $('submissionLogin').hidden=true;$('submissionAccount').hidden=false;
            $('participantName').textContent='Welcome, '+participant.name+'!';
            const categories={junior:'Junior · Grades 6–8',senior:'Senior · Grades 9–12',youth_adult:'Youth / Adult',sub_junior:'Sub Junior · Grades 3–5'};
            $('participantContact').textContent=categories[participant.category]||'Category awaiting confirmation';
            $('competitionCards').replaceChildren();
            exam?.reset(true);
            exam=null;
            for(const info of data.exams) {
                const card=document.createElement('article');card.className='panel submission-card';
                const title=document.createElement('h3');title.textContent=info.title;card.append(title);
                if(info.competition==='treasure_hunt') {
                    const button=document.createElement('button');button.type='button';button.className='button secondary';
                    button.textContent='Open exam →';button.onclick=showTreasureHuntNotice;card.append(button);
                } else if(info.id===document.body.dataset.officialExam) {
                    exam=window.createOfficialExam(post,()=>{lastActivity=Date.now();},()=>participant.name,
                        {...info,category:categories[participant.category]||participant.category},participant.reference);
                    exam.attach(card);
                } else {
                    const link=document.createElement('a');link.className='button secondary';link.href='main-quiz.html';
                    link.textContent='Go to examination';card.append(link);
                }
                $('competitionCards').append(card);
            }
            for(const announcement of data.announcements||[]) {
                const card=document.createElement('article');card.className='panel submission-card';
                const title=document.createElement('h3');title.textContent=announcement.title+' · Announcement';
                const message=document.createElement('p');message.textContent=announcement.qualified?'You have qualified.':'You are not on the published qualifying list.';
                card.append(title,message);
                if(announcement.qualified && announcement.instructions){const note=document.createElement('p');note.textContent=announcement.instructions;note.style.whiteSpace='pre-wrap';card.append(note);}
                $('competitionCards').append(card);
            }
            const registeredHere=data.exams.some(info=>info.id===document.body.dataset.officialExam);
            status('submissionPageStatus',registeredHere?'':'Your registration does not include this examination. Your other registered examinations are shown below.');
            if(exam) await exam.open();
        } catch(error) {status('submissionPageStatus',error.message);$('retrySubmissionLoad').hidden=false;}
    }
    $('submissionLoginForm').addEventListener('submit',async event=>{
        event.preventDefault();if(busy) return;
        if(!local && !verification) {status('submissionLoginStatus','Please complete security verification.');return;}
        const phone=$('submissionPhone').value.trim();
        const data={email:$('submissionEmail').value.trim(),phone:phone.startsWith('+')?phone:$('submissionPhoneCountryCode').value+' '+phone,turnstile_token:verification};
        busy=true;event.submitter.disabled=true;clearCredentials();status('submissionLoginStatus','Signing in…');
        try {const result=await post('/api/participant-submissions/login',data,false);if(leaving)return;token=result.session_token;lastActivity=Date.now();status('submissionLoginStatus','');await load();}
        catch(error){status('submissionLoginStatus',error.message);}
        finally{busy=false;event.submitter.disabled=false;resetVerification();}
    });
    function logout(message='',keepDraft=false) {
        const previous=token;
        exam?.reset(keepDraft);exam=null;token='';clearCredentials();
        $('submissionAccount').hidden=true;$('submissionLogin').hidden=false;$('competitionCards').replaceChildren();
        $('participantName').textContent=$('participantContact').textContent='';
        $('submissionPhoneCountryCode').value='+91';status('submissionLoginStatus',message);status('submissionPageStatus','');
        if(previous) fetch(root+'/api/participant-submissions/logout',{method:'POST',keepalive:true,headers:{Authorization:'Bearer '+previous}}).catch(()=>{});
        if(!leaving) resetVerification();
    }
    $('submissionLogout').onclick=()=>{if(!exam?.running()) logout();};
    $('retrySubmissionLoad').onclick=load;
    function idle() {
        if(busy || exam?.running() || Date.now()-lastActivity<300000) return;
        if(token) logout('Signed out due to inactivity. Log in again to continue.');else clearCredentials();
        lastActivity=Date.now();
    }
    for(const type of ['pointerdown','keydown','wheel','input']) window.addEventListener(type,()=>{idle();lastActivity=Date.now();},{passive:true});
    window.addEventListener('pagehide',()=>{leaving=true;logout('',true);});
    window.addEventListener('pageshow',event=>{clearCredentials();if(event.persisted) location.reload();});
    document.addEventListener('visibilitychange',idle);
    setInterval(idle,1000);
})();

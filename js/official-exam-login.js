(() => {
    const $=id=>document.getElementById(id), local=['localhost','127.0.0.1'].includes(location.hostname);
    const root=local?'http://127.0.0.1:8787':'https://gitanushilanam-portal.panda2amrut.workers.dev';
    let token='', verification='', exam=null, busy=false, lastActivity=Date.now(), leaving=false;
    const standardIdleMs=5*60*1000, preExamIdleMs=30*60*1000;
    let idleLimit=standardIdleMs;
    const quizId='main-quiz-r1';
    const resultsOnly=document.body.dataset.officialExam===quizId && new URLSearchParams(location.search).get('view')==='result';
    if(resultsOnly) {
        document.title='Competition results | Gitanushilanam 2026';
        document.querySelector('.guide-breadcrumb span:last-child').textContent='Competition results';
        for(const node of document.querySelectorAll('.guide-switcher,.guide-hero,[aria-labelledby="examGuide"]')) node.hidden=true;
        for(const node of document.querySelectorAll('.quiz-heading,.quiz-help')) node.hidden=false;
        $('retrySubmissionLoad').textContent='Retry loading result';
        $('submissionLogin').querySelector('h2').textContent='Quiz Result Login';
    }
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
    const add=(parent,tag,text,cls)=>{
        const node=document.createElement(tag);
        node.textContent=text;
        if(cls)node.className=cls;
        parent.append(node);
        return node;
    };
    function addMarks(card,round) {
        const reveal=add(card,'button','Show my marks','button secondary');
        const score=add(card,'p','','quiz-score');
        score.id=round===quizId?'myQuizMarks':'marks-'+round;
        score.hidden=true;
        score.setAttribute('role','status');
        reveal.type='button';
        reveal.setAttribute('aria-controls',score.id);
        reveal.setAttribute('aria-expanded','false');
        reveal.onclick=async()=>{
            if(!score.hidden) {
                score.hidden=true;
                score.textContent='';
                reveal.textContent='Show my marks';
                reveal.setAttribute('aria-expanded','false');
                return;
            }
            reveal.disabled=true;
            reveal.textContent='Loading marks…';
            try {
                const {result}=await post('/api/exams/'+round+'/marks');
                score.textContent='Your marks: '+result.score+' / '+result.maximum;
            } catch(error) {
                score.textContent=error.message;
            } finally {
                score.hidden=false;
                reveal.disabled=false;
                reveal.textContent='Hide my marks';
                reveal.setAttribute('aria-expanded','true');
            }
        };
    }

    const resultGroups=[
        ['bhagavad_gita_quiz','Bhagavad Gita Quiz',['main-quiz-r1','quiz-r2','quiz-final']],
        ['shloka_recitation','Shloka Recitation',['shloka-r1','shloka-r2','shloka-final']],
        ['animated_bg_video','Gita Reel',['reel-final']],
        ['treasure_hunt','Treasure Hunt',['treasure-hunt']]
    ];
    function addRoundResults(data,quiz){
        const list=$('competitionCards');
        const results=new Map((data.announcements||[]).map(r=>[r.round,r]));
        const groups=resultGroups.filter(([key,,ids])=>ids.some(id=>results.has(id)) ||
            (resultsOnly && ['shloka_recitation','animated_bg_video'].includes(key) && data.competitions?.includes(key)));
        for(const [,name,ids] of groups){
            const published=ids.map(id=>results.get(id)).filter(Boolean);
            if(published.length===1 && published[0]===quiz && groups.length===1){
                list.append(quizResult(quiz));
                continue;
            }
            const section=add(list,'details','','panel round-results');
            add(section,'summary',name);
            if(!published.length)add(section,'p','Your results have not been published yet.');
            for(const item of published){
                const round=add(section,'details','','round-detail');
                add(round,'summary',item.title.split(' · ').at(-1));
                if(item===quiz){
                    round.append(quizResult(item));
                    continue;
                }
                const final=item.round.endsWith('-final');
                const label=final?(item.qualified?'Selected':'Not selected this time'):(item.qualified?'Qualified':'Not qualified this time');
                add(round,'p',label,item.qualified?'round-pass':'round-miss');
                addMarks(round,item.round);
                if(item.qualified && item.instructions)add(round,'p',item.instructions,'quiz-instructions');
            }
        }
        return groups.length;
    }

    function quizResult(announcement) {
        const card=document.createElement('article');
        const selected=announcement.qualified===1;
        const absent=!selected && announcement.absent===true;
        card.className='panel quiz-result '+(selected?'qualified':absent?'absent':'encouragement');
        add(card,'p','Bhagavad Gita Quiz · Round 1','quiz-label');
        const heading=selected?'Congratulations! You’ve qualified for Round 2. 🎉':
            absent?'We missed you in Round 1!':'You have not qualified for Round 2 this time.';
        const title=add(card,'h2',heading);
        title.id='quizResultHeading';
        card.setAttribute('aria-labelledby',title.id);
        if(!selected && !absent) add(card,'p','Thank you for taking part in the quiz!');
        if(!absent)addMarks(card,quizId);
        add(card,'p','Dear Participant, Hare Krishna! 🙏✨','quiz-greeting');
        if(selected) {
            add(card,'p','We truly appreciate your sincere interest in studying the Bhagavad Gita. It is a wonderful journey that shapes you into a special person. 📖🌟');
            const next=announcement.next_round;
            if(next) {
                const schedule=add(card,'section','','quiz-schedule');
                add(schedule,'h3','📅 Round 2');
                add(schedule,'strong',next.window);
                add(schedule,'p',next.update);
                add(schedule,'h3','💻 How to participate');
                const list=add(schedule,'ul','');
                add(list,'li',next.format);
                add(list,'li',next.device);
            }
            if(announcement.instructions) add(card,'p',announcement.instructions,'quiz-instructions');
            add(card,'p','Kindly start preparing for the second round! 📚💪');
            add(card,'p','All the best for the next round! 🌟🙌');
        } else {
            if(!absent) add(card,'p','Thank you for the time and care you put into the Gitanushilanam Quiz. You haven’t been selected for Round 2 this time, but every verse you’ve studied is something you can carry with you.');
            add(card,'p','Keep reading the Bhagavad Gita. 📖 Try choosing a verse you love and thinking about how you can put it into practice this week. We hope you’ll join us and try again next time!');
        }
        const signature=add(card,'p','Warm regards,','quiz-signature');
        add(signature,'strong','Gitanushilanam Quiz Team 🪷');
        add(card,'a',selected?'Review study materials →':'Continue reading the Bhagavad Gita →').href='quiz.html#syllabus';
        return card;
    }

    async function load() {
        $('retrySubmissionLoad').hidden=true;
        try {
            const session=token;
            const data=await post('/api/exams/profile');
            if(leaving || !token || token!==session) return;
            const participant=data.participant;
            if (participant.category==='sub_junior') {
                data.exams=data.exams.filter(item=>item.competition!=='treasure_hunt');
                data.announcements=data.announcements?.filter(item=>item.competition!=='treasure_hunt');
            }
            $('submissionLogin').hidden=true;$('submissionAccount').hidden=false;
            $('participantName').textContent='Welcome, '+participant.name+'!';
            const categories={junior:'Junior · Grades 6–8',senior:'Senior · Grades 9–12',youth_adult:'Youth / Adult',sub_junior:'Sub Junior · Grades 3–5'};
            $('participantContact').textContent=categories[participant.category]||'Category awaiting confirmation';
            $('competitionCards').replaceChildren();
            exam?.reset(true);
            exam=null;
            idleLimit=standardIdleMs;
            const result=data.announcements?.find(item=>item.round===quizId);
            const registeredHere=data.exams.some(info=>info.id===document.body.dataset.officialExam);
            const resultCount=addRoundResults(data,result);
            if(resultsOnly) {
                const pending=participant.category==='sub_junior'?'The Sub Junior Quiz is on 3 January 2027. We will announce the start time separately.':'Round 1 results are not yet available for your group.';
                status('submissionPageStatus',registeredHere && !result?pending:resultCount?'':'There are no published results for your registration yet.');
            }
            for(const info of resultsOnly ? [] : data.exams) {
                if(info.id===quizId && result) continue;
                const card=document.createElement('article');card.className='panel submission-card';
                const title=document.createElement('h3');title.textContent=info.title;card.append(title);
                if(info.competition==='treasure_hunt') {
                    const button=document.createElement('button');button.type='button';button.className='button secondary';
                    button.textContent='Open exam →';button.onclick=showTreasureHuntNotice;card.append(button);
                } else if(info.id===document.body.dataset.officialExam) {
                    // The participant may sign in early and wait for the start window.
                    idleLimit=preExamIdleMs;
                    exam=window.createOfficialExam(post,()=>{
                        idleLimit=standardIdleMs;
                        lastActivity=Date.now();
                    },()=>participant.name,
                        {...info,group:participant.category,category:categories[participant.category]||participant.category},participant.reference);
                    exam.attach(card);
                } else {
                    const link=document.createElement('a');link.className='button secondary';link.href='main-quiz.html';
                    link.textContent='Go to examination';card.append(link);
                }
                $('competitionCards').append(card);
            }
            if(resultsOnly || result) {
                $('submissionAccount').scrollIntoView({block:'start'});
                if(resultsOnly) return;
            }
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
        idleLimit=standardIdleMs;
        exam?.reset(keepDraft);exam=null;token='';clearCredentials();
        $('submissionAccount').hidden=true;$('submissionLogin').hidden=false;$('competitionCards').replaceChildren();
        $('participantName').textContent=$('participantContact').textContent='';
        $('submissionPhoneCountryCode').value='+91';status('submissionLoginStatus',message);status('submissionPageStatus','');$('retrySubmissionLoad').hidden=true;
        if(previous) fetch(root+'/api/participant-submissions/logout',{method:'POST',keepalive:true,headers:{Authorization:'Bearer '+previous}}).catch(()=>{});
        if(!leaving) resetVerification();
    }
    $('submissionLogout').onclick=()=>{if(!exam?.running()) logout();};
    $('retrySubmissionLoad').onclick=load;
    function idle() {
        if(busy || exam?.running() || Date.now()-lastActivity<idleLimit) return;
        if(token) logout('Signed out due to inactivity. Log in again to continue.');else clearCredentials();
        lastActivity=Date.now();
    }
    for(const type of ['pointerdown','mousemove','keydown','wheel','input']) window.addEventListener(type,()=>{idle();lastActivity=Date.now();},{passive:true});
    window.addEventListener('pagehide',()=>{leaving=true;logout('',true);});
    window.addEventListener('pageshow',event=>{clearCredentials();if(event.persisted) location.reload();});
    document.addEventListener('visibilitychange',idle);
    setInterval(idle,1000);
})();

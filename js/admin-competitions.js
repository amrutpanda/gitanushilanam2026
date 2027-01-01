(() => {
    'use strict';
    const $=id=>document.getElementById(id), local=['localhost','127.0.0.1'].includes(location.hostname);
    const root=local?'http://127.0.0.1:8787':'https://gitanushilanam-portal.panda2amrut.workers.dev';
    const sessionKey=local?'gitanushilanam_local_competition_admin':'gitanushilanam_admin_session';
    const labels={sub_junior:'Sub Junior',junior:'Junior',senior:'Senior',youth_adult:'Youth / Adult'};
    let token=sessionStorage.getItem(sessionKey)||'', rounds=[], view=location.hash==='#qualifications'?'qualifications':'summary', sequence=0, pending=null, activePreview=null;
    const cache=new Map(), viewRoot=$('cmView');
    const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text??'');if(cls)n.className=cls;return n;};
    const date=v=>v?new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'—';
    const status=(message,error=false)=>{$('cmStatus').textContent=message;$('cmStatus').classList.toggle('error',error);};
    const round=()=>rounds.find(r=>r.id===$('cmRound').value);
    const isVideo=()=>['shloka_recitation','animated_bg_video'].includes(round()?.competition);
    const run=fn=>async event=>{try{await fn(event);}catch(e){status(e.message,true);}};
    function button(text,fn,cls=''){const n=el('button',text,cls);n.type='button';n.onclick=run(fn);return n;}
    function field(parent,label,type='text',value=''){const wrap=el('label',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;n.value=value;wrap.append(n);parent.append(wrap);return n;}
    function select(parent,label,options,value=''){const wrap=el('label',label),n=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;n.append(o);}n.value=options.some(o=>o[0]===value)?value:options[0][0];wrap.append(n);parent.append(wrap);return n;}
    function check(parent,label,checked=false){const wrap=el('label',undefined,'cm-check'),n=el('input');n.type='checkbox';n.checked=checked;wrap.append(n,document.createTextNode(label));parent.append(wrap);return n;}
    function form(parent,title,submit){const f=el('form',undefined,'cm-form');f.append(el('h3',title));f.onsubmit=run(async e=>{e.preventDefault();await submit();});parent.append(f);return f;}
    function submit(f,label='Preview change'){const b=el('button',label);b.type='submit';f.append(b);}
    function table(parent,head,rows){const wrap=el('div',undefined,'cm-table-wrap'),t=el('table'),tr=el('tr');head.forEach(h=>tr.append(el('th',h)));const th=el('thead');th.append(tr);t.append(th);const body=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach(value=>{const td=el('td');td.append(value instanceof Node?value:document.createTextNode(String(value??'—')));tr.append(td);});body.append(tr);});t.append(body);wrap.append(t);parent.append(wrap);if(!rows.length)parent.append(el('p','No records match this selection.'));return t;}
    const qualifications=window.createCompetitionQualifications({
        api,el,button,field,select,check,table,date,labels,heading,
        showDetails(person,items){
            const body=$('cmDetailBody');
            body.replaceChildren(el('p',[person.participant,labels[person.category],person.institution].filter(Boolean).join(' · ')));
            $('cmDetailTitle').textContent=person.name;
            if(items.length)qualifications.history(body,items);
            else body.append(el('p','No rounds available for this participant.'));
            $('cmDetail').showModal();
        }
    });
    function videoLink(video){if(!video?.link)return el('span',video?.revision?'Removed':'Not submitted');try{const url=new URL(video.link);if(!['http:','https:'].includes(url.protocol))return el('span','Invalid link');const a=el('a','View video ↗');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return el('span','Invalid link');}}
    function heading(parent,title,note){parent.append(el('h2',title));if(note)parent.append(el('p',note));}
    async function api(path,body,params={}){
        const requestToken=token, url=new URL(root+'/admin/api/competitions'+path);
        if(!body)url.search=new URLSearchParams({round:$('cmRound').value,group:$('cmGroup').value,...params});
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
        try{const response=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+requestToken,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal});
            const data=await response.json();
            // A reply from a previous session must never reopen the workspace.
            if(requestToken!==token)throw Error('Admin session changed.');
            if(response.status===401||response.status===403){clearPrivate();throw Error(data.message||'Super Admin access required.');}
            if(!response.ok||!data.success)throw Error(data.message||'Request failed.');return data;
        }catch(e){if(e.name==='AbortError')throw Error('Request timed out. Retry to check the same change.');throw e;}finally{clearTimeout(timer);}
    }
    async function snapshot(path,params={}){const key=JSON.stringify([$('cmRound').value,$('cmGroup').value,path,params]);if(!cache.has(key))cache.set(key,await api(path,null,params));return cache.get(key);}
    function clearPrivate(){
        sequence++;cache.clear();token='';sessionStorage.removeItem(sessionKey);
        $('cmWorkspace').hidden=true;viewRoot.replaceChildren();pending=null;
        $('cmIdentity').textContent=local?'Local preview':'Signed out';
        $('cmDetail').close();$('cmConfirm').close();$('cmDetailBody').replaceChildren();$('cmImpact').replaceChildren();
        $('cmDetailTitle').textContent='Participant';$('cmConfirmScope').textContent='';$('cmReason').value='';
        activePreview?.reset();activePreview=null;
        if(local){$('cmLocalToken').value='';$('cmLocalLogin').hidden=false;}
    }
    async function preview(action,data={},participant){const input={action,round:$('cmRound').value,data,...(participant?{participant}:{})};const result=await api('/preview',input);pending={...input,revision:result.revision,preview_hash:result.preview_hash,request_id:crypto.randomUUID()};$('cmConfirmScope').textContent=round().title+' · '+(participant||labels[$('cmGroup').value]||'All groups');$('cmImpact').replaceChildren(el('h3','Before'),el('pre',JSON.stringify(result.before,null,2)),el('h3','After'),el('pre',JSON.stringify(result.after,null,2)));$('cmReason').value='';$('cmAgree').checked=false;$('cmConfirmStatus').textContent='';$('cmApply').disabled=false;$('cmConfirm').showModal();}
    $('cmApply').onclick=async()=>{if(!pending)return;if(!$('cmAgree').checked||!$('cmReason').value.trim()){$('cmConfirmStatus').textContent='Enter a reason and confirm the preview.';return;}
        const b=$('cmApply');b.disabled=true;try{pending.reason??=$('cmReason').value.trim();pending.confirm=true;await api('/apply',pending);pending=null;$('cmConfirm').close();$('cmDetail').close();cache.clear();await render();status('Change saved.');}catch(e){$('cmConfirmStatus').textContent=e.message+' You may retry this same change, or cancel and preview again.';}finally{b.disabled=false;}};
    $('cmCancel').onclick=()=>{$('cmConfirm').close();pending=null;};
    $('cmDetailClose').onclick=()=>{$('cmDetail').close();activePreview?.reset();activePreview=null;};
    async function overview(parent){const d=await snapshot('/summary');heading(parent,round().title,'Refresh to update this snapshot. Counts exclude test accounts.');const cards=el('div',undefined,'cm-cards');
        const counters=[['Competition registrations',d.registered],['Individual registrations',d.registered_individual],['School registrations',d.registered_school]];
        if(round().mode==='online')counters.push(['Started',d.started||0],['Submitted',d.submitted||0],['Active timers',d.active||0],['Incomplete / expired',d.incomplete||0]);
        if(isVideo())counters.push(['Video links submitted',d.video?.submitted||0],['Missing links',Math.max(0,d.registered-(d.video?.submitted||0))]);
        counters.push(['Graded entries',d.evaluation?.graded||0]);counters.forEach(([label,value])=>{const c=el('article',undefined,'cm-card');c.append(el('strong',value),el('span',label));cards.append(c);});parent.append(cards);
        if(d.exam)parent.append(el('p','Exam window: '+date(d.exam.opens_at)+' → '+date(d.exam.closes_at)+'. '+(d.exam.enabled?'Enabled.':'Paused.')));
        parent.append(el('p','Offline attendance is not yet certified complete. Active timers do not indicate whether a browser is connected. Later-round counts above describe registrations for the competition.'));
        const report=el('div');parent.append(button('Load daily participation',async()=>{const x=await snapshot('/daily');report.replaceChildren();table(report,['Date (IST)','First starts','Latest submissions'],x.items.map(r=>[r.day,r.starts,r.submissions]));}),report);
    }
    async function participants(parent){heading(parent,isVideo()?'Submissions & video review':'Participants & submission allowances',isVideo()?'View submitted Shloka or Gita Reel videos and record evaluations. Replaced videos need a fresh review.':'Find a participant to review their exam and change the remaining submission allowance.');
        const filters=el('form',undefined,'cm-filters');parent.append(filters);
        const source=select(filters,'Registration source',isVideo()?[['registration','Individual registrations']]:[['registration','Individual registrations'],['school','School Excel registrations'],['offline','Offline records']]);
        const search=field(filters,'Name, school or registration reference'),submission=isVideo()?select(filters,'Submission status',[['','All'],['submitted','Submitted'],['missing','Missing'],['removed','Removed']]):null;
        const tests=check(filters,'Include test accounts'),body=el('div');submit(filters,'Find participants');parent.append(body);let offset=0,generation=0;
        const load=async()=>{const id=++generation;const d=await snapshot('/participants',{qualifications:'1',source:source.value,search:search.value,tests:tests.checked?'1':'0',submission:submission?.value||'',offset:String(offset)});if(id!==generation||!parent.isConnected)return;body.replaceChildren();
            table(body,isVideo()?['Participant','Group','School','Video','Updated','Evaluation','Round result','Actions']:['Participant','Group','School','Exam status','Remaining','Latest score','Round result','Actions'],d.people.map(p=>{
                const stale=p.evaluation && (!p.video?.link || p.evaluation.submission_revision!==p.video.revision);
                const info=[p.name+(p.is_test?' (test)':''),labels[p.category],p.institution];
                return [...info,...(isVideo()?[videoLink(p.video),date(p.video?.updated_at),stale?'Video changed — review required':p.evaluation?.score==null?'Pending':p.evaluation.score+' / '+p.evaluation.maximum]:[p.attempt?.status||'Not started',p.allowance.remaining_submissions,p.result?p.result.score+' / '+p.result.maximum:'—']),qualifications.badge(round().id,p.qualifications?.[round().id]),button('View / manage',()=>detail(p))];
            }));const nav=el('div',undefined,'cm-actions'),prev=button('Previous',()=>{offset=Math.max(0,offset-40);return load();}),next=button('Next',()=>{offset+=40;return load();});prev.disabled=offset===0;next.disabled=!d.more;nav.append(prev,el('span','Records '+(offset+1)+'–'+(offset+d.people.length)),next);body.append(nav);
        };filters.onsubmit=run(e=>{e.preventDefault();offset=0;return load();});await load();
    }
    async function detail(p){const d=await api('/participant',null,{participant:p.participant}),body=$('cmDetailBody');body.replaceChildren();$('cmDetailTitle').textContent=d.person.name;
        body.append(el('p',p.participant+' · '+labels[p.category]+' · '+p.institution),el('p',p.email+' · '+p.phone));
        qualifications.history(body,d.qualifications);
        if(isVideo()){const panel=el('section');heading(panel,'Current submission',d.video?'Revision '+d.video.revision+' · '+date(d.video.updated_at):'No video submitted yet.');panel.append(videoLink(d.video));body.append(panel);const history=el('div');let offset=0;const more=button('Load submission history',async()=>{const x=await api('/video-history',null,{participant:p.participant,offset:String(offset)});table(history,['Revision','Action','Video','Changed'],x.items.slice(0,30).map(v=>[v.revision,v.action,videoLink(v),date(v.changed_at)]));offset+=30;more.hidden=x.items.length<=30;more.textContent='Load older revisions';});body.append(more,history);}
        if(round().mode==='online'){
            const f=form(body,'Submission allowance',()=>preview('allowance',{remaining_submissions:Number(allowance.value),reopen_incomplete:reopen.checked},p.participant));const allowance=field(f,'Remaining submissions','number',p.allowance.remaining_submissions);allowance.min=0;allowance.max=1000;allowance.step=1;allowance.required=true;const reopen=check(f,'Reopen an expired / incomplete exam');submit(f);
            if(d.attempt?.status==='active'){const t=form(body,'Extend this timer',()=>preview('timer',{extra_minutes:Number(minutes.value)},p.participant));const minutes=field(t,'Additional minutes','number',5);minutes.min=1;minutes.max=120;submit(t);body.append(button('Preview device transfer',()=>preview('transfer',{},p.participant)));}
        }
        if(!p.is_test){const existing=d.evaluations.find(e=>e.round===$('cmRound').value),f=form(body,isVideo()?'Evaluate this video':'Record offline / round score',()=>preview('score',{attended:attended.checked,score:score.value===''?null:Number(score.value),maximum:isVideo()?100:maximum.value===''?null:Number(maximum.value),notes:notes.value},p.participant));
            const attended=check(f,'Attended / video reviewed',existing?!!existing.attended:true);
            const score=field(f,isVideo()?'Marks out of 100':'Score (leave blank if pending)','number',existing?.score??'');
            score.min=0;score.step='any';
            const maximum=isVideo()?null:field(f,'Maximum marks','number',existing?.maximum??'');
            if(isVideo()){
                score.max=100;
                f.append(el('p',existing?.score!=null?'Saving replaces the current score. Publish the revised list to update the student’s result.':'Leave blank while awaiting evaluation. A score of 0 counts as graded.','cm-note'));
            } else {maximum.min=0.01;maximum.step='any';}
            const notes=field(f,'Evaluation notes (private)','textarea',existing?.notes||'');
            submit(f);
            const a=form(body,'Individual qualification',()=>preview('decision',{kind:kind.value,approved:approved.checked},p.participant));const kind=select(a,'Approval type',[['manual','Manual approval'],['offline','Offline approval']]),approved=check(a,'Approved for the next stage');submit(a);
            if(round().mode==='online'){const r=form(body,'Resolve online / offline overlap',()=>preview('resolve',{source:preferred.value},p.participant));const preferred=select(r,'Score to count',[['online','Online result'],['offline','Offline score']]);submit(r);}
        }
        heading(body,'Previous exam submissions');table(body,['Attempt','Exam','Status','Score','Submitted'],d.history.map(h=>[h.attempt_no,h.exam,h.status,h.score,date(h.submitted_at)]));
        heading(body,'Evaluation history');table(body,['Round','Score','Maximum','Video revision','Updated'],d.evaluations.map(e=>[e.round,e.score,e.maximum,e.submission_revision,date(e.updated_at)]));
        heading(body,'Changes');table(body,['Action','Reason','Time'],d.audit.map(a=>[a.action,a.reason,date(a.created_at)]));$('cmDetail').showModal();
    }
    const exportRows=(name,headers,entries)=>window.competitionWorkbook.download(name,headers,entries.map(p=>headers.map(k=>Array.isArray(p[k])?p[k].join(', '):p[k]??'')));
    async function results(parent){if(!$('cmGroup').value){heading(parent,'Choose a participant group','Selection always applies to the entire selected group.');return;}
        const d=await snapshot('/population'),entries=d.entries,graded=entries.filter(p=>p.score!==null&&!p.conflict&&!p.needs_review),values=graded.map(p=>p.score).sort((a,b)=>a-b);
        heading(parent,'Results & cutoff selection',entries.length+' results or approvals; '+graded.length+' graded. '+entries.filter(p=>p.conflict||p.needs_review).length+' need review.');
        if(values.length)parent.append(el('p','Mean '+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2)+' · Median '+((values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2)+' · Highest '+values.at(-1)));
        const histogram=el('div',undefined,'cm-histogram'),counts=new Map();values.forEach(v=>counts.set(v,(counts.get(v)||0)+1));for(const [score,count] of counts){const bar=el('div',undefined,'cm-bar');const label=el('span',score+' marks'),fill=el('span',count);fill.style.width=(count/Math.max(...counts.values())*85)+'%';bar.append(label,fill);histogram.append(bar);}parent.append(histogram);
        const controls=el('div',undefined,'cm-form');parent.append(controls);const maximum=field(controls,'Score scale (maximum marks)','number',isVideo()?100:d.cutoff?.maximum??graded[0]?.maximum??(round().id==='main-quiz-r1' && $('cmGroup').value!=='sub_junior'?34:20)),cut=field(controls,'Cutoff','number',d.cutoff?.threshold??0),slider=field(controls,'Explore cutoff','range',cut.value);cut.step=maximum.step='any';slider.min=0;slider.max=maximum.value;slider.step=0.5;
        if(isVideo()){
            maximum.readOnly=true;
            cut.min=0;cut.max=100;
            controls.append(el('p','Publishing shares each graded student’s marks and result for this round. The cutoff and evaluation notes stay private.','cm-note wide'));
        }
        const estimate=el('p');controls.append(estimate);let selected=[];
        const update=()=>{slider.max=maximum.value;const threshold=Number(cut.value);selected=entries.filter(p=>(p.score!==null&&p.score>=threshold)||p.manual||p.offline);estimate.textContent=selected.length+' unique qualifiers · '+entries.filter(p=>p.score===threshold).length+' tied at cutoff · '+new Set(selected.map(p=>p.institution).filter(Boolean)).size+' schools · '+selected.filter(p=>p.jnv).length+' JNV · '+selected.filter(p=>p.source==='school').length+' school registrations. Pending/conflicting records must be resolved before saving.';};
        slider.oninput=()=>{cut.value=slider.value;update();};cut.oninput=()=>{slider.value=cut.value;update();};maximum.oninput=update;update();
        controls.append(button('Save cutoff draft',()=>preview('cutoff-draft',{category:$('cmGroup').value,threshold:Number(cut.value),maximum:Number(maximum.value)})),button('Confirm saved cutoff',()=>preview('cutoff-confirm',{category:$('cmGroup').value})),button('Publish confirmed list',()=>preview('cutoff-publish',{category:$('cmGroup').value})),button('Download draft selection',()=>exportRows('selection-draft',['participant','name','category','institution','state','score','maximum','method','manual','offline'],selected)));
        parent.append(el('p',d.cutoff?'Saved cutoff: '+d.cutoff.threshold+' / '+d.cutoff.maximum+' · '+d.cutoff.status:'No saved cutoff.'));
        if(round().mode==='online')parent.append(el('p','Publishing a list makes qualification visible for that group. Saving the announcement below also releases or withholds online marks for the whole round.','cm-note'));
        const pub=form(parent,'Participant announcement',()=>preview('publication',{published:visible.checked,instructions:instructions.value}));const visible=check(pub,round().mode==='online'?'Show published qualifications and release online marks':'Show published qualifications and marks',!!d.visibility.published),instructions=field(pub,'Approved joining instructions','textarea',d.visibility.instructions);submit(pub);
        if(round().mode==='online')parent.append(el('p','Online marks: '+(d.visibility.marks_visible?'Released':'Withheld'),'cm-muted'));
        table(parent,['Participant','Name','School','Score','Source','Published result','Review'],entries.map(p=>[p.participant,p.name,p.institution,p.score==null?'Pending':p.score+' / '+p.maximum,p.method,qualifications.badge(round().id,p.qualifications?.[round().id]),p.conflict?'Resolve overlap':p.needs_review?'Video changed':'']));
        const analysis=el('div');parent.append(button('Load question analysis',async()=>{analysis.replaceChildren(el('p','Loading…'));let offset=0,more=true;const map=new Map();while(more){const x=await snapshot('/questions',{offset:String(offset)});for(const q of x.items){const key=q.bank_version+':'+q.question_id,old=map.get(key)||{...q,assigned:0,correct:0,incorrect:0,unanswered:0};for(const k of ['assigned','correct','incorrect','unanswered'])old[k]+=q[k];map.set(key,old);}more=x.more;offset+=20;}analysis.replaceChildren();table(analysis,['Bank / question','Assigned','Correct','Incorrect','Unanswered'],[...map.values()].map(q=>[q.bank_version+' / '+q.question_id,q.assigned,q.correct,q.incorrect,q.unanswered]));}),analysis);
    }
    async function imports(parent){heading(parent,'Import & export','Use participant references such as registration:123 or school:1000100001. Files contain no school Login IDs or answer keys.');
        const headers=['participant','attended','score','maximum','notes'];parent.append(button('Download score template',()=>window.competitionWorkbook.download('competition-score-template',headers,[])));
        const f=el('form',undefined,'cm-form');parent.append(f);const file=field(f,'Filled Excel / CSV','file');file.accept='.xlsx,.csv';const reason=field(f,'Reason for this import','textarea');submit(f,'Validate file');const review=el('div');parent.append(review);let jobs=[];
        f.onsubmit=run(async e=>{e.preventDefault();jobs=[];review.replaceChildren(el('p','Validating rows…'));const rows=await window.competitionWorkbook.read(file.files[0]),seen=new Set(),errors=[];const scope=$('cmRound').value;
            for(let i=0;i<rows.length;i++){const r=rows[i];try{if(seen.has(r.participant))throw Error('Duplicate participant reference.');seen.add(r.participant);if(!['1','0','true','false'].includes(r.attended))throw Error('Attended must be 1 or 0.');
                const input={action:'score',round:scope,participant:r.participant,data:{attended:['1','true'].includes(r.attended),score:r.score===''?null:Number(r.score),maximum:r.maximum===''?null:Number(r.maximum),notes:r.notes||''}};
                const p=await api('/preview',input);jobs.push({input,preview:p,id:crypto.randomUUID(),done:false});
            }catch(error){errors.push([i+2,r.participant,error.message]);}}
            review.replaceChildren();if(errors.length){table(review,['Row','Participant','Problem'],errors);jobs=[];return;}
            table(review,['Participant','Previous score','New score','Maximum'],jobs.map(j=>[j.input.participant,j.preview.before?.score,j.preview.after.score,j.preview.after.maximum]));
            const agree=check(review,'I reviewed all rows and approve this import.'),progress=el('p');review.append(progress,button('Apply reviewed rows',async()=>{if(!agree.checked||!reason.value.trim())throw Error('Enter a reason and approve the import first.');const savedReason=reason.value.trim();file.disabled=true;agree.disabled=true;
                for(const j of jobs){if(j.done)continue;if(scope!==$('cmRound').value)throw Error('The selected round changed. Validate the file again.');
                    if(!j.commit){const fresh=await api('/preview',j.input);if(JSON.stringify(fresh.before)!==JSON.stringify(j.preview.before)||JSON.stringify(fresh.after)!==JSON.stringify(j.preview.after))throw Error('A row changed since validation. Validate the file again.');j.commit={...j.input,revision:fresh.revision,preview_hash:fresh.preview_hash,confirm:true,reason:savedReason,request_id:j.id};}
                    await api('/apply',j.commit);j.done=true;progress.textContent=jobs.filter(x=>x.done).length+' / '+jobs.length+' saved. Each saved row is retained if the connection stops.';
                }cache.clear();progress.textContent+=' Import complete.';
            }));
        });
        parent.append(button('Export registration roster',async()=>{let offset=0,more=true,people=[];while(more){const d=await api('/participants',null,{source:'registration',offset:String(offset)});people.push(...d.people);more=d.more;offset+=40;}exportRows('competition-registrations',['participant','name','category','institution','state','city','email','phone'],people);}),button('Export published invitations',async()=>{if(!$('cmGroup').value)throw Error('Choose a group first.');const d=await api('/published-list');exportRows('approved-invitations',['participant','name','category','institution','state','city','email','phone','publication_id'],d.items);}));
        if(round().competition==='bhagavad_gita_quiz'){const f=form(parent,'Add an unregistered offline participant',()=>preview('offline-person',{name:name.value,category:group.value,institution:school.value,state:state.value,city:city.value,email:email.value,phone:phone.value},'offline:'+crypto.randomUUID()));const name=field(f,'Name'),school=field(f,'School / centre'),group=select(f,'Group',Object.entries(labels)),state=field(f,'State'),city=field(f,'City'),email=field(f,'Email','email'),phone=field(f,'Phone');name.required=school.required=true;submit(f);}
    }
    function examDateTime(parent, title, timestamp) {
        // Keep wall time in IST even when the organizer's computer uses another zone.
        const ist = new Date(timestamp + 330 * 60000).toISOString();
        const group = el('fieldset');
        group.append(el('legend', title + ' (IST)'));
        parent.append(group);
        const day = field(group, 'Date', 'date', ist.slice(0, 10));
        day.required = true;
        function timePart(label, count, offset) {
            const options = Array.from({length: count}, (_, i) => {
                const value = String(i).padStart(2, '0');
                return [value, value];
            });
            return select(group, label, options, ist.slice(offset, offset + 2));
        }
        const hour = timePart('Hour (24h)', 24, 11);
        const minute = timePart('Minute', 60, 14);
        const second = timePart('Second', 60, 17);
        return () => Date.parse(`${day.value}T${hour.value}:${minute.value}:${second.value}+05:30`);
    }
    async function examSetup(parent){if(round().mode!=='online'){heading(parent,'Online exam settings','This round uses manual or imported evaluations.');return;}
        const d=await snapshot('/summary'),e=d.exam;if(!e){heading(parent,'Exam not configured');return;}
        heading(parent,'Exam settings','Choose the opening and closing date/time in India Standard Time (IST). Changes apply to new starts immediately. Existing active papers retain their timer.');
        const picture=round().id==='main-quiz-r1' && $('cmGroup').value==='sub_junior';
        const target=round().id!=='main-quiz-r1'?'Window and timing':picture?'Sub Junior only · Picture quiz':'Junior, Senior and Youth / Adult only';
        const f=form(parent,target,()=>preview('exam-settings',{category:$('cmGroup').value,opens_at:opensAt(),closes_at:closesAt(),duration_minutes:Number(duration.value),question_seconds:Number(step.value),enabled:enabled.checked}));
        const dates=el('div',undefined,'cm-window-fields wide');
        f.append(dates);
        const opensAt=examDateTime(dates,'Start',e.opens_at), closesAt=examDateTime(dates,'End',e.closes_at);
        f.append(el('p','To include a full day, set the end to 00:00:00 on the following day.','cm-window-hint wide'));
        const duration=field(f,'Total minutes','number',e.duration_ms/60000),step=field(f,'Seconds per question','number',e.step_ms/1000),enabled=check(f,'Allow exam starts',!!e.enabled);
        submit(f);
        const bank=el('div');parent.append(button('Show question banks',async()=>{const d=await snapshot('/banks');bank.replaceChildren();table(bank,['Version','Category','Questions','Source version'],d.items.map(b=>[b.version,labels[b.category],b.question_count,b.source_version]));}),bank);
        const group=select(parent,'Preview category',Object.entries(labels),$('cmGroup').value||'junior'),language=select(parent,'Preview language',[['en','English'],['hi','हिन्दी']]);
        function previewLanguage(){
            language.disabled=round().id==='main-quiz-r1' && group.value==='sub_junior';
            language.closest('label').hidden=language.disabled;
            if(language.disabled)language.value='en';
        }
        group.onchange=previewLanguage;
        previewLanguage();
        parent.append(button('Preview a shuffled paper',async()=>{
            activePreview?.reset();const previewId='preview-'+crypto.randomUUID();let attempt=null;
            const previewPost=async(path,data={})=>{
                const action=path.split('/').at(-1),now=Date.now();
                if(action==='status')return {success:true,server_time:now,exam:{...e,local_preview:true},attempt:null,remaining_submissions:1,can_start_new:true};
                if(action==='start'){
                    const paper=await api('/paper',null,{group:group.value,language:data.language});
                    attempt={id:previewId,status:'active',language:data.language,attempt_no:1,session_version:1,revision:0,position:0,started_at:now,deadline:now+e.duration_ms,next_at:now+e.step_ms,saved_at:null};
                    return {success:true,server_time:now,step_ms:e.step_ms,attempt,questions:paper.questions,answers:paper.questions.map(q=>q.kind?Array(q.tiles.length).fill(0):q.multiple?[]:0)};
                }
                if(action==='save')return {success:true,server_time:now,attempt:{...attempt,saved_at:now}};
                if(action==='submit')return {success:true,server_time:now,attempt:{...attempt,status:'submitted',receipt:'preview-only'}};
                throw Error('Unsupported preview action.');
            };
            activePreview=window.createOfficialExam(previewPost,()=>{},()=> 'Organizer preview',{id:previewId,round:round().id,title:round().title,group:group.value,category:labels[group.value]},previewId);
            await activePreview.open(language.value);
        }));
    }
    async function audit(parent){heading(parent,'Change history');let offset=0;const content=el('div');parent.append(content);const load=async()=>{const d=await api('/audit',null,{offset:String(offset)});table(content,['Time','Administrator','Action','Participant','Reason'],d.items.slice(0,40).map(a=>[date(a.created_at),a.admin_id,a.action,a.participant,a.reason]));offset+=40;more.hidden=d.items.length<=40;};const more=button('Load older changes',load);parent.append(more);await load();}
    async function render(){const current=++sequence;$('cmRound').closest('label').hidden=view==='qualifications';viewRoot.replaceChildren();const panel=el('div');viewRoot.append(panel);status('Loading…');$('cmFetched').textContent='';document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.view===view)));
        try{await ({summary:overview,qualifications:qualifications.dashboard,participants,results,evaluation:participants,imports,exam:examSetup,audit}[view])(panel);if(sequence===current){status('');$('cmFetched').textContent='Viewed '+date(Date.now());}}catch(e){if(sequence===current)status(e.message,true);}
    }
    async function login(){try{const d=await api('/session');rounds=d.rounds;$('cmRound').replaceChildren(...rounds.map(r=>{const o=el('option',r.title);o.value=r.id;return o;}));$('cmRound').value='main-quiz-r1';$('cmIdentity').textContent=d.admin.name||d.admin.email||'Super Admin';$('cmLocalLogin').hidden=true;$('cmWorkspace').hidden=false;sessionStorage.setItem(sessionKey,token);await render();}catch(e){status(e.message,true);if(!local&&!token)location.replace('admin-login.html');}}
    $('cmLocalLogin').onsubmit=run(async e=>{e.preventDefault();token=$('cmLocalToken').value.trim();$('cmLocalToken').value='';await login();});
    $('cmViews').onclick=run(async e=>{const b=e.target.closest('[data-view]');if(!b)return;view=b.dataset.view;await render();});
    for(const id of ['cmRound','cmGroup'])$(id).onchange=run(async()=>{pending=null;cache.clear();$('cmDetail').close();$('cmConfirm').close();if(view!=='qualifications')view='summary';await render();});
    $('cmRefresh').onclick=run(async()=>{cache.clear();await render();});
    $('cmLogout').onclick=async()=>{
        const old=token;
        clearPrivate();
        if(local){status('Signed out.');return;}
        $('cmLogout').disabled=true;
        status('Signing out…');
        let timer;
        try {
            // Bound the wait for navigation while allowing the logout POST to finish.
            if(old)await Promise.race([
                fetch(root+'/api/admin/logout',{method:'POST',headers:{Authorization:'Bearer '+old},keepalive:true}),
                new Promise(resolve=>{timer=setTimeout(resolve,3000);})
            ]);
        } catch(error) {
            console.warn('Could not confirm server logout.',error);
        } finally {
            clearTimeout(timer);
            location.replace('admin-login.html');
        }
    };
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
    window.addEventListener('pagehide',()=>{cache.clear();pending=null;viewRoot.replaceChildren();$('cmDetailBody').replaceChildren();$('cmImpact').replaceChildren();});
    if(token)login();else if(local){$('cmLocalLogin').hidden=false;$('cmIdentity').textContent='Local preview';}else location.replace('admin-login.html');
})();

(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const local = ['localhost','127.0.0.1'].includes(location.hostname);
    const root = local ? 'http://127.0.0.1:8787' : 'https://gitanushilanam-portal.panda2amrut.workers.dev';
    const storage = 'gitanushilanam_admin_session';
    const token = sessionStorage.getItem(storage);
    const api = '/admin/api/judging';
    const groupNames = {sub_junior:'Sub Junior', junior:'Junior', senior:'Senior', youth_adult:'Youth / Adult'};
    const states = {pending:'Pending',graded:'Scored',changed:'Video changed'};
    const filters = [...document.querySelectorAll('[data-state]')];
    let current = 1, status = 'all', generation = 0;
    const create = (tag,text,cls) => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        if (cls) el.className = cls;
        return el;
    };
    function message(text,error=false) {
        $('notice').textContent = text;
        $('notice').classList.toggle('error',error);
    }
    function login() {
        $('workspace').hidden = true;
        $('entries').replaceChildren();
        sessionStorage.removeItem(storage);
        location.replace('admin-login.html?judge=1');
    }
    async function request(path,body) {
        const headers = {Authorization:'Bearer '+token};
        if (body) headers['Content-Type']='application/json';
        const response = await fetch(root+path,{headers,method:body?'POST':'GET',
            body:body?JSON.stringify(body):undefined,cache:'no-store'});
        if (response.status===401) {
            login();
            throw new Error('Session expired.');
        }
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Unable to complete this request.');
        return result;
    }
    function confirmMark(item,score) {
        const dialog = $('replace');
        dialog.returnValue = '';
        $('change').textContent = item.name+' · '+$('round').selectedOptions[0].textContent+
            '. Change the saved mark from '+item.score+' to '+score+' out of 100? The previous mark stays in the change history.';
        dialog.showModal();
        return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true}));
    }
    function submission(item) {
        const box = create('div');
        try {
            const url = new URL(item.link);
            if (!['https:','http:'].includes(url.protocol)) throw new Error();
            const a = create('a','Open video','video');
            a.href=item.link;
            a.target='_blank';
            a.rel='noopener noreferrer';
            a.title=item.link;
            a.setAttribute('aria-label','Open video for '+item.name+' in a new tab');
            const copy = create('button','Copy link','copy');
            copy.type='button';
            copy.onclick=async()=>{
                try {
                    await navigator.clipboard.writeText(item.link);
                    copy.textContent='Link copied';
                    setTimeout(()=>copy.textContent='Copy link',2000);
                } catch {
                    copy.replaceWith(create('small',item.link));
                }
            };
            box.append(a,copy);
        } catch { box.append(create('span','Invalid video link')); }
        return box;
    }
    function showCounts(counts) {
        counts.all = counts.pending + counts.graded + counts.changed;
        $('progress').textContent = counts.graded+' of '+counts.all+' scored · '+(counts.pending+counts.changed)+' to review';
        for (const tab of filters) {
            tab.querySelector('span').textContent=counts[tab.dataset.state];
            tab.setAttribute('aria-pressed',String(status===tab.dataset.state));
        }
    }
    function entry(item,round,counts) {
        const row=create('article',undefined,'entry');
        const who=create('div'),state=create('div');
        who.append(create('strong',item.name),create('small',[groupNames[item.category],item.school].filter(Boolean).join(' · ')),
            create('small','ID '+item.id+' · Video version '+item.revision));
        const form=create('form'),line=create('div',undefined,'score'),input=create('input'),button=create('button');
        input.type='number';
        input.min='0';
        input.max='100';
        input.required=true;
        input.step='any';
        input.inputMode='decimal';
        input.placeholder='—';
        input.setAttribute('aria-label','Marks out of 100 for '+item.name);
        const feedback=create('p','','feedback');
        feedback.setAttribute('role','status');
        function update() {
            state.replaceChildren(create('span',states[item.state],'badge '+item.state));
            if (item.state==='changed') state.append(create('small','Previous mark '+item.score+'/100. Review the new video.'));
            else if(item.score!==null)state.append(create('small','Saved '+item.score+' / 100'));
            input.value=item.state==='graded'?item.score:'';
            button.textContent=item.score===null?'Save':'Update';
        }
        update();
        line.append(input,create('span','/ 100'),button);
        form.append(line,feedback);
        form.onsubmit=async event=>{
            event.preventDefault();
            const score=input.valueAsNumber;
            if (!Number.isFinite(score)||score<0||score>100||button.disabled)return;
            if (item.score!==null && !await confirmMark(item,score))return;
            button.disabled=input.disabled=true;
            feedback.classList.remove('error');
            feedback.textContent='Saving…';
            try {
                await request(api,{id:item.id,round,score,revision:item.revision,version:item.version,
                    replace:item.version>0,request_id:crypto.randomUUID()});
                if (!row.isConnected)return;
                counts[item.state]--;
                counts.graded++;
                item.state='graded';
                item.score=score;
                item.version++;
                update();
                showCounts(counts);
                feedback.textContent='Mark saved';
                if (status!=='all' && status!=='graded') {
                    row.remove();
                    message('Saved '+score+' / 100 for '+item.name+'.');
                    if (!$('entries').children.length)await load(current);
                }
            } catch (error) {
                feedback.classList.add('error');
                feedback.textContent=error.message;
            } finally {button.disabled=input.disabled=false;}
        };
        row.append(who,submission(item),state,form);
        return row;
    }
    async function load(page=1) {
        const seq=++generation,round=$('round').value;
        const query=new URLSearchParams({round,group:$('group').value,search:$('search').value.trim(),status,page});
        $('entries').replaceChildren();
        $('paging').hidden=true;
        $('listTitle').textContent=$('round').selectedOptions[0].textContent;
        $('progress').textContent='Loading submissions…';
        message('');
        try {
            const data=await request(api+'?'+query);
            if (seq!==generation)return;
            current=data.page;
            showCounts(data.counts);
            $('paging').hidden=data.pages<=1;
            $('page').textContent='Page '+current+' of '+data.pages;
            $('prev').disabled=current===1;
            $('next').disabled=current===data.pages;
            const entries=$('entries');
            entries.replaceChildren(...data.items.map(item=>entry(item,round,data.counts)));
            if (!data.items.length)entries.append(create('p',
                ['shloka-r2','shloka-final'].includes(round)
                    ?'No matching submissions. Only students qualified in the preceding round appear here.'
                    :'No submissions match these filters.','empty'));
        } catch(error) {
            if(seq===generation){message(error.message,true);$('progress').textContent='Refresh to try again.';}
        }
    }
    $('filters').onsubmit=e=>{e.preventDefault();load();};
    $('round').onchange=$('group').onchange=()=>{status='all';load();};
    $('refresh').onclick=()=>load(current);
    $('prev').onclick=()=>load(current-1);
    $('next').onclick=()=>load(current+1);
    filters.forEach(button=>button.onclick=()=>{status=button.dataset.state;load();});
    $('logout').onclick=async()=>{
        try {await request('/api/admin/logout',{});} finally {login();}
    };
    async function init() {
        if(!token)return login();
        try {
            const {admin}=await request('/api/admin/session');
            $('identity').textContent=admin.name||admin.email;
            $('logout').hidden=false;
            if(!['super_admin','judge'].includes(admin.role))return message('Sign in as a judge or Super Admin to review videos.',true);
            $('management').hidden=admin.role!=='super_admin';
            $('workspace').hidden=$('refresh').hidden=false;
            await load();
        } catch(error) { message(error.message,true); }
    }
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
    init();
})();

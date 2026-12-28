'use strict';
window.createCompetitionQualifications=({api,el,button,field,select,check,table,date,labels,heading,showDetails})=>{
    const columns=[
        ['main-quiz-r1','Quiz R1','Quiz'],['quiz-r2','Quiz R2','Quiz'],['quiz-final','Quiz Final','Quiz',true],
        ['shloka-r1','Shloka R1','Shloka'],['shloka-r2','Shloka R2','Shloka'],['shloka-final','Shloka Final','Shloka',true],
        ['reel-final','Gita Reel Final','Gita Reel',true],['treasure-hunt','Treasure Hunt','Treasure Hunt',true]
    ];
    const sources=[['registration','Registrations'],['school','School roster'],['offline','Offline records']];
    const events=[...new Set(columns.map(c=>c[2]))];
    const human=(value,final)=>value===1?(final?'Selected':'Qualified'):value===0?(final?'Not selected':'Not qualified'):value===null?'Pending':'N/A';
    const badge=(id,value)=>{
        const final=columns.find(c=>c[0]===id)?.[3];
        return el('span',human(value,final),'cm-decision '+(value===1?'cm-qualified':value===0?'cm-unsuccessful':value===null?'pending':'na'));
    };
    function history(parent,items){
        if(!items?.length)return;
        heading(parent,'Published qualifications');
        const rows=[];
        for(const [id,name] of columns){
            const item=items.find(row=>row.round===id);
            if(!item)continue;
            const reasons=item.reasons.map(reason=>({marks:'Marks',manual:'Manual approval',offline:'Offline approval'})[reason]||reason);
            rows.push([name,badge(id,item.qualified),item.score==null?'—':item.score+' / '+item.maximum,reasons.join(', ')||'—',date(item.published_at)]);
        }
        table(parent,['Round','Result','Marks','Qualified by','Published'],rows);
    }
    async function dashboard(parent) {
        heading(parent,'Student qualifications','One row per student. Choose filters together to narrow the list. Select a name for marks and qualification history.');
        const loading=el('p','Loading registrations…');
        parent.append(loading);
        const people=[];
        let version;
        const group=document.getElementById('cmGroup').value;
        for(const [source] of sources) {
            let after='';
            do {
                const page=await api('/qualifications',null,{source,after,group});
                if(!parent.isConnected)return;
                if(page.people.length) {
                    const current=page.publications.join(',');
                    if(version!==undefined && current!==version)throw Error('A list was published during loading. Refresh to see the current results.');
                    version=current;
                }
                people.push(...page.people);
                loading.textContent='Loaded '+people.length.toLocaleString('en-IN')+' students…';
                after=page.next;
            } while(after);
        }
        loading.remove();
        const filters=el('div',undefined,'cm-filters qualification-filters');
        const text=field(filters,'Name, school or reference','search');
        const source=select(filters,'Registration source',[['','All sources'],...sources],new URLSearchParams(location.search).get('source'));
        const states=[...new Set(people.map(p=>p.state).filter(Boolean))].sort();
        const state=select(filters,'State',[['','All states'],...states.map(s=>[s,s])]);
        const focus=select(filters,'Columns',[['','All competitions'],...events.map(s=>[s,s])]);
        const multiple=check(filters,'Qualified in multiple competitions');
        const summary=el('div',undefined,'cm-actions');
        const count=el('strong');
        const grid=el('div',undefined,'qualification-grid');
        const nav=el('div',undefined,'cm-actions');
        parent.append(filters,summary,grid,nav,el('p','Pending means the group’s result is not published. N/A means the competition or round does not apply. Attendance is recorded separately.','cm-muted'));
        let matches=[],offset=0;
        const size=40;
        const selections=columns.map(()=>''),headers=['Participant reference','Name','Group','School','State','Source',...columns.map(c=>c[1])];
        const download=button('Export filtered Excel',()=>{
            window.competitionWorkbook.download('student-qualifications',headers,matches.map(p=>[
                p.participant,p.name,labels[p.category]||p.category,p.institution,p.state,p.source,
                ...columns.map(([key])=>p.qualifications[key]===undefined?'N/A':p.qualifications[key]??'')
            ]));
        });
        const reset=button('Clear filters',()=>{
            text.value=source.value=state.value=focus.value='';
            multiple.checked=false;
            selections.fill('');
            refresh();
        },'secondary');
        summary.append(count,download,reset);
        const previous=button('Previous',()=>{offset=Math.max(0,offset-size);draw();},'secondary');
        const next=button('Next',()=>{offset+=size;draw();},'secondary');
        const range=el('span');
        nav.append(previous,range,next);
        function draw() {
            const left=grid.firstChild?.scrollLeft||0;
            grid.replaceChildren();
            const visible=columns.filter(c=>!focus.value || c[2]===focus.value);
            const rows=matches.slice(offset,offset+size).map(p=>{
                const who=el('div');
                const name=button(p.name,async()=>{
                    const d=await api('/qualification-history',null,{participant:p.participant});
                    if(parent.isConnected)showDetails(p,d.items);
                },'cm-person');
                who.append(name,el('small',p.participant));
                const school=el('div',p.institution||'—');
                school.append(el('small',p.state));
                return [who,labels[p.category]||'Unassigned',school,...visible.map(([id])=>badge(id,p.qualifications[id]))];
            });
            const t=table(grid,['Student','Group','School',...visible.map(c=>c[1])],rows);
            const cells=t.tHead.rows[0].cells;
            visible.forEach((col,i)=>{
                const key=columns.indexOf(col);
                const control=select(cells[i+3],'',[['','All'],['1',human(1,col[3])],['0',human(0,col[3])],['pending','Pending'],['na','N/A']],selections[key]);
                control.setAttribute('aria-label',col[1]+' result');
                control.onchange=()=>{
                    selections[key]=control.value;
                    refresh();
                    grid.querySelectorAll('select')[i].focus({preventScroll:true});
                };
            });
            grid.firstChild.scrollLeft=left;
            previous.disabled=offset===0;
            next.disabled=offset+size>=matches.length;
            range.textContent=matches.length?(offset+1)+'–'+Math.min(offset+size,matches.length)+' of '+matches.length:'0 students';
        }
        function refresh(){
            const query=text.value.trim().toLowerCase();
            matches=people.filter(p=>{
                if(source.value && p.source!==source.value || state.value && p.state!==state.value)return false;
                if(query && ![p.name,p.institution,p.participant].some(v=>v?.toLowerCase().includes(query)))return false;
                if(multiple.checked && new Set(columns.filter(c=>p.qualifications[c[0]]===1).map(c=>c[2])).size<2)return false;
                return columns.every(([id],i)=>{
                    const value=p.qualifications[id];
                    return !selections[i] || selections[i]===(value===undefined?'na':value===null?'pending':String(value));
                });
            });
            count.textContent=matches.length.toLocaleString('en-IN')+' matching '+(matches.length===1?'student':'students');
            download.disabled=!matches.length;
            offset=0;
            draw();
        }
        text.oninput=refresh;
        source.onchange=state.onchange=multiple.onchange=refresh;
        focus.onchange=()=>{selections.fill('');refresh();};
        refresh();
    }
    return {badge,history,dashboard};
};

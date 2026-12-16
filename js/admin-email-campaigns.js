(() => {
    const byId = id => document.getElementById(id);
    const audience = byId('emailAudience'), template = byId('emailTemplate');
    const previewPanel = byId('campaignPreview'), startButton = byId('startCampaign');
    const historyStatus = byId('campaignHistoryStatus');
    let draftId = null, requestId = null, signature = '', busy = false, timer = null;
    let detailId = null, detailPage = 1, detailPages = 1;
    const labels = {selected:'Selected participants', all:'All participants', bhagavad_gita_quiz:'Bhagavad Gita Quiz',
        jnv:'JNV / Navodaya', non_jnv:'Other participants (no JNV / Navodaya match)',
        shloka_recitation:'Shloka Recitation', animated_bg_video:'Gita Reel Making', treasure_hunt:'Treasure Hunt'};
    const presets = {
        general:['Gitanushilanam 2026 Announcement','We have an update regarding your Gitanushilanam 2026 registration.\n\n[Write your announcement here.]\n\nYour registered competitions:\n{{competitions}}\n\nYour WhatsApp groups:\n{{whatsapp_links}}'],
        quiz:['Bhagavad Gita Quiz — participant update','Bhagavad Gita Quiz Round 1 is scheduled for 18–19 December 2026. Exact opening and closing times will be announced. Round 2 and final dates are to be announced.\n\nStudy materials by participant group: https://gitanushilanam.net/quiz.html#syllabus\n\n[Add the exam instructions and login link here.]\n\nParticipant group: {{participant_group}}\nRegistered email: {{email}}\nRegistered phone: {{phone}}'],
        shloka:['Shloka Recitation — submit your video','Submit your Shloka Recitation Round 1 video by 16 December 2026, 11:59 PM IST.\n\nhttps://gitanushilanam.net/shloka-submission.html\n\nWe accept links from Google Drive, YouTube (including Shorts), Instagram, Facebook, Dropbox and OneDrive only. Keep your recitation accessible only to people with the link. On YouTube, choose Unlisted. For Google Drive, share the individual video file and select Anyone with the link and Viewer. Check that the link works without signing in. Log in with your registered email and phone number to save or replace your link before the deadline.'],
        reel:['Gita Reel Making — submit your video','Submit your Gita Reel Making video by 17 December 2026, 11:59 PM IST.\n\nhttps://gitanushilanam.net/reel-submission.html\n\nSupported links only: Google Drive (individual video files), YouTube, Instagram, Facebook, Dropbox and OneDrive. Other websites and Google Drive folders are not accepted. Anyone with your link must be able to view the video without requesting access. Make your video public before the submission deadline on 17 December 2026 at 11:59 PM IST, and keep it viewable until judging is complete. In Google Drive, set General access to Anyone with the link and choose Viewer. Log in with your registered email and phone number. You can replace your saved link before the deadline.'],
        treasure:['Treasure Hunt — participant update','Here is the latest Treasure Hunt update.\n\n[Add the instructions and relevant link here.]']
    };
    function payload() { return {audience:audience.value,registration_ids:[...selectedRegistrationIds].sort((a,b)=>a-b),subject:emailSubject.value.trim(),message:emailMessage.value.trim()}; }
    function controls() {
        const help = byId('schoolAudienceHelp');
        help.hidden = !['jnv','non_jnv'].includes(audience.value);
        help.textContent = audience.value === 'jnv'
            ? 'Online registrations with a JNV, Navodaya or NVS school name. Excel imports are excluded.'
            : 'Online registrations without a matching school name, including blank names. Excel imports are excluded.';
        const current = JSON.stringify(payload());
        if (current !== signature) { signature=current; draftId=null; requestId=null; previewPanel.hidden=true; }
        sendEmailButton.disabled = !isSuperAdmin || busy || (audience.value==='selected' && !selectedRegistrationIds.size);
        sendEmailButton.textContent = busy ? 'Please wait…' : 'Preview email and recipients';
        startButton.disabled=busy || !draftId;
    }
    async function api(path='',method='GET',data) {
        const response=await adminFetch('/admin/api/email-campaigns'+path,{method,...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
        const result=await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Unable to load email campaigns.');
        return result;
    }
    async function action(work) {
        if (busy) return;
        busy=true; controls();
        try { await work(); } catch(e) { showEmailStatus(e.message,'error'); }
        finally { busy=false; controls(); }
    }
    async function preview() {
        if (!isSuperAdmin) return;
        controls();
        if (/\[(?:Write|Add)\b/i.test(emailMessage.value)) { showEmailStatus('Replace the template instructions in square brackets before preparing this campaign.','error'); return; }
        await action(async()=>{
            const source=signature;
            requestId=requestId||crypto.randomUUID();
            showEmailStatus('Saving the audience and preparing your preview…');
            const result=await api('','POST',{...payload(),request_id:requestId});
            const detail=await api('/'+result.campaign_id);
            if (source!==JSON.stringify(payload())) { showEmailStatus('Your message changed. Preview it again before sending.'); return; }
            if (detail.preview_error || !detail.preview) throw new Error(detail.preview_error || 'Unable to preview this campaign.');
            draftId=result.campaign_id;
            showPreview(detail);
            showEmailStatus('Review the sample and audience below. Sending begins only when you select Start campaign.');
            await refresh();
        });
    }
    function showPreview(detail) {
        const c=detail.campaign;
        byId('campaignPreviewCount').textContent=`${labels[c.audience] || c.audience}: ${c.recipient_count.toLocaleString()} participants · ${c.unique_email_count.toLocaleString()} unique email addresses.`;
        byId('campaignPreviewSubject').textContent='Sample subject: '+detail.preview.subject;
        byId('campaignPreviewFrame').srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https:; style-src \'unsafe-inline\'">'+detail.preview.html;
        previewPanel.hidden=false;
    }
    function button(text,fn) { const b=createTextElement('button',text,'secondary-button');b.type='button';b.addEventListener('click',()=>action(fn));return b; }
    async function refresh(includeUsage=false) {
        if (!isSuperAdmin) return;
        window.clearTimeout(timer);
        const data=await api();
        const list=byId('campaignList');list.replaceChildren();
        for (const c of data.campaigns) {
            const card=createTextElement('article','','campaign-card');
            card.append(createTextElement('h4',c.subject));
            card.append(createTextElement('p',`${labels[c.audience] || c.audience} · ${c.status} · ${new Date(c.created_at*1000).toLocaleString()}`));
            const pending=Math.max(0,c.recipient_count-c.accepted-c.failed-c.review);
            card.append(createTextElement('p',`${c.accepted} accepted · ${pending} pending · ${c.failed} failed · ${c.review} need delivery review · ${c.recipient_count} total`));
            const progress=document.createElement('progress');progress.max=c.recipient_count||1;progress.value=c.accepted+c.failed+c.review;progress.setAttribute('aria-label','Campaign processing progress');card.append(progress);
            if(c.note)card.append(createTextElement('p',c.note));
            const actions=createTextElement('div','','campaign-actions');
            actions.append(button('View recipients',()=>details(c.id,1)));
            if(c.status==='draft')actions.append(button('Review draft',async()=>{
                const d=await api('/'+c.id);if(!d.preview)throw new Error(d.preview_error||'Preview unavailable.');
                draftId=c.id;showPreview(d);previewPanel.scrollIntoView({behavior:'smooth',block:'center'});
            }));
            if(c.status==='running')actions.append(button('Pause',async()=>{await api('/'+c.id+'/pause','POST');await refresh();}));
            if(c.status==='paused')actions.append(button('Resume',async()=>{await api('/'+c.id+'/start','POST');await refresh();}));
            if(c.failed && c.status!=='running')actions.append(button('Retry failed',async()=>{await api('/'+c.id+'/retry','POST');await refresh();}));
            card.append(actions);list.append(card);
        }
        historyStatus.textContent=data.campaigns.length?'Showing the 20 most recent campaigns.':'No email campaigns yet.';
        if (includeUsage) {
            const {usage}=await api('/usage');
            byId('campaignUsage').textContent=usage.available
                ? `Manual allowance remaining: ${(usage.monthly.limit-usage.monthly.used).toLocaleString()} emails; valid until ${new Date(usage.monthly.resets_at).toLocaleDateString()}. Campaigns keep 100 emails in reserve. Other Resend sends are not tracked here.`
                : usage.message;
        }
        if(data.campaigns.some(c=>c.status==='running'))timer=window.setTimeout(()=>{
            if(!document.hidden)refresh().catch(e=>historyStatus.textContent=e.message);
        },15000);
    }
    async function details(id,page) {
        const data=await api('/'+id+'?page='+page);detailId=id;detailPage=data.page;detailPages=data.total_pages;
        byId('campaignDetails').hidden=false;byId('campaignDetailsTitle').textContent=data.campaign.subject;
        byId('campaignDetailsNote').textContent=data.campaign.note||'This saved audience does not change when registrations are edited.';
        const rows=byId('campaignRecipientRows');rows.replaceChildren();
        for(const recipient of data.recipients) {
            const row=document.createElement('tr');
            for(const text of [recipient.name,recipient.email,recipient.status,recipient.error||'—'])row.append(createTextElement('td',text));
            rows.append(row);
        }
        byId('campaignPage').textContent=`Page ${detailPage} of ${detailPages}`;
        byId('campaignPrevious').disabled=detailPage<=1;byId('campaignNext').disabled=detailPage>=detailPages;
    }
    startButton.addEventListener('click',()=>action(async()=>{
        if(!draftId)return;
        const result=await api('/'+draftId+'/start','POST');draftId=null;requestId=null;previewPanel.hidden=true;
        showEmailStatus(result.message||'Campaign started. You may close this page; sending continues in the background.','success');
        await refresh(true);
    }));
    byId('discardCampaignPreview').addEventListener('click',()=>{draftId=null;previewPanel.hidden=true;controls();});
    byId('refreshCampaigns').addEventListener('click',()=>action(()=>refresh(true)));
    byId('campaignAllowanceForm').addEventListener('submit',event=>{event.preventDefault();action(async()=>{
        await api('/allowance','POST',{remaining:Number(byId('campaignAllowanceRemaining').value),reset_date:byId('campaignAllowanceReset').value});
        showEmailStatus('Campaign allowance saved.','success');await refresh(true);
    });});
    byId('campaignPrevious').addEventListener('click',()=>action(()=>details(detailId,detailPage-1)));
    byId('campaignNext').addEventListener('click',()=>action(()=>details(detailId,detailPage+1)));
    template.addEventListener('change',()=>{
        const [subject,message]=presets[template.value];emailSubject.value=subject;
        emailMessage.value='Hare Krishna {{name}},\n\n'+message+'\n\nWith regards,\nGitanushilanam Team';controls();
    });
    [audience,emailSubject,emailMessage].forEach(e=>e.addEventListener('input',controls));
    document.addEventListener('email-selection-changed',controls);
    document.addEventListener('admin-session-ready',()=>{controls();if(isSuperAdmin)refresh(true).catch(e=>historyStatus.textContent=e.message);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden && isSuperAdmin)refresh().catch(e=>historyStatus.textContent=e.message);});
    window.emailCampaigns={preview};controls();
})();

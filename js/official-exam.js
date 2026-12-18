// Official exam UI. Timer/rendering behavior follows sample-quiz.js; practice is unchanged.
window.createOfficialExam = function createOfficialExam(post, onFinish, getName, exam, participant) {
    const dialog = document.createElement('dialog');
    dialog.className = 'practice';
    dialog.setAttribute('aria-labelledby', 'practiceTitle');
    document.body.append(dialog);
    const brand = `<div class="practice-brand" lang="en">
        <svg viewBox="0 0 44 38" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 32C17 27 10 26 5 26V11c7 0 13 2 17 7 4-5 10-7 17-7v15c-5 0-12 1-17 6V18"/>
            <path d="M1 16v14q12 0 21 5 9-5 21-5V16M22 2v7M13 4l3 6M31 4l-3 6M5 6l4 2M39 6l-4 2"/>
        </svg><span>Gitanushilanam 2026</span></div>`;
    const get = id => dialog.querySelector('#' + id);
    const api = (action, data = {}) => post('/api/exams/' + exam.id + '/' + action, data);
    const prefix = 'gita-official-draft:';
    const sessionKey = 'gita-exam-owner:' + participant + ':' + exam.id;
    let session, releaseLock, saveTimer, saveDue = 0, attemptedSlot = 0, pendingSave = false, settings;
    // The random attempt UUID is returned after login and is never put in localStorage.
    // Use it to seal this browser's recovery copy on shared school computers.
    const recoveryPrefix = 'gita-exam-recovery-v1:';
    const hex = bytes => [...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
    let recovery;
    function pruneRecovery() {
        try {
            for (let i=localStorage.length-1; i>=0; i--) {
                const name = localStorage.key(i);
                if (!name?.startsWith(recoveryPrefix)) continue;
                try {
                    if (JSON.parse(localStorage.getItem(name))?.expires > Date.now()) continue;
                } catch {}
                localStorage.removeItem(name);
            }
        } catch {} // Storage can be disabled. Keep the original tab fallback.
    }
    async function browserRecovery(id) {
        if (exam.id.startsWith('preview-')) return null;
        try {
            const encode = value => new TextEncoder().encode(value);
            const material = new Uint8Array(await crypto.subtle.digest('SHA-512', encode(recoveryPrefix + sessionKey + ':' + id)));
            const name = recoveryPrefix + hex(material.slice(0, 16));
            const key = await crypto.subtle.importKey('raw', material.slice(16, 48), 'AES-GCM', false, ['encrypt','decrypt']);
            let sequence = 0;
            return {
                async read() {
                    try {
                        const entry = JSON.parse(localStorage.getItem(name));
                        if (!entry || entry.expires <= Date.now()) return;
                        const unpack = value => Uint8Array.from(atob(value), c=>c.charCodeAt(0));
                        const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(entry.iv)},key,unpack(entry.data));
                        return JSON.parse(new TextDecoder().decode(bytes));
                    } catch {}
                },
                async write(owner, draft, ttl) {
                    const order = ++sequence;
                    try {
                        const iv = crypto.getRandomValues(new Uint8Array(12));
                        const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, encode(JSON.stringify({owner,draft})));
                        // A slow encryption must never undo a newer answer, logout or submission.
                        if (recovery !== this || order !== sequence) return;
                        const pack = bytes => btoa(String.fromCharCode(...bytes));
                        localStorage.setItem(name,JSON.stringify({expires:Date.now()+ttl+60000,iv:pack(iv),data:pack(new Uint8Array(bytes))}));
                    } catch {}
                },
                remove() {
                    sequence++;
                    try { localStorage.removeItem(name); } catch {}
                }
            };
        } catch { return null; }
    }
    function ownerSession(saved) {
        let value = saved?.owner;
        // Keep the original same-tab path for older pages and storage-restricted retries.
        if (!value) {
            try { value = sessionStorage.getItem(sessionKey); } catch {}
        }
        if (!/^[a-f0-9]{64}$/.test(value || '')) value = hex(crypto.getRandomValues(new Uint8Array(32)));
        try { sessionStorage.setItem(sessionKey,value); } catch {}
        return value;
    }
    function releaseTab() {
        recovery = null;
        releaseLock?.();
        releaseLock = null;
    }
    async function ownTab(version) {
        if (releaseLock) return;
        if (!navigator.locks) throw new Error('Please use a current browser that supports secure exam tabs.');
        await new Promise((resolve,reject)=>{
            navigator.locks.request(sessionKey,{ifAvailable:true},async lock=>{
                if (generation !== version) { resolve(); return; }
                if (!lock) { reject(new Error('This exam is already open in another tab. Return to that tab.')); return; }
                await new Promise(done=>{ releaseLock=done; resolve(); });
            }).catch(reject);
        });
    }
    let quiz = null, generation = 0, timer, openingTimer, language, issueId, previousAttemptId;
    const now = () => quiz.serverTime + Math.max(performance.now() - quiz.tick, Date.now() - quiz.localTime);
    const remaining = ms => {
        const seconds = Math.max(0, Math.ceil(ms / 1000));
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    };
    function remember() {
        // No email, token, name, question text or grading data. Reading the draft
        // requires the Worker to return this random attempt ID after login.
        const { id, answers, position, nextAt, deadline, revision, session_version, locked } = quiz;
        const draft = { answers, position, nextAt, deadline, revision, session_version, locked, updatedAt:Date.now() };
        try { sessionStorage.setItem(prefix + id, JSON.stringify(draft)); } catch {}
        recovery?.write(session, draft, Math.max(0,deadline-now()));
    }
    function forget(id) {
        try { sessionStorage.removeItem(prefix + id); } catch {}
    }
    function validAnswer(a, i) {
        const q = quiz.questions[i];
        if (q.tiles) return a === 0 || window.quizTiles.valid(a, q.tiles.length);
        return Number.isInteger(a) && a >= 0 && a < 2**q.options.length && (q.multiple || !(a & (a-1)));
    }
    function restore(browserDraft) {
        let draft;
        try { draft = JSON.parse(sessionStorage.getItem(prefix + quiz.id)); } catch {}
        if (browserDraft && (!draft || browserDraft.updatedAt > (draft.updatedAt || 0))) draft = browserDraft;
        try {
            if (!draft || draft.deadline !== quiz.deadline || draft.session_version !== quiz.session_version ||
                !Number.isSafeInteger(draft.revision) || draft.revision < quiz.revision || draft.position < quiz.position || !Array.isArray(draft.answers) ||
                draft.answers.length !== quiz.questions.length ||
                !draft.answers.every(validAnswer) ||
                !Number.isInteger(draft.position) || draft.position < 0 || draft.position >= quiz.questions.length ||
                !Number.isSafeInteger(draft.nextAt) || draft.nextAt > quiz.deadline ||
                draft.nextAt > now() + quiz.step + 1000) return;
            quiz.answers = draft.answers;
            quiz.position = draft.position;
            quiz.nextAt = draft.nextAt;
            quiz.revision = draft.revision;
            quiz.locked = Boolean(draft.locked);
        } catch {}
    }
    function reset(keepDraft = false) {
        generation++;
        clearTimeout(openingTimer);
        clearInterval(timer);
        clearTimeout(saveTimer);
        releaseTab();
        if (quiz && !keepDraft) forget(quiz.id);
        quiz = null;
        dialog.close();
        dialog.replaceChildren();
    }
    dialog.addEventListener('cancel', event => { if (quiz) event.preventDefault(); else reset(); });

    const languages = '<option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी · Hindi</option>';
    function languageChoice(id, disabled = false) {
        return `<label for="${id}">
            <span class="official-language-icon" aria-hidden="true">A<span lang="hi">अ</span></span>
            <span>Choose your language<span class="official-language-hindi" lang="hi">अपनी भाषा चुनें</span></span>
            </label><select id="${id}"${disabled ? ' disabled' : ''}>${languages}</select>`;
    }
    function instructionsCopy() {
        const hi=language==='hi', minutes=Math.round(settings.duration_ms/60000), seconds=Math.round(settings.step_ms/1000);
        return {
            welcome:name=>name ? (hi?'स्वागत है, ':'Welcome, ')+name+'!' : hi?'स्वागत है!':'Welcome!',
            heading:hi?'परीक्षा के निर्देश':'Exam instructions', start:hi?'परीक्षा शुरू करें':'Start exam',
            resume:hi?'परीक्षा जारी रखें':'Resume exam', close:hi?'बंद करें':'Close',
            body:hi ? `<div class="practice-facts"><span><b>20</b> प्रश्न</span><span><b>${seconds} सेकंड</b> प्रति प्रश्न</span><span><b>${minutes} मिनट</b> कुल समय</span></div>
                <ul><li>शेष जमा करने की अनुमति ऊपर दिखाई गई है। शुरू करते ही समय की गिनती शुरू होगी।</li>
                <li>Next दबाकर आगे बढ़ें। प्रश्न का समय समाप्त होने पर अगला प्रश्न अपने आप आएगा। पिछले प्रश्न पर लौटना संभव नहीं है।</li>
                <li>आगे बढ़ने पर केवल प्रश्न का टाइमर फिर शुरू होगा; कुल समय नहीं बढ़ेगा। पेज रिफ्रेश करने से समय नहीं बढ़ता।</li>
                <li>टाइल खींचें या टाइल चुनकर स्थान पर टैप करें। कीबोर्ड से Tab और Enter का उपयोग भी कर सकते हैं।</li>
                <li>हर पूरी तरह सही उत्तर का एक अंक है। गलत उत्तर पर अंक नहीं कटेंगे।</li>
                <li>आप जल्दी जमा कर सकते हैं। अंतिम प्रश्न या कुल समय समाप्त होने पर उत्तर अपने आप जमा होंगे।</li></ul>
                <p class="practice-privacy">यह टैब खुला रखें और इंटरनेट से जुड़े रहें। यदि टैब बंद हो जाए, तो उसी डिवाइस और उसी ब्राउज़र में फिर से लॉग इन करके “परीक्षा जारी रखें” चुनें। समय चलता रहेगा। उत्तर जमा होने की पुष्टि की प्रतीक्षा करें। परिणाम बाद में घोषित किए जाएँगे।</p>`
            : `<div class="practice-facts"><span><b>20</b> questions</span><span><b>${seconds} sec</b> per question</span><span><b>${minutes} min</b> total limit</span></div>
                <ul><li>Your submission allowance is shown above. The timer starts only when you choose Start exam.</li>
                <li>Choose Next to advance or skip. The next question appears automatically when its timer expires. No backward navigation or review.</li>
                <li>Next restarts only the question timer. It never deducts extra time from the overall timer. Refreshing does not restart either timer.</li>
                <li>Drag tiles, or tap a tile and its destination. Tab and Enter also work. Reset clears only the current arrangement.</li>
                <li>One point for each fully correct answer; no negative marking.</li>
                <li>Submit early if ready. The last question timing out or the overall timer reaching zero triggers submission.</li></ul>
                <p class="practice-privacy">Keep this tab open and stay connected. If it closes, log in again in the same browser on the same device and choose Resume exam. The timer keeps running. Wait for submission confirmation before closing this tab. Results will be announced later.</p>`
        };
    }
    function introFrame() {
        dialog.innerHTML = `<div class="practice-sheet practice-intro">
            ${brand}<p class="practice-label" lang="en">Official examination</p>
            <h2 id="practiceTitle" tabindex="-1" autofocus></h2>
            <div class="practice-medium official-language" lang="en">${languageChoice('practiceMedium', true)}</div>
            <div class="practice-heading"><h3 id="practiceHeading"></h3>
                <p id="practiceInfo" role="status">Checking your attempts…</p></div>
            <p id="practiceWindow" class="field-help"></p>
            <p id="practicePreviousSubmission" class="field-help" hidden></p><div id="practiceBody"></div>
            <div class="practice-actions"><button class="button secondary" id="practiceClose"></button>
            <button class="button" id="practiceStart" disabled></button></div></div>`;
        get('practiceClose').onclick = () => reset();
        settings ||= {duration_ms:1200000,step_ms:60000};
        showInstructions();
        if (!dialog.open) dialog.showModal();
        const heading = get('practiceTitle');
        heading.focus({ preventScroll: true });
        dialog.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        // Settle the opening position after modal layout without moving focus
        // away if the participant has already chosen another control.
        requestAnimationFrame(() => {
            if (dialog.open && get('practiceTitle') === heading && document.activeElement === heading) {
                dialog.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }
        });
    }
    function showInstructions(attempt, waiting = false) {
        const copy = instructionsCopy();
        const resume = attempt?.status === 'active';
        get('practiceTitle').parentElement.lang = language;
        get('practiceTitle').textContent = copy.welcome(getName());
        get('practiceHeading').textContent = copy.heading;
        get('practiceMedium').value = language;
        get('practiceBody').innerHTML = copy.body;
        const date = ms => new Intl.DateTimeFormat('en-IN', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(ms);
        get('practiceWindow').textContent = settings.local_preview ? (language === 'hi' ? 'परीक्षा अभी उपलब्ध है' : 'Available now')
            : settings.opens_at ? date(settings.opens_at) + ' to ' + date(settings.closes_at-1) + ' IST' : '';
        get('practiceStart').textContent = resume ? copy.resume : copy.start;
        get('practiceClose').textContent = copy.close;
        const previous = get('practicePreviousSubmission');
        previous.hidden = attempt?.status !== 'submitted';
        previous.textContent = previous.hidden ? '' : 'Your previous submission was received. Submissions remaining: ' + settings.remaining_submissions + '.';
        if (waiting) {
            get('practiceInfo').textContent = waiting;
            get('practiceInfo').classList.add('practice-opening');
        } else if (attempt !== undefined) {
            get('practiceInfo').textContent = resume ? 'Your exam is in progress. The timer is still running.' : 'Category: ' + exam.category + ' · Submissions remaining: ' + settings.remaining_submissions;
        }
    }
    async function open(selected = 'en') {
        clearTimeout(openingTimer);
        const version = ++generation;
        language = selected;
        introFrame();
        const start = get('practiceStart'), medium = get('practiceMedium');
        try {
            const data = await api('status');
            const { attempt, server_time } = data;
            if (version !== generation) return;
            pruneRecovery();
            settings = {...data.exam,remaining_submissions:data.remaining_submissions};
            previousAttemptId=data.can_start_new ? attempt?.id : undefined;
            // A completed paper does not mean the allowance is exhausted: the next
            // attempt may simply be waiting for the exam window to open again.
            const waitingForNextAttempt = attempt?.status === 'submitted' && data.remaining_submissions > 0 && data.unavailable;
            if (attempt && attempt.status !== 'active' && !data.can_start_new && !waitingForNextAttempt) {
                result(attempt, data.remaining_submissions < 1);
                return;
            }
            if (version !== generation) return;
            const waiting = data.unavailable;
            const resume = attempt?.status === 'active';
            if (resume) language = attempt.language;
            medium.disabled = Boolean(resume);
            medium.onchange = () => {
                language = medium.value;

                showInstructions(attempt, waiting);
            };
            showInstructions(attempt, waiting);
            if (waiting) {
                start.disabled = true;
                // An open instructions page rechecks the Worker at opening time, without starting an attempt.
                if (settings.opens_at > server_time) openingTimer = setTimeout(() => {
                    if (generation === version) return open(language);
                }, Math.min(2147483647, Math.max(100, settings.opens_at - server_time)));
                return;
            }
            issueId = resume ? attempt.id : crypto.randomUUID();
            start.onclick = () => begin(resume);
        } catch (error) {
            if (version !== generation) return;
            get('practiceInfo').textContent = error.message;
            start.textContent = 'Retry';
            start.onclick = () => open(selected);
        }
        start.disabled = false;
    }
    async function begin(resume) {
        const version = generation;
        const medium = get('practiceMedium'), wasDisabled = medium.disabled;
        get('practiceStart').disabled = get('practiceClose').disabled = medium.disabled = true;
        try {
            await ownTab(version);
            if (generation !== version) return;
            const store = await browserRecovery(issueId);
            const saved = await store?.read();
            if (generation !== version) return;
            recovery = store;
            session = ownerSession(saved);
            // Commit before sending Start. A lost response can still leave a live attempt.
            // Never overwrite a valid recovery copy with an unverified resume token.
            if (!resume) await store?.write(session, null, settings.duration_ms);
            if (generation !== version) return;
            const data = await api('start', { id: issueId, language, session, previous_attempt_id:previousAttemptId });
            if (generation !== version) return;
            const { attempt, questions } = data;
            if (attempt.status!=='active') { result(attempt); return; }
            quiz = { ...attempt, questions, answers: data.answers,
                step: data.step_ms, nextAt: attempt.next_at,
                serverTime: data.server_time, localTime: Date.now(), tick: performance.now(),
                submitting: false, locked: false };
            restore(saved?.draft);
            renderFrame();
            dialog.scrollTop = 0;
            showQuestion();
            timer = setInterval(tick, 250);
            if (quiz.locked) submit(); else tick();
            if (quiz && !quiz.locked) scheduleSave();
        } catch (error) {
            if (generation !== version) return;
            if (quiz) {
                reset(true);
                return open(language);
            }
            releaseTab();
            // The instructions might predate a start in a different, now closed tab.
            if (!resume && error.status === 409) return open(language);
            get('practiceInfo').textContent = error.message;
            medium.disabled = wasDisabled;
            get('practiceStart').disabled = get('practiceClose').disabled = false;
        }
    }
    function renderFrame() {
        dialog.innerHTML = `<div class="practice-exam">
            <header><div>${brand}<p class="practice-label" id="practiceStage"></p><strong id="practiceTitle"></strong></div>
              <div class="practice-timers"><span id="stepLabel">Question<b id="stepTime"></b></span><span><span id="totalLabel">Total left</span><b id="totalTime"></b></span></div>
            </header>
            <div class="practice-meter"><i id="stepMeter"></i></div>
            <div class="practice-scroll" id="practiceScroll">
              <p class="practice-kind" id="practiceKind"></p>
              <h3 tabindex="-1" id="practiceQuestion"></h3>
              <div id="practiceOptions" role="group" aria-labelledby="practiceQuestion" aria-describedby="practiceKind"></div>
            </div>
            <footer>
              <div id="practiceConfirm" hidden><strong id="practicePrompt"></strong>
                <button class="button secondary" id="practiceCancel">Keep working</button>
                <button class="button" id="practiceFinish">Confirm submission</button></div>
              <p id="practiceNotice" role="status"></p>
              <div class="practice-actions">
                <span id="practiceCount"></span>
                <button id="practiceSubmit" class="button secondary">Submit</button>
                <button id="practiceNext" class="button">Next →</button>
              </div>
            </footer></div>`;
        get('practiceNext').onclick = () => {
            const position = quiz.position;
            tick();
            if (!quiz || quiz.locked || position !== quiz.position) return;
            if (quiz.position === quiz.questions.length - 1) return;
            advance(now());
            showQuestion();
        };
        get('practiceSubmit').onclick = () => {
            if (quiz.locked) { submit(); return; }
            const empty = quiz.answers.filter(a => !answered(a)).length;
            get('practicePrompt').textContent = 'Submit now? ' + (empty ? empty + ' unanswered.' : 'All questions answered.');
            get('practiceConfirm').hidden = false;
            get('practiceNext').disabled = get('practiceSubmit').disabled = get('practiceScroll').inert = true;
            get('practiceCancel').focus();
        };
        get('practiceCancel').onclick = () => {
            get('practiceConfirm').hidden = true;
            get('practiceNext').disabled = get('practiceSubmit').disabled = get('practiceScroll').inert = false;
            get('practiceSubmit').focus();
        };
        get('practiceFinish').onclick = submit;
    }
    function advance(at) {
        quiz.position++;
        // Only the question clock restarts. The Worker fixes the overall deadline at Start.
        quiz.nextAt = Math.min(quiz.deadline, Math.floor(at + quiz.step));
    }
    function showQuestion() {
        const index = quiz.position, q = quiz.questions[index];
        get('practiceStage').textContent = exam.title + ' · ' + (quiz.language === 'hi' ? 'Hindi' : 'English');
        get('practiceTitle').textContent = 'Question ' + (index + 1) + ' of ' + quiz.questions.length;
        const kind = get('practiceKind');
        kind.lang = q.tiles ? quiz.language : 'en';
        kind.textContent = q.tiles ? window.quizTiles.label(quiz.language, q.kind)
            : q.multiple ? 'Multiple answers · Select all that apply' : 'Select one answer';
        const title = get('practiceQuestion'), group = get('practiceOptions');
        title.lang = group.lang = quiz.language;
        title.textContent = q.text;
        group.replaceChildren();
        if (q.tiles) {
            const attempt = quiz;
            window.quizTiles.mount(group, {...q,
                helpText: quiz.language==='hi' ? q.kind==='match'
                    ? 'हर पद का सही विकल्प से मिलान करें। टाइल खींचें या टाइल चुनकर उसके स्थान पर टैप करें।'
                    : 'सभी टाइलों को सही क्रम में रखें। टाइल खींचें या टाइल चुनकर उसके क्रमांक पर टैप करें।'
                    : q.kind==='match' ? 'Match every item with its corresponding tile. Drag, or tap a tile and its destination.'
                    : 'Arrange all tiles in order. Drag, or tap a tile and a numbered slot.',
                termsLabel: quiz.language==='hi'?'स्तंभ A':'Column A',
                tilesLabel: q.kind==='match' ? quiz.language==='hi'?'स्तंभ B':'Column B' : undefined
            }, quiz.language, quiz.answers[index], answer => {
                if (quiz !== attempt || quiz.locked || quiz.position !== index || get('practiceScroll').inert) return false;
                if (now() >= quiz.nextAt) { tick(); return false; }
                quiz.answers[index] = answer;
                updateCount();
                remember();
                return true;
            });
        } else q.options.forEach((option, i) => {
            const label = document.createElement('label'), input = document.createElement('input');
            input.type = q.multiple ? 'checkbox' : 'radio';
            input.name = 'practice-choice';
            input.checked = Boolean(quiz.answers[index] & (1 << i));
            input.onchange = () => {
                if (quiz.locked || quiz.position !== index) return;
                if (now() >= quiz.nextAt) { tick(); return; }
                quiz.answers[index] = q.multiple ? quiz.answers[index] ^ (1 << i) : (1 << i);
                updateCount();
                remember();
            };
            const letter = document.createElement('b');
            letter.textContent = 'ABCD'[i];
            label.append(input, letter, document.createTextNode(option));
            group.append(label);
        });
        const last = index === quiz.questions.length - 1;
        get('practiceNext').hidden = last;
        get('practiceSubmit').classList.toggle('secondary', !last);
        updateCount();
        remember();
        get('practiceScroll').scrollTop = 0;
        if (get('practiceConfirm').hidden) title.focus({ preventScroll: true });
        paintTime();
    }
    function updateCount() {
        get('practiceCount').textContent = quiz.answers.filter(answered).length + ' / ' + quiz.questions.length + ' answered';
    }
    function paintTime() {
        const time = now();
        const step = quiz.nextAt - time;
        get('totalTime').textContent = remaining(quiz.deadline - time);
        get('stepTime').textContent = remaining(step);
        get('stepMeter').style.width = Math.max(0, Math.min(100, 100 * step / quiz.step)) + '%';
    }
    function tick() {
        if (!quiz || quiz.locked) return;
        const time = now();
        if (time >= quiz.deadline) { submit(); return; }
        const before = quiz.position;
        // Use the elapsed deadlines when a sleeping device or background tab wakes up.
        while (time >= quiz.nextAt) {
            if (quiz.position === quiz.questions.length - 1) { submit(); return; }
            advance(quiz.nextAt);
        }
        if (before !== quiz.position) showQuestion();
        else paintTime();
    }
    function answered(a) { return Array.isArray(a) ? a.some(Boolean) : Boolean(a); }
    function payload() {
        quiz.revision++;
        remember();
        return {id:quiz.id, session, session_version:quiz.session_version, attempt_no:quiz.attempt_no,
            revision:quiz.revision, answers:quiz.answers.map(a=>Array.isArray(a)?a.slice():a), position:quiz.position, next_at:quiz.nextAt};
    }
    function scheduleSave() {
        clearTimeout(saveTimer);
        if (!quiz || quiz.locked) return;
        const elapsed=Math.max(0,now()-quiz.started_at);
        const slot=Math.floor(elapsed/300000), savedSlot=quiz.saved_at?Math.floor((quiz.saved_at-quiz.started_at)/300000):0;
        // Retry a checkpoint missed during refresh once, without adding near-end saves.
        saveDue=slot>savedSlot && slot>attemptedSlot ? now() : quiz.started_at+(slot+1)*300000;
        if (saveDue>=quiz.deadline) return;
        saveTimer=setTimeout(checkpoint,Math.max(50,saveDue-now()));
    }
    async function checkpoint() {
        tick();
        if (!quiz || quiz.locked || pendingSave) return;
        const current=quiz;
        pendingSave=true;
        attemptedSlot=Math.floor((now()-quiz.started_at)/300000);
        try {
            const data=await api('save',payload());
            if (quiz!==current || current.locked) return;
            if (data.attempt.status==='submitted') { result(data.attempt); return; }
            current.saved_at=data.attempt.saved_at;
            current.deadline=data.attempt.deadline;
            remember();
            get('practiceNotice').textContent='Progress saved at '+new Date(data.attempt.saved_at).toLocaleTimeString()+'.';
        } catch(error) {
            if (quiz===current && !current.locked) get('practiceNotice').textContent='Recovery save not confirmed. Your answers remain in this tab. Stay connected for submission.';
        } finally { pendingSave=false; if(quiz===current && !current.locked) scheduleSave(); }
    }
    async function submit() {
        const current=quiz;
        if(!current || current.submitting) return;
        current.submitting=current.locked=true;
        remember();
        clearInterval(timer); clearTimeout(saveTimer);
        paintTime();
        get('practiceConfirm').hidden=true;
        get('practiceNext').disabled=get('practiceSubmit').disabled=get('practiceScroll').inert=true;
        get('practiceNotice').textContent='Submitting your answers…';
        try {
            const data=await api('submit',payload());
            if(quiz===current) result(data.attempt);
        } catch(error) {
            if(quiz!==current) return;
            current.submitting=false;
            if(error.status===410 && error.data?.attempt) { result(error.data.attempt); return; }
            get('practiceNotice').textContent=error.message+' Your submission is not confirmed. Retry in this tab.';
            get('practiceSubmit').textContent='Retry submit';
            get('practiceSubmit').disabled=false;
        }
    }
    function result(attempt, exhausted = false) {
        forget(attempt.id);
        if (recovery) recovery.remove();
        else browserRecovery(attempt.id).then(store=>store?.remove());
        try { sessionStorage.removeItem(sessionKey); } catch {}
        quiz=null;
        clearInterval(timer); clearTimeout(saveTimer);
        releaseTab();
        onFinish();
        dialog.innerHTML=`<div class="practice-sheet practice-result">${brand}
            <p class="practice-label">Official examination</p><h2 id="practiceTitle"></h2>
            <p id="examResultMessage"></p>
            <div class="practice-actions"><button class="button secondary" id="practiceClose">Close</button></div></div>`;
        get('practiceTitle').textContent=attempt.status==='submitted'?'Submission received':'Attempt incomplete';
        get('examResultMessage').textContent=attempt.status==='submitted'
            ? typeof attempt.result==='object' && attempt.result ? 'Published score: '+attempt.result.score+' / '+attempt.result.maximum
                : 'Your answers have been received. Results will be published later.'
            : 'The exam time has ended. Your last confirmed server save is retained for organizer review. A new attempt is not available.';
        if (attempt.status === 'submitted' && exhausted) get('examResultMessage').textContent += ' No submissions remaining.';
        get('practiceClose').onclick=()=>reset();
        get('practiceClose').focus();
    }
    function attach(card) {
        const choices = document.createElement('div');
        choices.className = 'practice-launch official-launch';
        choices.innerHTML = `<div class="official-language" lang="en">${languageChoice('practiceLanguage')}</div>
            <button type="button" class="button" id="openOfficialExam">Open exam →</button>`;
        choices.querySelector('button').onclick = () => open(choices.querySelector('select').value);
        card.append(choices);
    }
    document.addEventListener('visibilitychange', tick);
    return { attach, open, reset, running: () => Boolean(quiz) };
};

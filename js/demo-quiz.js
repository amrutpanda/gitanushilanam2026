// Keep the quiz inside the authenticated page. School bearer tokens never leave its memory.
window.createDemoQuiz = function createDemoQuiz(post, onFinish) {
    const dialog = document.createElement('dialog');
    dialog.className = 'practice';
    dialog.setAttribute('aria-labelledby', 'practiceTitle');
    document.body.append(dialog);
    const brand = `<div class="practice-brand">
        <svg viewBox="0 0 44 38" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 32C17 27 10 26 5 26V11c7 0 13 2 17 7 4-5 10-7 17-7v15c-5 0-12 1-17 6V18"/>
            <path d="M1 16v14q12 0 21 5 9-5 21-5V16M22 2v7M13 4l3 6M31 4l-3 6M5 6l4 2M39 6l-4 2"/>
        </svg><span>Gitanushilanam 2026</span></div>`;
    const get = id => dialog.querySelector('#' + id);
    const api = (action, data = {}) => post('/api/quiz/demo/' + action, data);
    const prefix = 'gita-demo-draft:';
    let quiz = null, generation = 0, timer, language, issueId;
    const now = () => quiz.serverTime + Math.max(performance.now() - quiz.tick, Date.now() - quiz.localTime);
    const remaining = ms => {
        const seconds = Math.max(0, Math.ceil(ms / 1000));
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    };
    function remember() {
        // No email, token, name, question text or grading data. Reading the draft
        // requires the Worker to return this random attempt ID after login.
        const { id, answers, position, nextAt, deadline, current } = quiz;
        try { sessionStorage.setItem(prefix + id, JSON.stringify({ answers, position, nextAt, deadline, current })); } catch {}
    }
    function forget(id) {
        try { sessionStorage.removeItem(prefix + id); } catch {}
    }
    function restore() {
        try {
            const draft = JSON.parse(sessionStorage.getItem(prefix + quiz.id));
            if (!draft || draft.deadline !== quiz.deadline || !Array.isArray(draft.answers) ||
                draft.answers.length !== quiz.questions.length ||
                !draft.answers.every((a,i) => Number.isInteger(a) && a >= 0 && a <= 15 &&
                    (quiz.questions[i].multiple || !(a & (a-1)))) ||
                !Number.isInteger(draft.position) || draft.position < quiz.position || draft.position > quiz.questions.length ||
                !Number.isInteger(draft.current) || draft.current < 0 || draft.current >= quiz.questions.length ||
                !Number.isSafeInteger(draft.nextAt) || draft.nextAt > now() + quiz.step + 1000) return;
            quiz.answers = draft.answers;
            quiz.position = draft.position;
            quiz.current = draft.position === quiz.questions.length ? draft.current : draft.position;
            quiz.nextAt = draft.nextAt;
        } catch {}
    }
    function reset(keepDraft = false) {
        generation++;
        clearInterval(timer);
        if (quiz && !keepDraft) forget(quiz.id);
        quiz = null;
        dialog.close();
        dialog.replaceChildren();
    }
    dialog.addEventListener('cancel', event => { if (quiz) event.preventDefault(); else reset(); });

    function introFrame() {
        dialog.innerHTML = `<div class="practice-sheet">
            ${brand}<p class="practice-label">Bhagavad Gita Quiz · Practice</p>
            <h2 id="practiceTitle">Before you begin</h2>
            <p id="practiceInfo" role="status">Checking your attempts…</p>
            <div id="practiceBody"></div>
            <div class="practice-actions"><button class="button secondary" id="practiceClose">Close</button>
            <button class="button" id="practiceStart" disabled>Start quiz</button></div></div>`;
        get('practiceClose').onclick = () => reset();
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
    }
    async function open(selected) {
        const version = ++generation;
        language = selected;
        introFrame();
        const start = get('practiceStart');
        try {
            const { attempt } = await api('status');
            if (version !== generation) return;
            const resume = attempt && !attempt.finished;
            issueId = resume ? attempt.id : crypto.randomUUID();
            if (resume) language = attempt.language;
            const medium = language === 'hi' ? 'Hindi' : 'English';
            get('practiceInfo').textContent = resume
                ? medium + ' · Attempt ' + attempt.attempt_no + ' is in progress. The timer is still running.'
                : medium + ' · ' + (attempt ? 'Last score ' + attempt.score + '/15 · Attempts ' + attempt.attempt_no : 'First attempt');
            if (attempt?.finished) forget(attempt.id);
            get('practiceBody').innerHTML = `
                <p>Practice as often as you like. Your demo score has no effect on the actual competition.</p>
                <div class="practice-facts"><span><b>15</b> questions</span><span><b>1 min</b> per question</span><span><b>5 min</b> extra review</span></div>
                <ul>
                <li>Choose an answer and press Next, or wait for the timer to advance. You can skip a question.</li>
                <li>When marked “Select all that apply”, choose every correct option. Only a fully correct answer earns one point. There is no negative marking.</li>
                <li>After question 15, revisit any question. Time saved by moving ahead is added to your review time.</li>
                <li>Submit early or let the quiz submit at 20 minutes. Keep this tab open and stay connected. A backup is saved at 10 minutes.</li>
                </ul>`;
            start.textContent = resume ? 'Resume quiz' : 'Start quiz';
            start.onclick = begin;
        } catch (error) {
            if (version !== generation) return;
            get('practiceInfo').textContent = error.message;
            start.textContent = 'Retry';
            start.onclick = () => open(selected);
        }
        start.disabled = false;
    }
    async function begin() {
        const version = generation;
        get('practiceStart').disabled = get('practiceClose').disabled = true;
        try {
            const data = await api('start', { id: issueId, language });
            if (generation !== version) return;
            if (data.attempt.finished) return result(data.attempt);
            const { attempt, questions } = data;
            quiz = { ...attempt, questions, answers: data.answers, position: data.position,
                current: data.position === questions.length ? 0 : data.position,
                step: data.step_ms, nextAt: data.next_at, checkpoint: data.checkpoint_at,
                saved: Boolean(data.saved_at), serverTime: data.server_time, localTime: Date.now(),
                tick: performance.now(), saving: false, retryAt: 0, submitting: false, locked: false };
            restore();
            renderFrame();
            showQuestion();
            timer = setInterval(tick, 250);
            tick();
        } catch (error) {
            if (generation !== version) return;
            get('practiceInfo').textContent = error.message;
            get('practiceStart').disabled = get('practiceClose').disabled = false;
        }
    }
    function renderFrame() {
        dialog.innerHTML = `<div class="practice-exam">
            <header><div>${brand}<p class="practice-label" id="practiceStage"></p><strong id="practiceTitle"></strong></div>
              <div class="practice-timers"><span id="stepLabel">Question<b id="stepTime"></b></span><span>Total left<b id="totalTime"></b></span></div>
            </header>
            <div class="practice-meter"><i id="stepMeter"></i></div>
            <div class="practice-scroll" id="practiceScroll">
              <nav id="practiceMap" aria-label="Review questions" hidden></nav>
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
            if (reviewing()) quiz.current = (quiz.current + 1) % quiz.questions.length;
            else advance(now());
            showQuestion();
        };
        get('practiceSubmit').onclick = () => {
            if (quiz.locked) { submit(); return; }
            const empty = quiz.answers.filter(a => !a).length;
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
    function reviewing() { return quiz.position === quiz.questions.length; }
    function advance(at) {
        quiz.position++;
        if (reviewing()) {
            quiz.current = Math.max(0, quiz.answers.indexOf(0));
            quiz.nextAt = Math.floor(at);
        } else {
            quiz.current = quiz.position;
            quiz.nextAt = Math.floor(at + quiz.step);
        }
    }
    function showQuestion() {
        const index = quiz.current, q = quiz.questions[index], review = reviewing();
        get('practiceStage').textContent = review ? 'Demo quiz · Review' : 'Demo quiz · ' + (quiz.language === 'hi' ? 'Hindi' : 'English');
        get('practiceTitle').textContent = 'Question ' + (index + 1) + ' of ' + quiz.questions.length;
        get('practiceKind').textContent = q.multiple ? 'Multiple answers · Select all that apply' : 'Select one answer';
        const title = get('practiceQuestion'), group = get('practiceOptions');
        title.lang = group.lang = quiz.language;
        title.textContent = q.text;
        group.replaceChildren();
        q.options.forEach((option, i) => {
            const label = document.createElement('label'), input = document.createElement('input');
            input.type = q.multiple ? 'checkbox' : 'radio';
            input.name = 'practice-choice';
            input.checked = Boolean(quiz.answers[index] & (1 << i));
            input.onchange = () => {
                if (quiz.locked || quiz.current !== index) return;
                if (now() >= (reviewing() ? quiz.deadline : quiz.nextAt)) { tick(); return; }
                quiz.answers[index] = q.multiple ? quiz.answers[index] ^ (1 << i) : (1 << i);
                updateCount();
                remember();
            };
            const letter = document.createElement('b');
            letter.textContent = 'ABCD'[i];
            label.append(input, letter, document.createTextNode(option));
            group.append(label);
        });
        get('practiceMap').hidden = !review;
        get('stepLabel').hidden = review;
        get('practiceNext').textContent = !review && index === quiz.questions.length - 1 ? 'Next · Review' : 'Next →';
        updateCount();
        remember();
        get('practiceScroll').scrollTop = 0;
        if (get('practiceConfirm').hidden) title.focus({ preventScroll: true });
        paintTime();
    }
    function updateCount() {
        get('practiceCount').textContent = quiz.answers.filter(Boolean).length + ' / ' + quiz.questions.length + ' answered';
        if (!reviewing()) return;
        const map = get('practiceMap');
        map.replaceChildren();
        quiz.answers.forEach((mask, i) => {
            const button = document.createElement('button');
            button.textContent = String(i + 1);
            button.className = mask ? 'answered' : '';
            button.setAttribute('aria-label', 'Question ' + (i + 1) + (mask ? ', answered' : ', unanswered'));
            if (i === quiz.current) button.setAttribute('aria-current', 'step');
            button.onclick = () => { quiz.current = i; showQuestion(); };
            map.append(button);
        });
    }
    function paintTime() {
        const left = quiz.deadline - now();
        const step = quiz.nextAt - now();
        get('totalTime').textContent = remaining(left);
        get('stepTime').textContent = remaining(step);
        get('stepMeter').style.width = Math.max(0, Math.min(100, 100 * (reviewing() ? left / (quiz.deadline - quiz.nextAt) : step / quiz.step))) + '%';
    }
    function tick() {
        if (!quiz || quiz.locked) return;
        const time = now();
        if (time >= quiz.deadline) { submit(); return; }
        const before = quiz.position;
        // Catch up after a sleeping device or a backgrounded tab.
        while (!reviewing() && time >= quiz.nextAt) advance(quiz.nextAt);
        if (before !== quiz.position) showQuestion();
        else paintTime();
        if (!quiz.saved && !quiz.saving && time >= Math.max(quiz.checkpoint, quiz.retryAt)) checkpoint();
    }
    async function checkpoint() {
        const current = quiz;
        current.saving = true;
        try {
            const data = await api('checkpoint', { id: current.id, answers: current.answers,
                position: current.position, next_at: current.nextAt });
            if (quiz !== current || current.locked) return;
            if (data.attempt.finished) return result(data.attempt);
            quiz.saved = true;
            get('practiceNotice').textContent = '10-minute backup saved.';
        } catch {
            if (quiz !== current || current.locked) return;
            current.retryAt = now() + 15_000;
            get('practiceNotice').textContent = 'Backup delayed. Keep this tab open while we retry.';
        } finally { current.saving = false; }
    }
    async function submit() {
        const current = quiz;
        if (!current || current.submitting) return;
        current.submitting = current.locked = true;
        clearInterval(timer);
        paintTime();
        get('practiceConfirm').hidden = true;
        get('practiceNext').disabled = get('practiceSubmit').disabled = get('practiceScroll').inert = true;
        get('practiceNotice').textContent = 'Submitting your answers…';
        try {
            const data = await api('submit', {id: current.id, answers: current.answers});
            if (quiz === current) result(data.attempt);
        } catch {
            if (quiz !== current) return;
            current.submitting = false;
            onFinish();
            get('practiceNotice').textContent = 'Submission not confirmed. Reconnect and retry. After time runs out, only the last server backup may be available.';
            get('practiceSubmit').textContent = 'Retry submit';
            get('practiceSubmit').disabled = false;
        }
    }
    function result(attempt) {
        forget(attempt.id);
        quiz = null;
        clearInterval(timer);
        onFinish();
        dialog.innerHTML = `<div class="practice-sheet practice-result">
            ${brand}<p class="practice-label">Demo quiz · Attempt ${attempt.attempt_no}</p>
            <h2 id="practiceTitle">Practice complete</h2>
            <p class="practice-score">${attempt.score}<span> / ${attempt.total}</span></p>
            <div class="practice-facts"><span><b>${attempt.score}</b> Correct</span>
                <span><b>${attempt.incorrect}</b> Incorrect</span><span><b>${attempt.unanswered}</b> Unanswered</span></div>
            <p>This score does not affect your competition result.</p>
            <div class="practice-actions"><button class="button secondary" id="practiceClose">Close</button>
                <button class="button" id="practiceAgain">Practice again</button></div></div>`;
        get('practiceClose').onclick = () => reset();
        get('practiceAgain').onclick = () => open(attempt.language);
        get('practiceAgain').focus();
    }
    function attach(card) {
        const choices = document.createElement('div');
        choices.className = 'practice-launch';
        choices.innerHTML = `<label for="practiceLanguage">Question language</label>
            <select id="practiceLanguage"><option value="en">English</option><option value="hi">Hindi · हिन्दी</option></select>
            <button type="button" class="button" id="openDemoQuiz">Demo Quiz →</button>`;
        choices.querySelector('button').onclick = () => open(choices.querySelector('select').value);
        card.append(choices);
    }
    document.addEventListener('visibilitychange', tick);
    return { attach, reset, running: () => Boolean(quiz && (!quiz.locked || quiz.submitting)) };
};

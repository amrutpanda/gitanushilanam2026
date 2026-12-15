// Keep the quiz inside the authenticated page. School bearer tokens never leave its memory.
window.createSampleQuiz = function createSampleQuiz(post, onFinish, getName) {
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
    const api = (action, data = {}) => post('/api/quiz/sample/' + action, data);
    const prefix = 'gita-sample-draft:';
    let quiz = null, generation = 0, timer, language, issueId, previous;
    const now = () => quiz.serverTime + Math.max(performance.now() - quiz.tick, Date.now() - quiz.localTime);
    const remaining = ms => {
        const seconds = Math.max(0, Math.ceil(ms / 1000));
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    };
    function remember() {
        // No email, token, name, question text or grading data. Reading the draft
        // requires the Worker to return this random attempt ID after login.
        const { id, answers, position, nextAt, current } = quiz;
        try { sessionStorage.setItem(prefix + id, JSON.stringify({ answers, position, nextAt, deadline: quiz.originalDeadline, current })); } catch {}
    }
    function forget(id) {
        try { sessionStorage.removeItem(prefix + id); } catch {}
    }
    function restore() {
        try {
            const draft = JSON.parse(sessionStorage.getItem(prefix + quiz.id));
            if (!draft || draft.deadline !== quiz.originalDeadline || !Array.isArray(draft.answers) ||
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

    const languages = '<option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी · Hindi</option>';
    const instructions = {
        en: {
            welcome: name => name ? 'Welcome, ' + name + '!' : 'Welcome!',
            heading: 'Quiz instructions',
            first: 'First attempt', previous: count => 'Previous attempts · ' + count,
            active: number => 'Attempt ' + number + ' is in progress. The timer is still running.',
            start: 'Start quiz', resume: 'Resume quiz', close: 'Close',
            body: `<p>Practice as often as you like. Your score won’t affect the competition.</p>
                <div class="practice-facts"><span><b>15</b> questions</span><span><b>1 min</b> per question</span><span><b>5 min</b> for review</span></div>
                <ul>
                    <li>Select <strong>Next</strong> to move on or skip. Each question advances automatically after one minute.</li>
                    <li>Select all correct options for multiple-answer questions. Only fully correct answers earn a point. There is no negative marking.</li>
                    <li>After question 15, you have five minutes to check and change any answer, even if you finish early.</li>
                    <li>Select <strong>Submit</strong> at any time. The quiz submits automatically when review ends. Keep this tab open and stay connected.</li>
                </ul>
                <p class="practice-privacy">Answers are sent only on submission. Your score appears once. Only your attempt count is saved.</p>`
        },
        hi: {
            welcome: name => name ? 'स्वागत है, ' + name + '!' : 'आपका स्वागत है!',
            heading: 'प्रश्नोत्तरी के निर्देश',
            first: 'पहला प्रयास', previous: count => 'अब तक के प्रयास · ' + count,
            active: number => 'प्रयास ' + number + ' जारी है। समय की गिनती चल रही है।',
            start: 'शुरू करें', resume: 'जारी रखें', close: 'बंद करें',
            body: `<p>जितनी बार चाहें अभ्यास करें। इन अंकों का प्रतियोगिता के परिणाम पर कोई असर नहीं पड़ेगा।</p>
                <div class="practice-facts"><span><b>15</b> प्रश्न</span><span><b>1 मिनट</b> प्रति प्रश्न</span><span><b>5 मिनट</b> समीक्षा के लिए</span></div>
                <ul>
                    <li>आगे बढ़ने या प्रश्न छोड़ने के लिए <strong lang="en">Next</strong> दबाएँ। एक मिनट बाद अगला प्रश्न अपने आप आएगा।</li>
                    <li>यदि किसी प्रश्न के एक से अधिक उत्तर सही हैं, तो सभी सही विकल्प चुनें। पूरी तरह सही उत्तर पर एक अंक मिलेगा। गलत उत्तर पर अंक नहीं कटेंगे।</li>
                    <li>प्रश्न 15 के बाद उत्तर जाँचने और बदलने के लिए पाँच मिनट मिलेंगे। जल्दी पूरा करने पर भी यह समय नहीं बढ़ेगा।</li>
                    <li>उत्तर जमा करने के लिए कभी भी <strong lang="en">Submit</strong> दबाएँ। समीक्षा का समय समाप्त होते ही उत्तर अपने आप जमा हो जाएँगे। यह टैब खुला रखें और इंटरनेट से जुड़े रहें।</li>
                </ul>
                <p class="practice-privacy">उत्तर जमा करते समय ही भेजे जाते हैं। अंक एक बार दिखेंगे। केवल प्रयासों की संख्या दर्ज होगी।</p>`
        }
    };
    function introFrame() {
        dialog.innerHTML = `<div class="practice-sheet practice-intro">
            ${brand}<p class="practice-label" lang="en">Bhagavad Gita Sample Quiz</p>
            <h2 id="practiceTitle" tabindex="-1"></h2>
            <div class="practice-medium" lang="en">
                <label for="practiceMedium">Quiz language · <span lang="hi">भाषा चुनें</span></label>
                <select id="practiceMedium" disabled>${languages}</select>
            </div>
            <div class="practice-heading"><h3 id="practiceHeading"></h3>
                <p id="practiceInfo" role="status">Checking your attempts…</p></div>
            <div id="practiceBody"></div>
            <div class="practice-actions"><button class="button secondary" id="practiceClose"></button>
            <button class="button" id="practiceStart" disabled></button></div></div>`;
        get('practiceClose').onclick = () => reset();
        showInstructions();
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
        get('practiceTitle').focus({ preventScroll: true });
    }
    function showInstructions(attempt) {
        const copy = instructions[language];
        const resume = attempt && !attempt.finished;
        get('practiceTitle').parentElement.lang = language;
        get('practiceTitle').textContent = copy.welcome(getName());
        get('practiceHeading').textContent = copy.heading;
        get('practiceMedium').value = language;
        get('practiceBody').innerHTML = copy.body;
        get('practiceStart').textContent = resume ? copy.resume : copy.start;
        get('practiceClose').textContent = copy.close;
        if (attempt !== undefined) {
            get('practiceInfo').textContent = resume ? copy.active(attempt.attempt_no)
                : attempt ? copy.previous(attempt.attempt_no) : copy.first;
        }
    }
    async function open(selected = 'en') {
        const version = ++generation;
        language = selected;
        introFrame();
        const start = get('practiceStart'), medium = get('practiceMedium');
        try {
            const { attempt } = await api('status');
            if (version !== generation) return;
            const resume = attempt && !attempt.finished;
            previous = resume ? attempt.attempt_no - 1 : attempt?.attempt_no ?? 0;
            issueId = resume ? attempt.id : crypto.randomUUID();
            if (resume) language = attempt.language;
            medium.disabled = Boolean(resume);
            medium.onchange = () => {
                language = medium.value;
                document.getElementById('practiceLanguage').value = language;
                showInstructions(attempt);
            };
            showInstructions(attempt);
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
        const medium = get('practiceMedium'), wasDisabled = medium.disabled;
        get('practiceStart').disabled = get('practiceClose').disabled = medium.disabled = true;
        try {
            const data = await api('start', { id: issueId, language, previous });
            if (generation !== version) return;
            const { attempt, questions } = data;
            quiz = { ...attempt, questions, answers: Array(questions.length).fill(0), position: 0, current: 0,
                step: data.step_ms, nextAt: data.started_at + data.step_ms, reviewMs: data.review_ms,
                originalDeadline: data.started_at + questions.length * data.step_ms + data.review_ms,
                serverTime: data.server_time, localTime: Date.now(), tick: performance.now(),
                submitting: false, locked: false };
            restore();
            if (quiz.deadline < quiz.originalDeadline) {
                // A different tab may already have entered review.
                quiz.position = questions.length;
                quiz.nextAt = quiz.deadline - quiz.reviewMs;
            } else if (reviewing()) {
                startReview(quiz.nextAt);
            }
            renderFrame();
            dialog.scrollTop = 0;
            showQuestion();
            timer = setInterval(tick, 250);
            tick();
        } catch (error) {
            if (generation !== version) return;
            get('practiceInfo').textContent = error.message;
            medium.disabled = wasDisabled;
            get('practiceStart').disabled = get('practiceClose').disabled = false;
        }
    }
    function renderFrame() {
        dialog.innerHTML = `<div class="practice-exam">
            <header><div>${brand}<p class="practice-label" id="practiceStage"></p><strong id="practiceTitle"></strong></div>
              <div class="practice-timers"><span id="stepLabel">Question<b id="stepTime"></b></span><span><span id="totalLabel">Max left</span><b id="totalTime"></b></span></div>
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
            startReview(at);
        } else {
            quiz.current = quiz.position;
            quiz.nextAt = Math.floor(at + quiz.step);
        }
    }
    function startReview(at) {
        quiz.nextAt = Math.floor(at);
        quiz.deadline = Math.min(quiz.deadline, quiz.nextAt + quiz.reviewMs);
        if (quiz.deadline < quiz.originalDeadline && now() < quiz.deadline) syncReview();
    }
    async function syncReview() {
        const current = quiz;
        if (!current || current.locked || current.syncing || !reviewing()) return;
        current.syncing = true;
        try {
            // No selections are sent until submission. The Worker can only shorten the window.
            const { attempt } = await api('review', { id: current.id, at: current.nextAt });
            if (quiz !== current || current.locked) return;
            current.deadline = Math.min(current.deadline, attempt.deadline);
            current.retryReview = false;
            get('practiceNotice').textContent = '';
            tick();
        } catch {
            if (quiz !== current || current.locked) return;
            current.retryReview = true;
            get('practiceNotice').textContent = 'Review timer is running. Stay connected to submit your answers.';
        } finally { current.syncing = false; }
    }
    window.addEventListener('online', () => { if (quiz?.retryReview) syncReview(); });
    function showQuestion() {
        const index = quiz.current, q = quiz.questions[index], review = reviewing();
        get('practiceStage').textContent = review ? 'Sample Quiz · Review' : 'Sample Quiz · ' + (quiz.language === 'hi' ? 'Hindi' : 'English');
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
        get('totalLabel').textContent = review ? 'Review left' : 'Max left';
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
        const time = now();
        const left = reviewing() ? quiz.deadline - time :
            quiz.nextAt - time + (quiz.questions.length - quiz.position - 1) * quiz.step + quiz.reviewMs;
        const step = quiz.nextAt - time;
        get('totalTime').textContent = remaining(left);
        get('stepTime').textContent = remaining(step);
        get('stepMeter').style.width = Math.max(0, Math.min(100, 100 * (reviewing() ? left / quiz.reviewMs : step / quiz.step))) + '%';
    }
    function tick() {
        if (!quiz || quiz.locked) return;
        const time = now();
        if (time >= quiz.deadline) { submit(); return; }
        const before = quiz.position;
        // Catch up after a sleeping device or a backgrounded tab.
        while (!reviewing() && time >= quiz.nextAt) advance(quiz.nextAt);
        if (time >= quiz.deadline) { submit(); return; }
        if (before !== quiz.position) showQuestion();
        else paintTime();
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
        } catch (error) {
            if (quiz !== current) return;
            if (error.status === 404) {
                reset();
                onFinish();
                window.alert('This attempt has closed. Scores are shown once and cannot be retrieved.');
                return;
            }
            current.submitting = false;
            onFinish();
            get('practiceNotice').textContent = 'Submission not confirmed. Reconnect and retry before time runs out.';
            get('practiceSubmit').textContent = 'Retry submit';
            get('practiceSubmit').disabled = false;
        }
    }
    function result(attempt) {
        forget(quiz.id);
        quiz = null;
        clearInterval(timer);
        onFinish();
        dialog.innerHTML = `<div class="practice-sheet practice-result">
            ${brand}<p class="practice-label">Sample Quiz · Attempt ${attempt.attempt_no}</p>
            <h2 id="practiceTitle">Practice complete</h2>
            <p class="practice-score">${attempt.score}<span> / ${attempt.total}</span></p>
            <div class="practice-facts"><span><b>${attempt.score}</b> Correct</span>
                <span><b>${attempt.incorrect}</b> Incorrect</span><span><b>${attempt.unanswered}</b> Unanswered</span></div>
            <p>This score is shown once and does not affect your competition result.</p>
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
            <select id="practiceLanguage">${languages}</select>
            <button type="button" class="button" id="openSampleQuiz">Sample Quiz →</button>`;
        choices.querySelector('button').onclick = () => open(choices.querySelector('select').value);
        card.append(choices);
    }
    document.addEventListener('visibilitychange', tick);
    return { attach, open, reset, running: () => Boolean(quiz && (!quiz.locked || quiz.submitting)) };
};

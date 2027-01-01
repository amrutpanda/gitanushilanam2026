(() => {
    const $ = id => document.getElementById(id), active = document.body.dataset.competition;
    const api = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:8787' : 'https://gitanushilanam-portal.panda2amrut.workers.dev';
    const samplePage = document.body.hasAttribute('data-sample-quiz');
    const sessionKey = 'gitanushilanam-participant-submission-session';
    const storage = {
        read(key, fallback = null) { try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
        write(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {} },
        remove(key) { try { sessionStorage.removeItem(key); } catch {} }
    };
    // Match registration's country codes and keep the selector usable if the location CDN is offline.
    const fallbackPhoneCountryCodes = [
        ["+91", "India"],
        ["+1", "USA / Canada"],
        ["+44", "United Kingdom"],
        ["+971", "United Arab Emirates"],
        ["+61", "Australia"],
        ["+65", "Singapore"],
        ["+64", "New Zealand"],
        ["+974", "Qatar"],
        ["+966", "Saudi Arabia"],
        ["+968", "Oman"],
        ["+973", "Bahrain"],
        ["+965", "Kuwait"],
        ["+977", "Nepal"],
        ["+880", "Bangladesh"],
        ["+94", "Sri Lanka"],
        ["+60", "Malaysia"],
        ["+62", "Indonesia"],
        ["+66", "Thailand"],
        ["+81", "Japan"],
        ["+82", "South Korea"],
        ["+49", "Germany"],
        ["+33", "France"],
        ["+39", "Italy"],
        ["+34", "Spain"],
        ["+31", "Netherlands"],
        ["+41", "Switzerland"],
        ["+46", "Sweden"],
        ["+47", "Norway"],
        ["+45", "Denmark"],
        ["+358", "Finland"],
        ["+353", "Ireland"],
        ["+27", "South Africa"],
        ["+230", "Mauritius"],
        ["+254", "Kenya"],
        ["+234", "Nigeria"],
        ["+20", "Egypt"],
        ["+55", "Brazil"],
        ["+52", "Mexico"],
        ["+54", "Argentina"]
    ];
    function populatePhoneCodes(countries = []) {
        const select = $('submissionPhoneCountryCode'), previous = select.value || '+91';
        const options = new Map(fallbackPhoneCountryCodes.map(([code, name]) => [code + '|' + name, { code, name }]));
        for (const country of countries) {
            const raw = country.phonecode ?? country.phoneCode ?? country.dialCode ?? country.dial_code;
            if (raw === undefined || raw === null) continue;
            const value = String(raw).split(',')[0].trim().replace(/[\s-]/g, ''), code = value.startsWith('+') ? value : '+' + value;
            if (!/^\+\d{1,6}$/.test(code) || typeof country.name !== 'string') continue;
            options.set(code + '|' + country.name, { code, name: country.name });
        }
        select.replaceChildren();
        [...options.values()].sort((a, b) => (a.code === '+91' ? 0 : 1) - (b.code === '+91' ? 0 : 1) || a.name.localeCompare(b.name)).forEach(({ code, name }) => {
            const option = document.createElement('option'); option.value = code; option.textContent = `${code} ${name}`; select.append(option);
        });
        select.value = [...select.options].some(option => option.value === previous) ? previous : '+91';
    }
    function internationalPhone() {
        const number = $('submissionPhone').value.trim();
        return number.startsWith('+') ? number : `${$('submissionPhoneCountryCode').value} ${number}`.trim();
    }
    populatePhoneCodes();
    import('https://cdn.jsdelivr.net/npm/@countrystatecity/countries-browser@1.0.4/+esm')
        .then(({ getCountries }) => getCountries()).then(populatePhoneCodes).catch(() => {});
    // Keep logins in memory. Only an intentional trip to a submission editor
    // can carry a regular session into the next page in this tab.
    function takeEditorSession() {
        const next = storage.read(sessionKey);
        storage.remove(sessionKey);
        if (next?.page !== location.pathname || !(next.expires > Date.now())) return '';
        return typeof next.token === 'string' && !next.token.startsWith('school.') ? next.token : '';
    }
    let token = takeEditorSession();
    let destination = '', verification = '', state = null, selected = null, draft = null;
    let busy = false, loading = false, loginBusy = false, clockOffset = 0;
    function status(id, text, error = false) { $(id).textContent = text; $(id).classList.toggle('is-error', error); }
    function formatTime(value) { return value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value)) + ' IST' : ''; }
    function draftKey() { return `gitanushilanam-submission-draft:${state.participant.id}:${active}`; }
    function closed() { return Boolean(selected && (selected.closed || (selected.deadline && Date.now() + clockOffset >= Date.parse(selected.deadline) + 1000))); }
    function controls() {
        $('videoLink').disabled = busy || closed(); $('saveSubmission').disabled = busy || closed();
        $('removeSubmission').disabled = busy || closed(); $('reloadSubmission').disabled = busy || loading;
        $('submissionLogout').disabled = busy;
        if (selected) $('submissionDeadline').textContent = closed()
            ? `Submissions closed${selected.deadline ? ': ' + formatTime(selected.deadline) : ''}. Your saved entry remains available to view.`
            : selected.deadline
                ? `Closes: ${formatTime(selected.deadline)}. You can save, replace or remove your link until then.`
                : 'Submission deadline: to be announced. Submissions are open; you can save, replace or remove your link.';
    }
    const participantName = () => state?.participant.name?.trim() || '';
    const quiz = window.createSampleQuiz(post, () => { lastActivity = Date.now(); }, participantName);
    const schoolSession = () => typeof token === 'string' && token.startsWith('school.');
    const idleLimit = 5 * 60 * 1000;
    let lastActivity = Date.now(), pageLeft = false;
    function clearCredentials() {
        // Fresh controls also discard the previous student's edit/undo history.
        for (const id of ['submissionEmail', 'submissionPhone']) {
            const field = $(id);
            field.value = '';
            field.replaceWith(field.cloneNode(false));
        }
    }
    // Some browsers fill saved profile data even with autocomplete disabled.
    $('submissionLoginForm').addEventListener('input', ({target}) => {
        if (target.id !== 'submissionEmail' && target.id !== 'submissionPhone') return;
        if (CSS.supports('selector(:autofill)') && target.matches(':autofill')) target.value = '';
    });
    function signOut(message = '') {
        quiz.reset();
        clearCredentials();
        token = destination = ''; storage.remove(sessionKey); state = selected = draft = null;
        $('submissionPhoneCountryCode').value = '+91';
        $('submissionAccount').hidden = true; $('submissionLogin').hidden = false;
        $('competitionCards').replaceChildren(); $('participantName').textContent = $('participantContact').textContent = '';
        if (!samplePage) {
            $('submissionEditor').hidden = true;
            $('videoLink').value = ''; $('savedSubmissionLink').removeAttribute('href'); $('savedSubmissionLink').hidden = true;
            $('savedSubmissionStatus').textContent = $('savedSubmissionTime').textContent = '';
        }
        if (!pageLeft) resetVerification();
        $('submissionLogout').disabled = false; $('retrySubmissionLoad').hidden = true; status('submissionPageStatus', ''); status('submissionLoginStatus', message, Boolean(message));
    }
    async function request(path, options = {}, authenticated = true) {
        const current = token;
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 30000);
        try {
            const response = await fetch(api + path, { ...options, signal: controller.signal, headers: { ...options.headers, ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) } });
            let result; try { result = await response.json(); } catch { throw new Error('The server returned an unexpected response. Please retry.'); }
            if (!response.ok || !result.success) {
                const error = new Error(result.message || 'Unable to complete the request.'); error.status = response.status;
                if (authenticated && current === token && response.status === 401) signOut('Your session expired. Log in again to continue.');
                throw error;
            }
            return result;
        } catch (error) { if (error.name === 'AbortError') throw new Error('The request timed out. Retry the same save to check whether it was received.'); throw error; }
        finally { clearTimeout(timer); }
    }
    function post(path, body, authenticated = true) { return request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, authenticated); }
    window.onSubmissionLoginVerified = value => { verification = value; status('submissionVerification', ''); };
    window.onSubmissionLoginExpired = () => { verification = ''; status('submissionVerification', 'Please complete security verification again.'); };
    window.onSubmissionLoginError = () => { verification = ''; status('submissionVerification', 'Security verification could not load. Please refresh and try again.', true); };
    function resetVerification() { verification = ''; if (window.turnstile) { try { window.turnstile.reset(document.querySelector('.cf-turnstile')); } catch {} } }
    function renderCards() {
        $('competitionCards').replaceChildren();
        for (const competition of state.competitions) {
            if (samplePage && competition.key !== 'bhagavad_gita_quiz') continue;
            const card = document.createElement('article'); card.className = 'panel submission-card';
            if (competition.key === active) card.setAttribute('aria-current', 'page');
            const title = document.createElement('h3'); title.textContent = competition.name; card.append(title);
            const summary = document.createElement('p');
            summary.textContent = competition.accepts_links ? (competition.submission?.link ? 'Submitted' : competition.submission ? 'Removed · no active submission' : 'Not submitted') : 'Registered · no link submission on this page.';
            card.append(summary);
            if (competition.key === 'bhagavad_gita_quiz') {
                summary.textContent = 'Unlimited practice from 16 December 2026, 12:00 AM IST (midnight).';
                quiz.attach(card);
            }
            if (competition.accepts_links) {
                const link = document.createElement('a'); link.className = 'button secondary'; link.href = competition.page;
                link.textContent = competition.closed ? 'View submission' : 'Manage submission';
                link.addEventListener('click', event => {
                    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
                    if (link.origin === location.origin && !schoolSession()) destination = link.pathname;
                });
                card.append(link);
            }
            $('competitionCards').append(card);
        }
        if (!samplePage && !state.competitions.length) $('competitionCards').textContent = 'No competitions are currently selected in your registration. Please contact the organizers.';
    }
    function renderEditor() {
        selected = state.competitions.find(c => c.key === active && c.accepts_links) || null;
        $('submissionEditor').hidden = !selected;
        if (!selected) {
            if (active) status('submissionPageStatus', 'Your registration does not include this competition. Your registered competitions are shown above.');
            return;
        }
        $('editorTitle').textContent = selected.name;
        const saved = selected.submission;
        $('savedSubmissionStatus').textContent = saved?.link ? 'Current submission saved' : saved ? 'Submission removed — no active link' : 'No submission saved yet';
        $('savedSubmissionLink').hidden = !saved?.link;
        if (saved?.link) $('savedSubmissionLink').href = saved.link; else $('savedSubmissionLink').removeAttribute('href');
        $('savedSubmissionTime').textContent = saved ? `First submitted: ${formatTime(saved.first_submitted_at)} · Last updated: ${formatTime(saved.updated_at)}` : '';
        $('removeSubmission').hidden = !saved?.link;
        $('saveSubmission').textContent = saved?.link ? 'Save replacement' : 'Save submission';
        draft = storage.read(draftKey());
        if (draft?.action === 'remove' && saved && !saved.link && saved.revision > draft.expectedRevision) {
            storage.remove(draftKey()); draft = null;
        }
        $('videoLink').value = draft?.link ?? saved?.link ?? '';
        $('submissionDraftNotice').textContent = draft ? (draft.requestId ? 'A previous save attempt is retained. Retry it, or reload the saved entry to discard the local attempt.' : 'Your unsaved link has been restored on this browser tab.') : '';
        controls();
    }
    async function load() {
        if (loading || !token) return;
        loading = true; $('retrySubmissionLoad').hidden = true; status('submissionPageStatus', samplePage ? 'Checking quiz registration…' : 'Loading your submissions…');
        try {
            const current = token;
            const result = await request('/api/participant-submissions');
            if (current !== token || pageLeft) return;
            state = result; clockOffset = Date.parse(state.server_time) - Date.now();
            $('submissionLogin').hidden = true; $('submissionAccount').hidden = false;
            $('participantName').textContent = participantName() ? 'Welcome, ' + participantName() + '!' : 'Welcome!';
            $('participantContact').textContent = `${state.participant.email} · ${state.participant.phone}`;
            status('submissionPageStatus', ''); renderCards();
            if (samplePage) {
                if ($('openSampleQuiz')) quiz.open();
                else status('submissionPageStatus', 'The Sample Quiz is for participants registered for the Bhagavad Gita Quiz.', true);
            } else renderEditor();
        } catch (error) { if (token) { status('submissionPageStatus', error.message, true); $('retrySubmissionLoad').hidden = false; } }
        finally { loading = false; if (selected) controls(); }
    }
    $('submissionLoginForm').addEventListener('submit', async event => {
        event.preventDefault(); if (loginBusy) return;
        if (!verification) { status('submissionLoginStatus', 'Please complete security verification.', true); return; }
        loginBusy = true; const button = $('submissionLoginForm').querySelector('button'); button.disabled = true; status('submissionLoginStatus', 'Signing in…');
        try {
            const credentials = { email: $('submissionEmail').value.trim(), phone: internationalPhone(), turnstile_token: verification };
            clearCredentials();
            const result = await post('/api/participant-submissions/login', credentials, false);
            if (pageLeft) return;
            token = result.session_token;
            lastActivity = Date.now();
            status('submissionLoginStatus', ''); await load();
        } catch (error) { status('submissionLoginStatus', error.message, true); }
        finally { loginBusy = false; button.disabled = false; resetVerification(); }
    });
    $('videoLink')?.addEventListener('input', () => {
        if (!selected || busy) return;
        draft = { link: $('videoLink').value, expectedRevision: draft?.expectedRevision ?? selected.submission?.revision ?? 0 };
        storage.write(draftKey(), draft); status('submissionSaveStatus', ''); $('submissionDraftNotice').textContent = 'Unsaved changes.';
    });
    async function mutate(action) {
        if (!selected || busy || loading) return;
        if (closed()) { status('submissionSaveStatus', 'The submission deadline has passed.', true); controls(); return; }
        const key = draftKey(), link = action === 'save' ? $('videoLink').value.trim() : null;
        const revision = action === 'save' ? draft?.expectedRevision ?? selected.submission?.revision ?? 0 : selected.submission?.revision ?? 0;
        const fingerprint = JSON.stringify([action, link, revision]);
        if (draft?.fingerprint !== fingerprint || !draft?.requestId) draft = { link: link ?? '', expectedRevision: revision, fingerprint, requestId: crypto.randomUUID(), action };
        storage.write(key, draft); busy = true; controls(); status('submissionSaveStatus', action === 'remove' ? 'Removing submission…' : 'Saving link…');
        try {
            const result = await post('/api/participant-submissions/' + active, { action, link, expected_revision: revision, request_id: draft.requestId });
            storage.remove(key); draft = null; selected.submission = result.submission; renderCards(); renderEditor();
            status('submissionSaveStatus', result.already_saved ? 'This save attempt was already recorded. Your latest saved entry is shown above.' : action === 'remove' ? 'Submission removed. You can add a new link before the deadline.' : 'Submission saved successfully. The current link is shown above.');
        } catch (error) {
            if (token) {
                status('submissionSaveStatus', error.message + (error.status === 409 ? ' Your entered link is retained; review the saved entry before retrying.' : ' Your save attempt is retained for retry.'), true);
                if (error.status === 410) selected.closed = true;
            }
        } finally { busy = false; if (selected) controls(); }
    }
    $('submissionLinkForm')?.addEventListener('submit', e => { e.preventDefault(); mutate('save'); });
    $('removeSubmission')?.addEventListener('click', () => {
        if (confirm('Remove your current submission? You will have no active link for this competition until you save another one before the deadline.')) mutate('remove');
    });
    $('reloadSubmission')?.addEventListener('click', async () => {
        if (busy || loading) return;
        if (draft && !confirm('Discard this tab’s unsaved changes and load the latest saved submission?')) return;
        storage.remove(draftKey()); draft = null; status('submissionSaveStatus', ''); await load();
    });
    $('retrySubmissionLoad').addEventListener('click', load);
    function logout(message = '') {
        const previous = token;
        signOut(message);
        if (previous) request('/api/participant-submissions/logout', {
            method: 'POST', keepalive: true, headers: { Authorization: 'Bearer ' + previous }
        }, false).catch(() => {});
    }
    $('submissionLogout').addEventListener('click', () => { if (!busy) logout(); });
    function checkIdle() {
        if (quiz.running() || busy || loginBusy || Date.now() - lastActivity < idleLimit) return;
        if (token) {
            logout('Signed out due to inactivity. Please log in again.');
        } else if ($('submissionEmail').value || $('submissionPhone').value) {
            clearCredentials();
        }
        lastActivity = Date.now();
    }
    for (const event of ['pointerdown', 'mousemove', 'keydown', 'wheel', 'input']) {
        window.addEventListener(event, () => {
            checkIdle();
            lastActivity = Date.now();
        }, { passive: true });
    }
    document.addEventListener('visibilitychange', checkIdle);
    window.addEventListener('pagehide', () => {
        pageLeft = true;
        quiz.reset(true);
        if (token && destination && !schoolSession()) {
            const next = { token, page: destination, expires: Date.now() + 15000 };
            signOut();
            storage.write(sessionKey, next);
        } else logout();
    });
    window.addEventListener('pageshow', event => {
        clearCredentials();
        if (event.persisted) location.reload();
    });
    setInterval(() => { checkIdle(); if (selected) controls(); }, 1000);
    if (token) load();
})();

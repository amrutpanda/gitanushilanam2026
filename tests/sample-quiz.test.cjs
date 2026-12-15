const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/sample-quiz.js'), 'utf8');

// Run the actual page controller with a deterministic clock and no network.
async function startQuiz(waiting = false) {
    let time = 0, tick, recheck;
    const calls = [], elements = new Map();
    const element = () => ({
        style: {}, parentElement: {}, classList: { toggle() {}, add() {} },
        append() {}, focus() {}, setAttribute() {}, replaceChildren() {}, addEventListener() {},
        showModal() { this.open = true; },
        querySelector(selector) {
            if (!elements.has(selector)) elements.set(selector, element());
            return elements.get(selector);
        },
    });
    const window = {};
    const document = { body: element(), createElement: element, createTextNode: String, addEventListener() {} };
    vm.runInNewContext(source, {
        window, document, crypto: { randomUUID: () => 'attempt' },
        performance: { now: () => time }, Date: { now: () => time },
        sessionStorage: { setItem() {}, getItem() { return null; }, removeItem() {} },
        setTimeout(fn, delay) { recheck = fn; assert.equal(delay, 5000); }, clearTimeout() {},
        setInterval: fn => { tick = fn; }, clearInterval() {},
    });
    const api = async url => {
        const action = url.split('/').pop();
        calls.push(action);
        if (action === 'status' && waiting) return { attempt: null, opens_at: 6000, server_time: 1000 };
        if (action === 'status') return { attempt: null };
        if (action === 'start') return {
            started_at: 0, server_time: 0, step_ms: 60_000,
            attempt: { id: 'attempt', language: 'en', deadline: 900_000 },
            questions: Array.from({length: 15}, () => ({text: 'Question', options: ['A','B','C','D']})),
        };
        assert.equal(action, 'submit');
        return { attempt: { attempt_no: 1, score: 0, total: 15, incorrect: 0, unanswered: 15 } };
    };
    const quiz = window.createSampleQuiz(api, () => {}, () => 'Student');
    const get = id => elements.get('#' + id);
    await quiz.open();
    if (waiting) {
        assert.equal(get('practiceStart').disabled, true);
        assert.equal(get('practiceStart').onclick, undefined);
        assert.match(get('practiceInfo').textContent, /16 December 2026 at 12:00 AM IST/);
        assert.deepEqual(calls, ['status']);
        waiting = false;
        await recheck();
        assert.deepEqual(calls, ['status', 'status']);
        assert.equal(get('practiceStart').disabled, false);
    }
    await get('practiceStart').onclick();
    return { get, calls, advance(ms) { time += ms; tick(); } };
}

test('Next resets the question timer and only elapsed time changes the overall clock', async () => {
    const { get, advance, calls } = await startQuiz();
    advance(10_000);
    get('practiceNext').onclick();
    assert.equal(get('practiceTitle').textContent, 'Question 2 of 15');
    assert.equal(get('stepTime').textContent, '1:00');
    assert.equal(get('totalTime').textContent, '14:50');
    advance(59_999);
    assert.equal(get('practiceTitle').textContent, 'Question 2 of 15');
    advance(1);
    assert.equal(get('practiceTitle').textContent, 'Question 3 of 15');
    assert.equal(get('totalTime').textContent, '13:50');
    assert.deepEqual(calls, ['status', 'start']);
});

test('rapid Next clicks lead to submission when question 15 expires, without extra time', async () => {
    const { get, advance, calls } = await startQuiz();
    for (let i = 1; i < 15; i++) get('practiceNext').onclick();
    assert.equal(get('practiceTitle').textContent, 'Question 15 of 15');
    assert.equal(get('totalTime').textContent, '15:00');
    assert.equal(get('practiceNext').hidden, true);
    advance(59_999);
    assert.deepEqual(calls, ['status', 'start']);
    advance(1);
    advance(1000);
    assert.deepEqual(calls, ['status', 'start', 'submit']);
});

test('a backgrounded page catches up and submits once at the absolute deadline', async () => {
    const { get, advance, calls } = await startQuiz();
    advance(899_999);
    assert.equal(get('practiceTitle').textContent, 'Question 15 of 15');
    assert.equal(get('totalTime').textContent, '0:01');
    advance(1);
    assert.deepEqual(calls, ['status', 'start', 'submit']);
});

test('before opening, instructions recheck server availability and wait for Start', async () => {
    const { calls } = await startQuiz(true);
    assert.deepEqual(calls, ['status', 'status', 'start']);
});

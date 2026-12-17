const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const page of ['sample-quiz', 'submissions', 'shloka-submission', 'reel-submission']) {
    test(page + ' requests no stored suggestions on shared computers', () => {
        const html = fs.readFileSync(path.join(__dirname, '..', page + '.html'), 'utf8');
        const form = html.match(/<form\b[^>]*id="submissionLoginForm"[^>]*>[\s\S]*?<\/form>/)?.[0];
        assert.ok(form);
        assert.match(form, /^<form\b[^>]*autocomplete="off"/);
        for (const id of ['submissionEmail', 'submissionPhone']) {
            const field = form.match(new RegExp('<input\\b[^>]*id="' + id + '"[^>]*>'))?.[0];
            assert.ok(field);
            assert.match(field, /autocomplete="off"/);
            assert.match(field, /autocorrect="off"/);
            assert.match(field, /spellcheck="false"/);
            assert.doesNotMatch(field, /\s(?:list|name|value)=/);
        }
        assert.doesNotMatch(form, /<datalist\b/);
    });
}

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/quiz-tiles.js'), 'utf8'), { window });
const { valid, move } = window.quizTiles;

test('placing and swapping keep each sequence tile unique and preserve the original draft', () => {
    const original = [4, 0, 2, 0, 0, 0, 0, 0];
    const moved = move(original, 4, 2);
    assert.deepEqual(moved, [2, 0, 4, 0, 0, 0, 0, 0]);
    assert.equal(original[0], 4);
    assert.deepEqual(move(moved, 4, 1), [2, 4, 0, 0, 0, 0, 0, 0]);
    assert.ok(valid(moved, 8));
});

test('matching can replace or remove a meaning and leave words unmatched', () => {
    const changed = move([1, 3, 0, 2], 4, 1);
    assert.deepEqual(changed, [1, 4, 0, 2]);
    assert.deepEqual(move(changed, 4, -1), [1, 0, 0, 2]);
    assert.ok(valid(changed, 4));
});

test('drafts allow empty slots and reject duplicated, missing or invalid tile IDs', () => {
    assert.ok(valid([0, 0, 0, 0], 4));
    for (const bad of [1, [0], [1, 2, 2, 0], [1, 5, 3, 4], [1, '2', 3, 4], [-1, 0, 0, 0]]) {
        assert.equal(valid(bad, 4), false);
    }
});

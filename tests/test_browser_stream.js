const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { readNDJSONLines } = require('../assets/ndjson');

const records = [
    { message: { thinking: 'Policy permits café text ✓', content: '' } },
    { message: { content: 'PASS' } },
    { message: { content: '' }, done: true },
];
const encoded = new TextEncoder().encode(records.map(JSON.stringify).join('\r\n'));

async function decode(chunks) {
    let unlocked = false;
    const stream = {
        getReader: () => ({
            read: async () => chunks.length ? { value: chunks.shift(), done: false } : { done: true },
            releaseLock: () => { unlocked = true; },
        }),
    };
    const actual = [];
    for await (const line of readNDJSONLines(stream)) actual.push(JSON.parse(line));
    assert.equal(unlocked, true);
    return actual;
}

test('every two-read split preserves JSON, UTF-8, and the final unterminated record', async () => {
    for (let split = 0; split <= encoded.length; split++) {
        assert.deepEqual(await decode([encoded.slice(0, split), encoded.slice(split)]), records);
    }
});

test('single-byte reads and blank lines preserve all records', async () => {
    const withBlanks = new TextEncoder().encode('\n  \n' + new TextDecoder().decode(encoded) + '\n\n');
    assert.deepEqual(await decode(Array.from(withBlanks, byte => Uint8Array.of(byte))), records);
    assert.deepEqual(await decode([]), []);
});

test('both browser interfaces use the tested reader and their inline scripts compile', () => {
    for (const name of ['safeguard.html', 'ollama-chat.html']) {
        const html = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
        assert.match(html, /src="assets\/ndjson.js"/);
        assert.match(html, /for await \(const line of readNDJSONLines\(/);
        assert.doesNotMatch(html, /\/io\/shared\//);
        for (const [, script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
            new vm.Script(script, { filename: name });
        }
    }
});

test('bundled theme toggles and persists with or without local storage', () => {
    const source = fs.readFileSync(path.join(__dirname, '../assets/theme.js'), 'utf8');
    for (const storageBlocked of [false, true]) {
        let click;
        const saved = {};
        const button = { setAttribute() {}, addEventListener: (_, fn) => { click = fn; } };
        const root = { dataset: {} };
        const window = { matchMedia: () => ({ matches: false }) };
        const localStorage = {
            getItem: () => { if (storageBlocked) throw Error('blocked'); return null; },
            setItem: (key, value) => { if (storageBlocked) throw Error('blocked'); saved[key] = value; },
        };
        vm.runInNewContext(source, {
            window, localStorage,
            document: { documentElement: root, querySelectorAll: () => [button] },
        });
        assert.equal(root.dataset.theme, 'light');
        click();
        assert.equal(root.dataset.theme, 'dark');
        assert.equal(button.textContent, 'Light');
        if (!storageBlocked) assert.equal(saved['sg-theme'], 'dark');
        window.toggleIOTheme();
        assert.equal(root.dataset.theme, 'light');
    }
});

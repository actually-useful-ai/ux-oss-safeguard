const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

// Load the actual server with HTTP/HTTPS replaced: no sockets or credentials.
function loadProxy(env = {}) {
    let handler;
    let binding;
    const forwarded = [];
    const context = {
        __dirname: root,
        Buffer, URL,
        console: { warn() {}, log() {}, error() {} },
        process: { env: { HF_TOKEN: 'offline-fixture', ...env } },
        require(name) {
            if (name === 'http') return {
                createServer(fn) {
                    handler = fn;
                    return { listen: (...args) => { binding = args.slice(0, 2); } };
                },
            };
            if (name === 'https') return { request() { throw Error('Unexpected upstream request'); } };
            if (name === 'fs') return { promises: fs.promises };
            return require(name);
        },
        capture(payload) { forwarded.push(JSON.parse(payload)); },
    };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(root, 'proxy-server.js'), 'utf8') + `
        nonStreamHF = async (payload, res) => { capture(payload); res.end('{}'); };
        globalThis.fixture = { clientIp, outputTokens };
    `, context);
    return { handler, binding, forwarded, ...context.fixture };
}

function request(headers = {}, peer = '192.0.2.20', url = '/api/chat') {
    const req = new EventEmitter();
    Object.assign(req, { headers, socket: { remoteAddress: peer }, url, method: 'POST' });
    return req;
}

async function dispatch(proxy, req, body) {
    const res = new EventEmitter();
    Object.assign(res, {
        status: 200, headers: {}, body: '', headersSent: false,
        setHeader(name, value) { this.headers[name] = value; },
        writeHead(status, headers) {
            this.status = status;
            Object.assign(this.headers, headers);
            this.headersSent = true;
        },
        end(value = '') { this.body += value; this.emit('finish'); },
    });
    const handled = proxy.handler(req, res);
    if (body !== undefined) {
        req.emit('data', Buffer.from(JSON.stringify(body)));
        req.emit('end');
    }
    await handled;
    return res;
}

test('default bind is loopback; deployment bind is explicit', () => {
    assert.deepEqual(loadProxy().binding, [3456, '127.0.0.1']);
    assert.deepEqual(loadProxy({ HOST: '0.0.0.0', PORT: '8080' }).binding, [8080, '0.0.0.0']);
});

test('forwarded addresses require a trusted socket peer and a valid chain', () => {
    const untrusted = loadProxy();
    assert.equal(untrusted.clientIp(request({ 'x-forwarded-for': '198.51.100.1' })), '192.0.2.20');
    const trusted = loadProxy({ TRUSTED_PROXIES: '127.0.0.1, ::1' });
    assert.equal(trusted.clientIp(request({ 'x-forwarded-for': '198.51.100.1' }, '192.0.2.20')), '192.0.2.20');
    assert.equal(trusted.clientIp(request({ 'x-forwarded-for': '198.51.100.1' }, '::ffff:127.0.0.1')), '198.51.100.1');
    assert.equal(trusted.clientIp(request({ 'x-forwarded-for': 'forged, 198.51.100.1' }, '::1')), '::1');
    assert.equal(trusted.clientIp(request({ 'x-forwarded-for': '198.51.100.9, 192.0.2.30, ::1' }, '127.0.0.1')), '192.0.2.30');
});

test('spoofed forwarded prefixes cannot bypass the per-IP rate limit', async () => {
    for (const env of [{}, { TRUSTED_PROXIES: '127.0.0.1' }]) {
        const proxy = loadProxy(env);
        for (let i = 1; i <= 21; i++) {
            const req = request({ 'x-forwarded-for': `198.51.100.${i}, 192.0.2.20` }, '127.0.0.1');
            const res = await dispatch(proxy, req, { messages: [] });
            assert.equal(res.status, i <= 20 ? 200 : 429);
        }
    }
});

test('output tokens default, clamp, and reject invalid values before forwarding', async () => {
    const proxy = loadProxy();
    for (const [value, expected] of [[undefined, 4096], [1, 1], [512, 512], [4096, 4096], [8192, 4096]]) {
        const res = await dispatch(proxy, request(), { options: { num_predict: value } });
        assert.equal(res.status, 200);
        assert.equal(proxy.forwarded.at(-1).max_tokens, expected);
    }
    const before = proxy.forwarded.length;
    for (const value of [null, -1, -2, 0, 1.5, '512', true, {}, [], Number.MAX_SAFE_INTEGER + 1]) {
        const res = await dispatch(proxy, request(), { options: { num_predict: value } });
        assert.equal(res.status, 400);
        assert.match(JSON.parse(res.body).error, /positive integer/);
    }
    assert.equal(proxy.forwarded.length, before);
});

test('standalone pages and their bundled assets are served with correct types', async () => {
    const proxy = loadProxy();
    for (const [url, type] of [
        ['/', 'text/html'], ['/chat', 'text/html'],
        ['/assets/theme.css', 'text/css'], ['/assets/theme.js', 'text/javascript'],
        ['/assets/ndjson.js', 'text/javascript'],
    ]) {
        const res = await dispatch(proxy, request({}, '127.0.0.1', url));
        assert.equal(res.status, 200);
        assert.equal(res.headers['Content-Type'], `${type}; charset=utf-8`);
        assert.ok(res.body.length);
    }
    const redirected = await dispatch(proxy, request({}, '127.0.0.1', '/chat/'));
    assert.equal(redirected.status, 308);
    assert.equal(redirected.headers.Location, '../chat');
    for (const base of ['http://localhost:3456', 'https://dr.eamer.dev/io/safeguard']) {
        const url = new URL('../chat', base + '/chat/');
        assert.equal(url.href, base + '/chat');
        assert.equal(new URL('assets/theme.css', url).href, base + '/assets/theme.css');
    }
});

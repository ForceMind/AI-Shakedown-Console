import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { checkProbePng } from '../tests/check-probe-png.mjs';

const source = fs.readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const probe = source.match(/const MULTIMODAL_TEST_IMAGE_BASE64 = '([^']+)'/)[1];
checkProbePng(probe);
const functions = ['testConnection', 'testMultimodalCapability', 'multimodalUnsupportedResponse',
    'setMultimodalCapability', 'syncAttachmentButton', 'readMultimodalCapabilities', 'getErrorMessage',
    'normalizeResponse', 'extractGeminiText', 'extractModels', 'executeRequest', 'inspectorSafeBody',
    'prettyJson', 'buildRequestBody', 'openAiRequestMessage', 'anthropicRequestMessage', 'geminiRequestParts',
    'parseJsonObject', 'enabledNumberValue', 'numberValue', 'readEventStream', 'normalizeStreamChunk', 'mergeUsage'];
const code = functions.map(name => {
    const start = source.search(new RegExp('^(async )?function ' + name + '\\(', 'm'));
    assert.ok(start >= 0, name);
    return source.slice(start, source.indexOf('\n}', start) + 2);
}).join('\n');

async function run({ protocol = 'openai', textStatus = 200, imageStatus = 200, listStatus = 200,
    error = 'image input is unsupported', invalidImage, change, cancel, offline, stream = false, stopList } = {}) {
    let cached = JSON.stringify({ test: { status: 'supported' } });
    const draft = [{ id: 'file-1', name: 'draft.txt' }];
    const state = { inspector: {}, composerAttachments: structuredClone(draft), busy: false };
    const elements = Object.fromEntries(('modelsPath chatPath model protocol temperatureEnabled topPEnabled topKEnabled ' +
        'maxTokensEnabled reasoningEffort extraBody proxy stream duration requestProtocol connectionReport httpStatus attachmentButton')
        .split(' ').map(name => [name, { value: '', checked: false }]));
    elements.modelsPath.value = listStatus ? '/models' : '';
    elements.protocol.value = protocol;
    elements.chatPath.value = '/chat';
    elements.model.value = 'test';
    elements.maxTokensEnabled.checked = true;
    elements.stream.checked = stream;
    const requests = [];
    const calls = [];
    const context = vm.createContext({
        elements, state, AbortController, DOMException, Blob, performance, TextDecoder,
        ApiError: class extends Error { constructor(message, status) { super(message); this.status = status; } },
        localStorage: { getItem: () => cached, setItem: (_, value) => { cached = value; } },
        MULTIMODAL_CAPABILITIES_STORAGE_KEY: 'cache', MULTIMODAL_TEST_IMAGE_BASE64: probe,
        MAX_REQUEST_BODY_BYTES: 1024 * 1024,
        currentLocalTool: () => false, captureSettings: () => elements.model.value,
        multimodalCapabilitySignature: () => elements.model.value,
        setBusy(busy) { state.busy = busy; }, setConnectionState(status, title) { Object.assign(state, { status, title }); },
        validateConfiguration() {}, syncControls() {}, renderInspector() {}, showToast(text) { state.toast = text; },
        prepareRequest: (url, streaming) => ({ url, headers: { streaming } }), maskedUrl: url => url, maskedHeaders: () => ({}),
        describeError: e => e.message, compareModelsByStrength: () => 0,
        async fetch(url, options) {
            requests.push(url);
            calls.push({ options, inspector: state.inspector.request });
            const image = requests.length === 2;
            if (url === '/models' && stopList) state.controller.abort();
            assert.ok(options.signal);
            if (image && change) elements.model.value = 'another';
            if (image && cancel) state.controller.abort();
            if (image && offline) throw new TypeError('network');
            const status = url === '/models' ? listStatus : image ? imageStatus : textStatus;
            const payload = status >= 400 ? { error: { message: error } }
                : url === '/models' ? { data: [{ id: 'test' }] }
                : image && invalidImage ? { error: { message: 'bad response' } }
                : protocol === 'anthropic' ? stream ? { delta: { text: 'OK' } } : { content: [{ text: 'OK' }] }
                : protocol === 'gemini' ? { candidates: [{ content: { parts: [{ text: 'OK' }] } }] }
                : stream ? { choices: [{ delta: { content: 'OK' } }] }
                : { choices: [{ message: { content: 'OK' } }] };
            if (stream && url === '/chat' && status === 200) {
                return new Response('data: ' + JSON.stringify(payload) + '\n\ndata: [DONE]\n\n');
            }
            return new Response(JSON.stringify(payload), { status });
        }
    });
    await vm.runInContext(code + '\ntestConnection()', context);
    // Check captured requests outside testConnection's error handler.
    for (const [index, { options, inspector }] of calls.entries()) {
        assert.ok(options.signal);
        assert.equal(options.signal, calls[0].options.signal);
        if (requests[index] !== '/chat') continue;
        assert.equal(options.headers.streaming, stream);
        const body = JSON.parse(options.body);
        if (protocol !== 'gemini') assert.equal(body.stream, stream);
        assert.ok(!options.body.includes('draft.txt'));
        assert.equal(options.body.includes(probe), index === 1);
        assert.ok(!inspector.includes(probe));
        if (index !== 1) continue;
        const image = protocol === 'gemini' ? body.contents[0].parts[0].inlineData
            : protocol === 'anthropic' ? body.messages[0].content[0].source
            : body.messages[0].content[1].image_url;
        if (protocol === 'openai') assert.equal(image.url, 'data:image/png;base64,' + probe);
        else assert.equal(image.media_type || image.mimeType, 'image/png');
        checkProbePng(image.data ?? image.url.split(',')[1]);
    }
    assert.deepEqual(state.composerAttachments, draft);
    assert.equal(state.busy, false);
    assert.equal(state.controller, null);
    return { ...state, cached: JSON.parse(cached), requests, report: elements.connectionReport.textContent,
        hidden: elements.attachmentButton.hidden };
}

for (const protocol of ['openai', 'anthropic', 'gemini']) for (const stream of [false, true]) {
    const result = await run({ protocol, stream, listStatus: 404 });
    assert.deepEqual(result.requests, ['/chat', '/chat', '/models']);
    assert.equal(result.status, 'success');
    assert.match(result.report, /文字聊天 · 可用.*附件 · 支持.*列表 · 不可用.*404/s);
    assert.equal(result.hidden, false);
    assert.equal(result.cached.test.status, 'supported');
}
for (const imageStatus of [400, 415, 422]) {
    const result = await run({ imageStatus, listStatus: 0 });
    assert.equal(result.status, 'success');
    assert.equal(result.hidden, true);
    assert.equal(result.cached.test.status, 'unsupported');
    assert.equal(result.requests.length, 2);
}
for (const options of [{ imageStatus: 401 }, { imageStatus: 429 }, { imageStatus: 503 },
    { imageStatus: 400, error: 'invalid image bytes' }, { invalidImage: true }, { offline: true },
    { listStatus: 403 }, { textStatus: 401 }]) {
    const result = await run(options);
    assert.equal(result.status, 'error', JSON.stringify(options));
    assert.equal(result.multimodalStatus, 'unknown');
    assert.equal(result.hidden, true);
    assert.deepEqual(result.cached, {});
    if (options.textStatus) assert.deepEqual(result.requests, ['/chat']);
    else assert.match(result.title, /^文字可用/);
}
for (const listStatus of [200, 404, 503, 0]) {
    const result = await run({ imageStatus: 500, error: 'upstream_error (request id: abc)', listStatus, stream: true });
    assert.deepEqual(result.requests, listStatus ? ['/chat', '/chat', '/models'] : ['/chat', '/chat']);
    assert.match(result.report, /文字聊天 · 可用\n附件 · 未确认（HTTP 500）/);
    assert.ok(result.report.endsWith(listStatus === 200 ? '列表 · 可用' : listStatus ? 'HTTP ' + listStatus + (listStatus === 404 ? '）' : '') : '列表 · 未配置'));
    assert.equal(result.status, 'error');
    assert.equal(result.hidden, true);
    assert.equal(result.multimodalStatus, 'unknown');
    assert.deepEqual(result.cached, {});
    assert.match(result.toast, /文字可用.*附件未确认.*500/);
    assert.doesNotMatch(result.toast, /request id/);
    assert.match(result.inspector.response, /upstream_error/);
}
for (const options of [{ cancel: true }, { change: true }, { stopList: true, imageStatus: 500 }]) {
    const result = await run(options);
    assert.equal(result.status, 'idle');
    assert.deepEqual(result.cached, { test: { status: 'supported' } });
    assert.equal(result.requests.length, options.stopList ? 3 : 2);
}
console.log('PASS connection probes, optional list, capability cache, errors, cancellation and pending attachments');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const functions = ['testConnection', 'testMultimodalCapability', 'multimodalUnsupportedResponse',
    'setMultimodalCapability', 'syncAttachmentButton', 'readMultimodalCapabilities', 'getErrorMessage',
    'normalizeResponse', 'extractGeminiText', 'extractModels', 'executeRequest', 'inspectorSafeBody',
    'prettyJson', 'buildRequestBody', 'openAiRequestMessage', 'anthropicRequestMessage', 'geminiRequestParts',
    'parseJsonObject', 'enabledNumberValue', 'numberValue'];
const code = functions.map(name => {
    const start = source.search(new RegExp('^(async )?function ' + name + '\\(', 'm'));
    assert.ok(start >= 0, name);
    return source.slice(start, source.indexOf('\n}', start) + 2);
}).join('\n');

async function run({ protocol = 'openai', textStatus = 200, imageStatus = 200, listStatus = 200,
    error = 'image input is unsupported', invalidImage, change, cancel, offline } = {}) {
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
    const requests = [];
    const context = vm.createContext({
        elements, state, AbortController, DOMException, Blob, performance,
        ApiError: class extends Error { constructor(message, status) { super(message); this.status = status; } },
        localStorage: { getItem: () => cached, setItem: (_, value) => { cached = value; } },
        MULTIMODAL_CAPABILITIES_STORAGE_KEY: 'cache', MULTIMODAL_TEST_IMAGE_BASE64: 'image-test',
        MAX_REQUEST_BODY_BYTES: 1024 * 1024,
        currentLocalTool: () => false, captureSettings: () => elements.model.value,
        multimodalCapabilitySignature: () => elements.model.value,
        setBusy(busy) { state.busy = busy; }, setConnectionState(status, title) { Object.assign(state, { status, title }); },
        validateConfiguration() {}, syncControls() {}, renderInspector() {}, showToast() {},
        prepareRequest: url => ({ url, headers: {} }), maskedUrl: url => url, maskedHeaders: () => ({}),
        describeError: e => e.message, compareModelsByStrength: () => 0,
        async fetch(url, options) {
            requests.push(url);
            const image = requests.length === 2;
            assert.ok(options.signal);
            if (image && change) elements.model.value = 'another';
            if (image && cancel) state.controller.abort();
            if (image && offline) throw new TypeError('network');
            const status = url === '/models' ? listStatus : image ? imageStatus : textStatus;
            const payload = status >= 400 ? { error: { message: error } }
                : url === '/models' ? { data: [{ id: 'test' }] }
                : image && invalidImage ? { error: { message: 'bad response' } }
                : protocol === 'anthropic' ? { content: [{ text: 'OK' }] }
                : protocol === 'gemini' ? { candidates: [{ content: { parts: [{ text: 'OK' }] } }] }
                : { choices: [{ message: { content: 'OK' } }] };
            if (url === '/chat') {
                assert.equal(options.body.includes('image-test'), image);
                assert.ok(!options.body.includes('draft.txt'));
            }
            return new Response(JSON.stringify(payload), { status });
        }
    });
    await vm.runInContext(code + '\ntestConnection()', context);
    assert.deepEqual(state.composerAttachments, draft);
    assert.equal(state.busy, false);
    assert.equal(state.controller, null);
    return { ...state, cached: JSON.parse(cached), requests, report: elements.connectionReport.textContent,
        hidden: elements.attachmentButton.hidden };
}

for (const protocol of ['openai', 'anthropic', 'gemini']) {
    const result = await run({ protocol, listStatus: 404 });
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
for (const options of [{ cancel: true }, { change: true }]) {
    const result = await run(options);
    assert.equal(result.status, 'idle');
    assert.deepEqual(result.cached, { test: { status: 'supported' } });
    assert.equal(result.requests.length, 2);
}
console.log('PASS connection probes, optional list, capability cache, errors, cancellation and pending attachments');

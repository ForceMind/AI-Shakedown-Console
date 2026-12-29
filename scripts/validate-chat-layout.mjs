import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(root, 'assets/service-worker.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/manifest.webmanifest'), 'utf8'));
assert.match(source, /const APP_VERSION = 'v34-r2'/);
assert.match(fs.readFileSync(path.join(root, '_worker.js'), 'utf8'), /const APP_VERSION = 'v34-r2'/);
assert.match(fs.readFileSync(path.join(root, 'assets/local-codex-bridge.mjs'), 'utf8'), /const BRIDGE_VERSION = 'v34-r2'/);
assert.match(serviceWorker, /shell-v34-r2/);
assert.match(serviceWorker, /runtime-v34-r2/);
for (const asset of ['script.js?v=34-r2', 'style.css?v=34-r2', 'assets/manifest.webmanifest?v=34-r2']) {
    assert.ok(html.includes(asset) && serviceWorker.includes(asset), `Mismatched precache URL: ${asset}`);
}
assert.ok(manifest.icons.every((icon) => icon.src.endsWith('?v=34-r2')));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
for (const [, id] of source.matchAll(/\$\('([^']+)'\)/g)) {
    assert.ok(ids.includes(id), `Missing control: ${id}`);
}
for (const [, target] of html.matchAll(/aria-controls="([^"]+)"/g)) {
    assert.ok(ids.includes(target), `Missing aria-controls target: ${target}`);
}

class Classes {
    values = new Set();
    add(...names) { names.forEach((name) => this.values.add(name)); }
    remove(...names) { names.forEach((name) => this.values.delete(name)); }
    contains(name) { return this.values.has(name); }
    toggle(name, force = !this.contains(name)) {
        if (force) this.add(name);
        else this.remove(name);
        return force;
    }
}

let mobile = false;
const document = { body: { classList: new Classes() }, activeElement: null };
const node = () => ({
    classList: new Classes(), attributes: {}, inert: false,
    setAttribute(name, value) { this.attributes[name] = value; },
    contains(target) { return target === this; },
    focus() { document.activeElement = this; }
});
const elements = Object.fromEntries([
    'workspaceSidebar', 'drawerOverlay', 'settingsToggle', 'settingsToggleLabel',
    'settingsToggleIcon', 'sidebarSettingsButton', 'sidebarConversationsButton',
    'conversationSidebarToggle'
].map((name) => [name, node()]));
const context = vm.createContext({ document, elements, window: { matchMedia: () => ({ matches: mobile }) } });
const sidebarStart = source.indexOf('function syncConversationSidebarMode()');
const sidebarEnd = source.indexOf('function restoreConversations()', sidebarStart);
const layoutStart = source.indexOf('function isMobileWorkspace()');
const layoutEnd = source.indexOf('\ntry {\n    initialize();', layoutStart);
assert.ok(sidebarStart > 0 && sidebarEnd > sidebarStart && layoutEnd > layoutStart);
vm.runInContext(source.slice(sidebarStart, sidebarEnd) + source.slice(layoutStart, layoutEnd), context);
const run = (name) => vm.runInContext(`${name}()`, context);
const has = (name) => document.body.classList.contains(name);
const expanded = () => elements.conversationSidebarToggle.attributes['aria-expanded'];

run('initializeWorkspaceLayout');
assert.ok(has('sidebar-conversations') && !has('sidebar-settings'));
assert.equal(expanded(), 'true');
assert.equal(elements.workspaceSidebar.inert, false);
assert.equal(elements.drawerOverlay.classList.contains('is-open'), false);

run('collapseWorkspaceSidebar');
assert.ok(has('sidebar-collapsed'));
assert.equal(expanded(), 'false');
assert.equal(elements.workspaceSidebar.inert, true);
assert.equal(document.activeElement, elements.conversationSidebarToggle);
run('openSettings');
assert.ok(has('sidebar-settings') && !has('sidebar-collapsed'));
assert.equal(run('settingsAreVisible'), true);
assert.equal(elements.workspaceSidebar.inert, false);
run('toggleSettings');
assert.ok(has('sidebar-conversations') && !has('sidebar-settings'));
run('toggleConversationSidebar');
assert.equal(expanded(), 'false');
run('toggleConversationSidebar');
assert.equal(expanded(), 'true');

mobile = true;
run('initializeWorkspaceLayout');
assert.equal(expanded(), 'false', 'mobile must start with the drawer closed');
assert.equal(elements.workspaceSidebar.inert, true);
run('openConversationSidebar');
assert.equal(expanded(), 'true');
assert.equal(elements.drawerOverlay.classList.contains('is-open'), true);
run('openSettings');
assert.equal(run('settingsAreVisible'), true);
run('closeSettings');
assert.equal(expanded(), 'false');
assert.equal(elements.drawerOverlay.classList.contains('is-open'), false);
run('openConversationSidebar');
document.activeElement = elements.workspaceSidebar;
run('closeWorkspaceSidebar');
assert.equal(document.activeElement, elements.conversationSidebarToggle);
assert.equal(elements.workspaceSidebar.attributes['aria-hidden'], 'true');

// Crossing a breakpoint re-evaluates visibility and the backdrop; it does not
// read or write conversations, drafts, attachments, or layout preference keys.
mobile = false;
run('syncWorkspaceMode');
assert.equal(expanded(), 'true');
assert.equal(elements.workspaceSidebar.inert, false);
assert.equal(elements.drawerOverlay.classList.contains('is-open'), false);
mobile = true;
run('syncWorkspaceMode');
assert.equal(expanded(), 'false');
assert.equal(elements.workspaceSidebar.inert, true);

// Preserve v31 reading-position behavior during streaming and final rerenders.
elements.chatWindow = { scrollTop: 100, scrollHeight: 1000, clientHeight: 400 };
const scrollStart = source.indexOf('function captureChatScrollPosition()');
vm.runInContext(source.slice(scrollStart, layoutStart), context);
let position = run('captureChatScrollPosition');
elements.chatWindow.scrollHeight += 200;
context.savedPosition = position;
vm.runInContext('restoreChatScrollPosition(savedPosition)', context);
assert.equal(elements.chatWindow.scrollTop, 100);
elements.chatWindow.scrollTop = elements.chatWindow.scrollHeight - elements.chatWindow.clientHeight;
position = run('captureChatScrollPosition');
assert.equal(position.atBottom, true);
elements.chatWindow.scrollHeight += 200;
context.savedPosition = position;
vm.runInContext('restoreChatScrollPosition(savedPosition)', context);
assert.equal(elements.chatWindow.scrollTop, elements.chatWindow.scrollHeight);

// A soft keyboard can resize the visual viewport alone or both viewports.
// In both cases use its actual bounds, without subtracting the keyboard twice.
const events = {};
const properties = {};
const workspace = {
    style: { setProperty(key, value) { properties[key] = value; } },
    classList: new Classes()
};
const viewport = {
    height: 844, scale: 1, offsetTop: 0,
    addEventListener(name, listener) { events[name] = listener; }
};
const input = {
    style: {}, value: 'line\n'.repeat(10), selectionEnd: 50,
    scrollHeight: 256, clientHeight: 98, scrollTop: 76, addEventListener() {}
};
let frame;
const keyboard = vm.createContext({
    elements: { messageForm: { closest: () => workspace }, messageInput: input },
    window: { visualViewport: viewport, innerHeight: 844, addEventListener() {} },
    requestAnimationFrame(fn) { frame = fn; return 1; },
    document: { activeElement: input }, state: { messageComposing: false }
});
vm.runInContext(source.slice(source.indexOf('function resizeComposerInput('),
    source.indexOf('function renderComposerAttachments(')) + '\nbindChatViewport()', keyboard);
assert.equal(properties['--visible-height'], '844px');
input.scrollTop = 76;
viewport.height = 410;
viewport.offsetTop = 50;
events.resize();
events.scroll();
frame();
assert.equal(properties['--visible-height'], '410px');
assert.equal(properties['--visible-top'], '50px');
assert.equal(input.scrollTop, input.scrollHeight);
keyboard.window.innerHeight = viewport.height = 160;
viewport.offsetTop = 0;
events.resize();
frame();
assert.equal(properties['--visible-height'], '160px');
assert.ok(workspace.classList.contains('compact-height'));
viewport.scale = 2;
viewport.height = 80;
events.resize();
frame();
assert.equal(properties['--visible-height'], '160px');
viewport.scale = 1;
keyboard.window.innerHeight = viewport.height = 844;
events.resize();
frame();
assert.equal(properties['--visible-height'], '844px');
assert.equal(properties['--visible-top'], '0px');
assert.ok(!workspace.classList.contains('compact-height'));

console.log('Chat layout validation passed: control references, desktop/mobile sidebar states, breakpoint changes, focus and inert state, streaming scroll preservation. No browser rendered.');

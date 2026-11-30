// What a press on a markup-named control does: the registry resolves only registered and classic names (a stray window
// function is never reached), arguments arrive in the attribute order, a nested action wins over its link card, a
// backdrop press closes, Enter and Space activate role buttons, field handlers get the element and the event, and an
// unresolved name is held for the boot shell or logged as missing.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { registerActions, resolveAction } = await load('src/ui/actions/registry.js');
  const { CLASSIC_ACTIONS } = await load('src/ui/actions/classic-actions.js');
  const { installActionDispatcher } = await load('src/ui/actions/dispatcher.js');

  // ── registry ──
  const win = { stray() {}, showPage() {} };
  const own = () => {};
  const release = registerActions({ ownAction: own }, win);
  check(resolveAction('ownAction', win) === own, 'v60.75 a registered action resolves to its handler');
  check(resolveAction('ownAction', {}) === null, 'v60.75 registrations are per root');
  check(resolveAction('stray', win) === null, 'v60.75 a window function that is neither registered nor classic is not resolved');
  check(CLASSIC_ACTIONS.includes('showPage') && resolveAction('showPage', win) === win.showPage, 'v60.75 a classic action resolves through window when dispatched');
  const replaced = () => {};
  win.showPage = replaced;
  check(resolveAction('showPage', win) === replaced, 'v60.75 a classic action resolves to the window function present at dispatch time');
  let threw = false;
  try { registerActions({ ownAction: () => {} }, win); } catch (_) { threw = true; }
  check(threw, 'v60.75 registering a second, different handler under a taken name throws');
  registerActions({ ownAction: own }, win);
  threw = false;
  try { registerActions({ showPage: () => {} }, win); } catch (_) { threw = true; }
  check(threw, 'v60.75 a classic name cannot also be registered');
  release();
  check(resolveAction('ownAction', win) === null, 'v60.75 the release from registerActions removes its handlers');

  // ── dispatcher on a fake document ──
  const doc = createFakeDocument();
  doc.readyState = 'complete';
  const observed = [];
  const logs = [];
  const errors = [];
  const toasts = [];
  const opened = [];
  const page = {
    document: doc,
    MutationObserver: class { constructor(fn) { this.fn = fn; } observe(target) { observed.push(target); } },
    open: (...args) => { opened.push(args); },
    _aioLog: (level, area, message) => logs.push(`${level} ${message}`),
    showToast: (text) => toasts.push(text),
    showDataError: (...args) => errors.push(args),
    windowOnly() { calls.push(['windowOnly']); },
    showThemeDetail() { throw new Error('boom'); },
  };
  const calls = [];
  const host = doc.createElement('div'); host.id = 'host';
  const el = (tag, attrs = {}, parent = host) => { const node = doc.createElement(tag); for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v); parent.appendChild(node); return node; };
  const event = (type, target, init = {}) => ({ type, target, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...init });
  const fire = (type, target, init) => { const e = event(type, target, init); doc.dispatchEvent(e); return e; };
  registerActions({
    probe: (...args) => calls.push(['probe', ...args]),
    closeProbe: () => calls.push(['closeProbe']),
    enterProbe: (...args) => calls.push(['enterProbe', ...args]),
    changeProbe: (...args) => calls.push(['changeProbe', ...args]),
  }, page);
  const titled = el('span', { 'data-action': 'probe', title: '  열기   버튼 ' });
  installActionDispatcher(page, doc);
  check(page._aioCoreDispatch === true && typeof page._aioResolveAction === 'function', 'v60.75 the dispatcher sets the flag the boot shell waits for and exposes its resolver');
  check(titled.getAttribute('role') === 'button' && titled.getAttribute('tabindex') === '0' && titled.getAttribute('aria-label') === '열기 버튼', 'v60.75 a non-native data-action control gets role, tabindex and a label from its title', [titled.getAttribute('role'), titled.getAttribute('tabindex'), titled.getAttribute('aria-label')]);
  check(observed[0] === doc.documentElement, 'v60.75 later markup is normalised through one MutationObserver on the document');
  const listeners = doc.listenerCount('click');
  installActionDispatcher(page, doc);
  check(doc.listenerCount('click') === listeners, 'v60.75 a second install adds no second click delegate');

  const button = el('button', { 'data-action': 'probe', 'data-arg-first-el': '1', 'data-arg': 'a', 'data-arg2': 'b', 'data-arg3': 'c', 'data-pass-el': '1', 'data-pass-event': '1', 'data-stop': '1', 'data-prevent': '1' });
  calls.length = 0;
  const pressed = fire('click', button);
  const [name, first, a, b, c, last, ev] = calls[0] || [];
  check(name === 'probe' && first === button && a === 'a' && b === 'b' && c === 'c' && last === button && ev === pressed, 'v60.75 arguments arrive as element-first, arg, arg2, arg3, element, event', calls[0]?.map(String));
  check(pressed.stopped && pressed.defaultPrevented, 'v60.75 data-stop and data-prevent stop and prevent the press');

  const card = el('div', { 'data-open-url': 'https://example.com/a' });
  const badge = el('span', { 'data-action': 'probe', 'data-arg': 'NVDA' }, card);
  calls.length = 0; opened.length = 0;
  fire('click', badge);
  check(calls.length === 1 && opened.length === 0, 'v60.75 a nested action wins over its link card (T1048)');
  fire('click', card);
  check(opened.length === 1 && opened[0][0] === 'https://example.com/a' && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', 'v60.75 a press on the card itself opens its address in a new tab without an opener', opened);
  const anchor = el('a', { href: 'https://example.com/b' }, card);
  opened.length = 0;
  fire('click', anchor);
  check(opened.length === 0, 'v60.75 an anchor inside a link card owns its navigation (LC-34)');

  const backdrop = el('div', { 'data-close-on-outside': 'closeProbe' });
  const inside = el('span', {}, backdrop);
  calls.length = 0;
  fire('click', inside);
  check(calls.length === 0, 'v60.75 a press inside the dialog does not close it');
  fire('click', backdrop);
  check(calls.length === 1 && calls[0][0] === 'closeProbe', 'v60.75 a press on the backdrop itself runs its close action');

  const stray = el('button', { 'data-action': 'windowOnly' });
  calls.length = 0; logs.length = 0;
  fire('click', stray);
  check(calls.length === 0 && logs.includes('warn missing: windowOnly'), 'v60.75 a window function no one registered is not called; the press logs missing', logs);
  let held = null;
  page._aioHoldTap = (node) => { held = node; return true; };
  const waiting = fire('click', stray);
  check(held === stray && waiting.defaultPrevented, 'v60.75 an unresolved press goes to the boot shell hold (_aioHoldTap) while it accepts');
  delete page._aioHoldTap;

  const theme = el('button', { 'data-action': 'showThemeDetail', 'data-arg': 'ai' });
  page._aioThemeDetailErrorToastShown = false;
  fire('click', theme); fire('click', theme);
  check(toasts.length === 1 && logs.some((line) => line === 'error dispatch failed: showThemeDetail'), 'v60.75 a failing theme detail logs and shows its error toast once', { toasts, logs });

  const role = el('span', { 'data-action': 'probe', 'data-arg': 'k', role: 'button', tabindex: '0' });
  calls.length = 0;
  const enter = fire('keydown', role, { key: 'Enter' });
  fire('keydown', role, { key: ' ' });
  fire('keydown', role, { key: 'Enter', repeat: true });
  fire('keydown', role, { key: 'Enter', defaultPrevented: true });
  fire('keydown', button, { key: 'Enter' });
  check(calls.length === 2 && enter.defaultPrevented, 'v60.75 Enter and Space activate a role button once each; repeats, handled keys and native buttons are left alone', calls.length);

  const field = el('input', { 'data-on-enter': 'enterProbe:__value_kr' });
  field.value = ' 005930 ';
  calls.length = 0;
  fire('keydown', field, { key: 'Enter', isComposing: true });
  fire('keydown', field, { key: 'Enter', keyCode: 229 });
  fire('keydown', field, { key: 'Enter', shiftKey: true });
  check(calls.length === 0, 'v60.75 Enter that ends a Korean composition (or Shift+Enter) does not submit');
  const submitted = fire('keydown', field, { key: 'Enter' });
  check(calls[0]?.[1] === '005930.KS' && submitted.defaultPrevented, 'v60.75 data-on-enter __value_kr turns a six-digit code into its .KS symbol', calls[0]);
  field.setAttribute('data-on-enter', 'enterProbe:__value_upper'); field.value = 'nvda';
  fire('keydown', field, { key: 'Enter' });
  field.setAttribute('data-on-enter', 'enterProbe:fixed');
  fire('keydown', field, { key: 'Enter' });
  check(calls[1]?.[1] === 'NVDA' && calls[2]?.[1] === 'fixed', 'v60.75 data-on-enter passes the upper-cased value or the static argument', calls.slice(1));
  field.setAttribute('data-on-enter', 'windowOnly');
  const ignored = fire('keydown', field, { key: 'Enter' });
  check(!ignored.defaultPrevented, 'v60.75 an unresolved data-on-enter name leaves the key alone');

  const select = el('select', { 'data-on-change': 'changeProbe' });
  calls.length = 0;
  const changed = fire('change', select);
  check(calls[0]?.[1] === select && calls[0]?.[2] === changed, 'v60.75 data-on-change gets the element and the event');
  const box = el('input', { 'data-on-input': 'windowOnly' });
  logs.length = 0; errors.length = 0;
  fire('input', box);
  check(logs.includes('error missing data-on-input handler: windowOnly') && errors.length === 1 && errors[0][1] === '입력 핸들러를 찾지 못했습니다: windowOnly', 'v60.75 an unresolved field handler is logged and shown as a data error', { logs, errors });
}

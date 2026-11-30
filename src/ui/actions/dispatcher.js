// The one delegate for markup-named handlers (CSP-strict: no inline onclick). A control names its handler and the
// handler resolves through the action registry (registry.js), never through an arbitrary global.
//   data-action: the handler; data-arg / data-arg2 / data-arg3: static string arguments
//   data-arg-first-el="1": the element first (filterKrSector(this, 'X')); data-pass-el / data-pass-event="1": the
//   element / the event last; data-stop / data-prevent="1": stopPropagation / preventDefault before the call
//   data-open-url: opens the address in a new tab; data-close-on-outside: the handler a press on the backdrop itself runs
//   data-on-enter (handler or handler:arg), data-on-change and data-on-input: the field's keyboard and value handlers
import { resolveAction } from './registry.js';

export function installActionDispatcher(root = globalThis, documentRef = root.document) {
  if (!documentRef || root._aioCoreDispatch) return;
  function normalizeDataActionA11y(scopeRoot) {
    try {
      var scope = scopeRoot && scopeRoot.querySelectorAll ? scopeRoot : documentRef;
      var els = scope.querySelectorAll('[data-action]');
      Array.prototype.forEach.call(els, function(el) {
        var tag = String(el.tagName || '').toUpperCase();
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
        if (!el.getAttribute('aria-label') && !(el.textContent || '').trim()) {
          var name = (el.getAttribute('title') || el.getAttribute('data-arg') || el.getAttribute('data-action') || '').replace(/\s+/g, ' ').trim();
          if (name) el.setAttribute('aria-label', name.slice(0, 120));
        }
      });
    } catch(_) {}
  }
  function dispatch(e) {
    // A nested data-action is the more specific intent (for example a ticker badge inside
    // a clickable news card). Only let the URL owner win when it is the innermost target.
    var actionEl = e.target.closest && e.target.closest('[data-action]');
    var urlEl = e.target.closest && e.target.closest('[data-open-url]');
    // LC-34: an explicit anchor inside a data-open-url card owns its own navigation. Letting the
    // card delegation also fire would open the same article twice (and duplicate the new tab).
    var anchorEl = e.target.closest && e.target.closest('a[href]');
    if (anchorEl) return;
    if (urlEl && (!actionEl || !urlEl.contains(actionEl))) {
      if (urlEl.dataset.stop === '1') e.stopPropagation();
      try { root.open(urlEl.dataset.openUrl, '_blank', 'noopener,noreferrer'); } catch(_){}
      return;
    }
    var outEl = e.target.closest && e.target.closest('[data-close-on-outside]');
    if (outEl && e.target === outEl) {
      var close = resolveAction(outEl.dataset.closeOnOutside, root);
      if (close) { try { close(); } catch(_){} }
      return;
    }
    var el = actionEl;
    if (!el) return;
    var ds = el.dataset;
    var action = ds.action;
    if (!action) return;
    var fn = resolveAction(action, root);
    if (!fn) {
      // run-6 #0: a handler the module graph installs is not there before DOMContentLoaded; the static shell
      // (index.html boot script) holds the tap, says so, and replays it once the modules have run.
      if (typeof root._aioHoldTap === 'function' && root._aioHoldTap(el)) { e.preventDefault(); return; }
      if (root._aioLog) root._aioLog('warn', 'delegate', 'missing: ' + action);
      return;
    }
    if (ds.stop === '1') e.stopPropagation();
    if (ds.prevent === '1') e.preventDefault();
    var args = [];
    if (ds.argFirstEl === '1') args.push(el);
    if ('arg' in ds) args.push(ds.arg);
    if ('arg2' in ds) args.push(ds.arg2);
    if ('arg3' in ds) args.push(ds.arg3);
    if (ds.passEl === '1') args.push(el);
    if (ds.passEvent === '1') args.push(e);
    try { fn.apply(null, args); }
    catch (err) {
      if (root._aioLog) root._aioLog('error', 'delegate', 'dispatch failed: ' + action, { err: String(err && err.message || err) });
      if (action === 'showThemeDetail' && !root._aioThemeDetailErrorToastShown) {
        root._aioThemeDetailErrorToastShown = true;
        try {
          if (typeof root.showToast === 'function') root.showToast('테마 상세를 여는 중 오류가 발생했습니다. 새로고침 후 다시 시도하세요.');
        } catch(_) {}
      }
    }
  }
  // The static shell's boot script holds data-action taps until this flag is set (missing handlers: _aioHoldTap above).
  documentRef.addEventListener('click', dispatch); root._aioCoreDispatch = true;
  // The QA audits ask the same resolver the dispatch uses whether a named handler exists.
  root._aioResolveAction = function(name) { return resolveAction(name, root); };
  if (documentRef.readyState === 'loading') {
    documentRef.addEventListener('DOMContentLoaded', function() { normalizeDataActionA11y(documentRef); }, { once: true });
  } else {
    normalizeDataActionA11y(documentRef);
  }
  try {
    var pendingA11yRoots = [];
    var pendingA11yTimer = null;
    var queueA11yRoot = function(node) {
      if (!node || node.nodeType !== 1 || pendingA11yRoots.indexOf(node) >= 0) return;
      pendingA11yRoots.push(node);
    };
    var mo = new root.MutationObserver(function(records) {
      records.forEach(function(record) {
        Array.prototype.slice.call(record.addedNodes || []).forEach(function(node) {
          if (node && node.nodeType === 1) queueA11yRoot(node);
        });
      });
      if (!pendingA11yRoots.length || pendingA11yTimer) return;
      pendingA11yTimer = setTimeout(function() {
        var roots = pendingA11yRoots.slice();
        pendingA11yRoots.length = 0;
        pendingA11yTimer = null;
        roots.forEach(function(node) { normalizeDataActionA11y(node); });
      }, 50);
    });
    mo.observe(documentRef.documentElement, { childList: true, subtree: true });
  } catch(_) {}
  // Enter/Space keyboard activation for role=button (A11y parity with onclick)
  documentRef.addEventListener('keydown', function(e) {
    if (e.defaultPrevented || e.repeat) return; // The local role-button owner already activated it.
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target.closest && e.target.closest('[data-action]');
    if (!el || (el !== e.target && e.target.closest('button, a[href], input, select, textarea, summary'))) return; // run-4 #9: Enter on 확인 inside the confirm backdrop closed it as a cancel
    if (el.tagName === 'BUTTON' || el.tagName === 'A') return; // native handles
    if (el.getAttribute('role') !== 'button' && !el.hasAttribute('tabindex')) return;
    e.preventDefault();
    dispatch(e);
  });
  documentRef.addEventListener('keydown', function(e) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return; // 229: WebKit's Enter that ends a Korean composition
    var el = e.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('data-on-enter')) return;
    var spec = el.getAttribute('data-on-enter');
    if (!spec) return;
    var colon = spec.indexOf(':');
    var action = colon > 0 ? spec.substring(0, colon) : spec;
    var arg = colon > 0 ? spec.substring(colon + 1) : null;
    var handler = resolveAction(action, root);
    if (!handler) return;
    e.preventDefault();
    try {
      if (arg === '__value_upper') handler(el.value.toUpperCase());
      else if (arg === '__value') handler(el.value);
      else if (arg === '__value_kr') {
        var v = (el.value || '').trim();
        if (/^\d{6}$/.test(v)) v += '.KS';
        handler(v);
      }
      else if (arg != null) handler(arg);
      else handler();
    } catch (err) {
      if (root._aioLog) root._aioLog('error', 'delegate', 'data-on-enter failed: ' + action, { err: String(err && err.message || err) });
    }
  });
  function fieldDispatcher(selector, key, kind, label) {
    return function(e) {
      var el = e.target.closest && e.target.closest(selector);
      if (!el) return;
      var action = el.dataset[key] || '';
      var fn = resolveAction(action, root);
      if (!fn) {
        if (root._aioLog) root._aioLog('error', 'delegate', 'missing ' + kind + ' handler: ' + action);
        if (typeof root.showDataError === 'function') {
          try { root.showDataError('입력 처리', label + ' 핸들러를 찾지 못했습니다: ' + action, 'error'); } catch(_) {}
        }
        return;
      }
      try { fn(el, e); } catch(err) {
        if (root._aioLog) root._aioLog('error', 'delegate', kind + ' failed: ' + action, { err: String(err && err.message || err) });
        if (typeof root.showDataError === 'function') {
          try { root.showDataError('입력 처리', label + ' 핸들러 실행 실패: ' + action, 'error'); } catch(_) {}
        }
      }
    };
  }
  documentRef.addEventListener('change', fieldDispatcher('[data-on-change]', 'onChange', 'data-on-change', '변경'));
  documentRef.addEventListener('input', fieldDispatcher('[data-on-input]', 'onInput', 'data-on-input', '입력'));
}

// The handlers markup may name (data-action, data-on-change, data-on-input, data-on-enter, data-close-on-outside).
// A name resolves only when a module registered it or it is on the classic list, so a renamed function fails the
// gate (scripts/ci-action-registry-check.mjs) instead of killing a button, and injected markup cannot reach any global.
// Each root (window, or a test's stand-in) has its own table.
import { CLASSIC_ACTIONS } from './classic-actions.js';

const tables = new WeakMap();
const classic = new Set(CLASSIC_ACTIONS);

function tableFor(root) {
  let table = tables.get(root);
  if (!table) tables.set(root, (table = new Map()));
  return table;
}

// Returns a release that removes these handlers again, for an owner that installs and disposes.
export function registerActions(actions, root = globalThis) {
  const table = tableFor(root);
  const entries = Object.entries(actions);
  for (const [name, fn] of entries) {
    if (typeof fn !== 'function') throw new TypeError(`action ${name} is not a function`);
    if (classic.has(name)) throw new Error(`action ${name} is on the classic list`);
    const owned = table.get(name);
    if (owned && owned !== fn) throw new Error(`action ${name} is already registered`);
  }
  for (const [name, fn] of entries) table.set(name, fn);
  return () => { for (const [name, fn] of entries) if (table.get(name) === fn) table.delete(name); };
}

// A classic name is looked up when it is dispatched: its script, or a wrapper installed over it, may come later.
export function resolveAction(name, root = globalThis) {
  const fn = tables.get(root)?.get(name);
  if (fn) return fn;
  if (!classic.has(name)) return null;
  const global = root[name];
  return typeof global === 'function' ? global : null;
}

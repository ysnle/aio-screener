// One landing signal (round 11): loaders announce the root key they filled; one `aio:inputsLanded` { keys } per microtask
// beat, and src/ui/route-inputs.js reruns the active route's renders on those keys, so text never depends on arrival order.
const pending = new WeakMap();

export function announceInput(root, key) {
  if (!root || typeof root !== 'object' || !key) return;
  let keys = pending.get(root);
  if (!keys) {
    pending.set(root, (keys = new Set()));
    (typeof root.queueMicrotask === 'function' ? root.queueMicrotask.bind(root) : queueMicrotask)(() => {
      pending.delete(root);
      try { root.dispatchEvent(new (root.CustomEvent || CustomEvent)('aio:inputsLanded', { detail: { keys: [...keys] } })); } catch (_) { /* no events: the data is still there */ }
    });
  }
  keys.add(String(key));
}


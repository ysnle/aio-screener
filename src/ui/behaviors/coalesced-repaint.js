// One repaint per tick for late artifact arrivals. A render that hands a self-repaint to each pending loader on every
// pass lets a joined load call it once per render made so far, and each of those renders joins the loads still pending:
// the renders doubled with each arrival (0.8 s → 8.9 s of main thread on a ticker deep link, measured 2026-12-06).
// The queued mark lives per (owner, key), so closures made by different renders of the same owner share it, and the
// repaint that runs is the newest render's: an older closure firing first must not paint that render's stale inputs.
const slots = new WeakMap();
const SHARED_OWNER = {};

function slotOf(owner, key) {
  const target = owner && (typeof owner === 'object' || typeof owner === 'function') ? owner : SHARED_OWNER;
  let byKey = slots.get(target);
  if (!byKey) slots.set(target, (byKey = new Map()));
  const name = String(key);
  let slot = byKey.get(name);
  if (!slot) byKey.set(name, (slot = { run: null, queued: false }));
  return slot;
}

/** A function that runs the newest `run` for (owner, key) once in the next microtask, however often it is called first. */
export function coalescedRepaint(owner, key, run) {
  const slot = slotOf(owner, key);
  slot.run = run;
  return () => {
    if (slot.queued) return;
    slot.queued = true;
    queueMicrotask(() => { slot.queued = false; slot.run(); });
  };
}

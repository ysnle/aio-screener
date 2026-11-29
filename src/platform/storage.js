/**
 * A prefixed Web Storage store (`aio:<key>`) for screen preferences — the chart's drawings, layers, strategies and plans
 * and the research shell. It degrades to the fallback when storage is denied. The older `aio_<name>` keys (portfolio,
 * watchlists, vault, quota, shell sidebar, proxy cache) keep their names: users already hold data under them, and moving
 * them would need a copy plus reads of both spellings for as long as old browsers exist.
 */
export function createStorageGateway({ storage, prefix = 'aio' } = {}) {
  let backing = storage ?? null;
  if (storage === undefined) {
    try { backing = globalThis.localStorage ?? null; } catch (_) { /* denied browser storage */ }
  }
  const keyFor = (key) => `${prefix}:${String(key)}`;

  function get(key, fallback = null) {
    if (!backing) return fallback;
    try {
      const value = backing.getItem(keyFor(key));
      return value === null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function set(key, value) {
    if (!backing) return false;
    try {
      backing.setItem(keyFor(key), String(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function remove(key) {
    if (!backing) return false;
    try {
      backing.removeItem(keyFor(key));
      return true;
    } catch (_) {
      return false;
    }
  }

  return Object.freeze({ get, set, remove, keyFor });
}

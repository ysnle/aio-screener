// The last two completed sessions of each screen the reader viewed, kept in this browser only, so the next visit can say
// what entered and left. Its own small database: opening `aio-screener-runs` at a new version would block (and fail) while
// another tab holds the run archive open, and a failed upgrade must never touch the archived runs. Not in the portfolio
// backup. Snapshots carry symbols and screen verdicts only, nothing personal.
import { rotateSessionPair } from '../domain/screener/session-diff.js';

export const SESSION_DB_NAME = 'aio-screener-sessions';
export const SESSION_PAIR_LIMIT = 12;

export const sessionPairKey = (snapshot) => `${snapshot.definitionHash}|${snapshot.market}`;

/** The store over this browser's IndexedDB; a browser without one (or one that refuses access) gets an unavailable store. */
export function screenerSessionStoreFor(root) {
  let indexedDB = null;
  try { indexedDB = root?.indexedDB || null; } catch (_) { indexedDB = null; }
  return createScreenerSessionStore({ indexedDB });
}

export function createScreenerSessionStore({ indexedDB, limit = SESSION_PAIR_LIMIT, now = () => Date.now() } = {}) {
  const available = typeof indexedDB?.open === 'function';
  let opening = null;
  // A database left at its version without both stores (created by something else, or an upgrade cut short) is opened
  // once more one version up, so the stores exist.
  const openAt = (version) => new Promise((resolve, reject) => {
    const request = version ? indexedDB.open(SESSION_DB_NAME, version) : indexedDB.open(SESSION_DB_NAME);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('pairs')) db.createObjectStore('pairs', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('recency')) db.createObjectStore('recency', { keyPath: 'key' });
    };
    request.onerror = () => reject(request.error || new Error('SESSION_STORE_OPEN_FAILED'));
    request.onblocked = () => reject(new Error('SESSION_STORE_BLOCKED'));
    request.onsuccess = () => resolve(request.result);
  });
  function open() {
    if (!available) return Promise.reject(new Error('SESSION_STORE_UNAVAILABLE'));
    if (!opening) opening = openAt(null).then((db) => {
      if (db.objectStoreNames.contains('pairs') && db.objectStoreNames.contains('recency')) return db;
      const next = (Number(db.version) || 1) + 1;
      db.close();
      return openAt(next);
    }).then((db) => {
      db.onversionchange = () => { db.close(); opening = null; };
      return db;
    }).catch((error) => { opening = null; throw error; });
    return opening;
  }
  async function transact(mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['pairs', 'recency'], mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error('SESSION_STORE_TRANSACTION_FAILED'));
      try { operation(transaction.objectStore('pairs'), transaction.objectStore('recency'), (value) => { result = value; }); }
      catch (error) { transaction.abort(); reject(error); }
    });
  }
  return Object.freeze({
    available,
    /** Stores the snapshot under the pair rules and returns the kept pair; the least recently viewed screens past the limit go. */
    remember(snapshot) {
      if (!snapshot?.definitionHash || !snapshot.market || !snapshot.sessionDate) return Promise.reject(new Error('SESSION_SNAPSHOT_INVALID'));
      const key = sessionPairKey(snapshot);
      return transact('readwrite', (pairs, recency, setResult) => {
        const read = pairs.get(key);
        read.onsuccess = () => {
          const stored = read.result ? { previous: read.result.previous, current: read.result.current } : null;
          const next = rotateSessionPair(stored, snapshot);
          if (next !== stored) pairs.put({ key, previous: next.previous, current: next.current });
          setResult({ previous: next.previous, current: next.current });
          recency.put({ key, usedAt: now() });
          const all = recency.getAll();
          all.onsuccess = () => {
            const entries = all.result.filter((entry) => entry.key !== key).sort((a, b) => a.usedAt - b.usedAt);
            entries.slice(0, Math.max(0, entries.length + 1 - limit)).forEach((entry) => { pairs.delete(entry.key); recency.delete(entry.key); });
          };
        };
      });
    },
    read(key) {
      return transact('readonly', (pairs, _recency, setResult) => {
        const request = pairs.get(String(key));
        request.onsuccess = () => setResult(request.result ? { previous: request.result.previous, current: request.result.current } : null);
      });
    }
  });
}

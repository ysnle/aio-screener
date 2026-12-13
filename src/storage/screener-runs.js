// Local research inputs, stored only after an explicit workbench run. This is
// separate from personal holdings and never stores credentials or vault data.
// One stored row as the list reads it, or null for a row that is not a run (a partial write, an older shape, a value
// written by hand): one such row threw inside the sort and emptied the whole saved-run list.
export function readableRun(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id) return null;
  const record = entry.record && typeof entry.record === 'object' ? entry.record : null;
  if (!record || !record.run || typeof record.run !== 'object') return null;
  const savedAt = typeof entry.savedAt === 'string' ? entry.savedAt : '';
  const sequence = Number.isFinite(entry.sequence) ? entry.sequence : 0;
  // The list prints the name beside the date, so a run saved without one reads as unnamed rather than 'null'.
  const name = typeof record.definition?.name === 'string' && record.definition.name.trim() ? record.definition.name : '이름 없는 조건';
  return { id: entry.id, savedAt, sequence, name, run: record.run };
}
const newestFirst = (a, b) => b.sequence - a.sequence || b.savedAt.localeCompare(a.savedAt);

export function createScreenerRunArchive({ indexedDB, limit = 5 } = {}) {
  let opening = null;
  const maximum = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 20) : 5;
  function open() {
    if (!indexedDB?.open) return Promise.reject(new Error('SCREEN_ARCHIVE_UNAVAILABLE'));
    if (!opening) opening = new Promise((resolve, reject) => {
      let abandoned = false;
      const request = indexedDB.open('aio-screener-runs', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('runs')) db.createObjectStore('runs', { keyPath: 'id' });
      };
      request.onerror = () => { abandoned = true; reject(request.error || new Error('SCREEN_ARCHIVE_OPEN_FAILED')); };
      request.onblocked = () => { abandoned = true; reject(new Error('SCREEN_ARCHIVE_BLOCKED')); };
      request.onsuccess = () => {
        const db = request.result;
        if (abandoned) { db.close(); return; }
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
    }).catch(error => { opening = null; throw error; });
    return opening;
  }
  async function transact(mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('runs', mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error('SCREEN_ARCHIVE_TRANSACTION_FAILED'));
      try { operation(transaction.objectStore('runs'), value => { result = value; }); }
      catch (error) { transaction.abort(); reject(error); }
    });
  }
  return Object.freeze({
    async put(record) {
      if (!record?.run?.runId || !record.contentHash) throw new Error('SCREEN_ARCHIVE_RECORD_INVALID');
      return transact('readwrite', (store, setResult) => {
        const savedAt = new Date().toISOString();
        const request = store.getAll();
        request.onsuccess = () => {
          const all = Array.isArray(request.result) ? request.result : [];
          const sequence = 1 + Math.max(0, ...all.map(entry => (Number.isFinite(entry?.sequence) ? entry.sequence : 0)));
          // An unreadable row is not counted against the limit and not deleted here: it is left for the list to skip.
          const sorted = all.map(readableRun).filter(entry => entry && entry.id !== record.run.runId).sort(newestFirst);
          sorted.slice(maximum - 1).forEach(entry => store.delete(entry.id));
          store.put({ id: record.run.runId, savedAt, sequence, record });
          setResult({ id: record.run.runId, savedAt, status: 'persisted' });
        };
      });
    },
    async get(id) {
      return transact('readonly', (store, setResult) => {
        const request = store.get(String(id));
        request.onsuccess = () => setResult(request.result?.record || null);
      });
    },
    async list() {
      return transact('readonly', (store, setResult) => {
        const request = store.getAll();
        request.onsuccess = () => setResult((Array.isArray(request.result) ? request.result : [])
          .map(readableRun).filter(Boolean).sort(newestFirst)
          .map(({ id, savedAt, name, run }) => ({ id, savedAt, name, run })));
      });
    },
    async remove(id) { return transact('readwrite', store => { store.delete(String(id)); }); }
  });
}

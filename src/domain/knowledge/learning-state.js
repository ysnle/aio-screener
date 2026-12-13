const STORAGE_KEY = 'aio-knowledge-learning-v1';

function emptyState() {
  return {
    schemaVersion: 'knowledge-learning-state.v1',
    progress: {},
    bookmarks: [],
    notes: {},
    updatedAt: null
  };
}

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function articleId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return id && !['__proto__', 'prototype', 'constructor'].includes(id) ? id : null;
}

function copyEntries(value) {
  return Object.fromEntries(Object.entries(record(value)).map(([id, entry]) => [id, { ...record(entry) }]));
}

function freezeEntries(value) {
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([id, entry]) => [id, Object.freeze({ ...record(entry) })])));
}

// The stored state, or null when there is none or it cannot be read as this schema.
function readStored(storage, key) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    const parsed = JSON.parse(storage.getItem(key) || 'null');
    if (!parsed || parsed.schemaVersion !== 'knowledge-learning-state.v1') return null;
    return {
      schemaVersion: 'knowledge-learning-state.v1',
      progress: copyEntries(parsed.progress),
      bookmarks: [...new Set((Array.isArray(parsed.bookmarks) ? parsed.bookmarks : []).map(articleId).filter(Boolean))],
      notes: copyEntries(parsed.notes),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
    };
  } catch {
    return null;
  }
}

function safeRead(storage, key) {
  return readStored(storage, key) || emptyState();
}

export function createLearningState({ storage = null, key = STORAGE_KEY, now = () => new Date().toISOString() } = {}) {
  let state = safeRead(storage, key);
  let persistence = storage ? 'not-attempted' : 'memory-only';
  // Changes a failed save left only in memory. Each later change re-reads storage and replays these over it, so a save
  // that works again neither drops them nor overwrites what another tab stored in between.
  let unsaved = [];
  // P29-LEARNING-01: another tab writes the same key. Each change starts from what is stored now (when it reads as this
  // schema) with this tab's unsaved changes replayed on top.
  const latest = () => {
    const stored = readStored(storage, key);
    if (!stored) return;
    state = stored;
    for (const change of unsaved) change(state);
  };
  const apply = (change) => {
    latest();
    change(state);
    state = { ...state, updatedAt: now() };
    let saved = false;
    if (typeof storage?.setItem === 'function') {
      try { storage.setItem(key, JSON.stringify(state)); saved = true; }
      catch { saved = false; }
    }
    persistence = saved ? 'saved' : 'memory-only';
    unsaved = saved ? [] : [...unsaved, change];
    return snapshot();
  };
  const snapshot = () => Object.freeze({
    ...state,
    persistence,
    progress: freezeEntries(state.progress),
    bookmarks: Object.freeze([...state.bookmarks]),
    notes: freezeEntries(state.notes),
    retrieval: Object.freeze({})
  });
  function markViewedMany(inputIds) {
    const ids = (Array.isArray(inputIds) ? inputIds : []).map(articleId).filter(Boolean);
    if (!ids.length) return snapshot();
    const at = now();
    return apply((target) => { for (const id of ids) target.progress[id] = { ...(target.progress[id] || {}), viewed: true, viewedAt: at }; });
  }
  return Object.freeze({
    snapshot,
    markViewed(inputId) {
      return markViewedMany([inputId]);
    },
    // Several documents at once, one write (the research shelf's older opened list joins here once).
    markViewedMany,
    setProgress(inputId, progress) {
      const id = articleId(inputId);
      if (!id || progress == null || typeof progress !== 'object' || Array.isArray(progress)) return snapshot();
      const at = now();
      return apply((target) => { target.progress[id] = { ...(target.progress[id] || {}), ...progress, updatedAt: at }; });
    },
    toggleBookmark(inputId) {
      const id = articleId(inputId);
      if (!id) return snapshot();
      // The toggle is decided once, against the state this tab sees now; a replay sets the same result.
      latest();
      const on = !state.bookmarks.includes(id);
      return apply((target) => { target.bookmarks = on ? [...target.bookmarks.filter((entry) => entry !== id), id] : target.bookmarks.filter((entry) => entry !== id); });
    },
    setNote(inputId, note) {
      const id = articleId(inputId);
      if (!id) return snapshot();
      const value = String(note ?? '').trim();
      const at = now();
      return apply((target) => { if (value) target.notes[id] = { value, updatedAt: at }; else delete target.notes[id]; });
    },
  });
}

export { STORAGE_KEY };

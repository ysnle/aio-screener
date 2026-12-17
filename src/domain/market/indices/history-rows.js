// v59.70 (data audit R2): the one reader and writer of public-data/history.json's shape. 93% of the file (4.4 of 4.7 MB)
// was per-field provenance repeated on every row. history.v2 keeps one field dictionary for the values a field shares
// on every row (source, sourceKind, allowedUse, rule, universe, marketSession — not freshness metadata) and one
// `checkedAt` per field in place of fetchedAt + lastSuccessfulAt (the same instant on every row so far; both stay when
// they differ). The freshness rule (aio-freshness.v1, actions-reliability): observedAt is the value's own observation
// time and stays on the row; sessionDate is the row's basisSession and keeps its name; checkedAt maps to fetchedAt and
// lastSuccessfulAt. Workflow-level freshness lives in public-data/freshness/<workflow>.json and is not repeated here.
//
// Every reader expands through readHistoryRows(), which returns the v1 rows exactly (an array payload is v1 already),
// so no consumer reads the stored shape. scripts/ci-history-access-check.mjs fails a reader that parses the file itself.
//
// history.v3 (field-profile table). history.v2 still repeated ~17 KB of provenance on each recent row (4,401,761 B at 420
// rows on 2026-12-10, heading past the 5.6 MB boot budget). In v3 a field's meta is { p, ...the keys that differ per row };
// payload.profiles[p] is { k: the meta's keys in their order, v: the values every meta of that profile shares }. The writer
// picks the per-row keys from the data (observedAt and sessionDate always, any key with more than
// HISTORY_ROW_KEY_MIN_DISTINCT distinct values); the reader needs no key list: a key the stored meta holds wins, the rest
// come from profile.v. A check time (fetchedAt === lastSuccessfulAt, canonical ISO) is stored as checkedAt = milliseconds
// after the row's base, fieldMeta['@'].checkedAt. Anything that does not fit is kept verbatim: a meta as [meta], a
// whole fieldMeta as { '@': { raw } }. The expanded rows equal the v1 rows down to JSON.stringify (key order included).
// The stored paths the freshness ledger reads (src/data/contracts/artifact-freshness.js: rows.*.fieldMeta.*.checkedAt,
// rows.-1.fieldMeta.<field>.sessionDate) hold in both shapes.
//
// Two-step switch. Release one ships this reader (v1, v2, v3) while producers keep writing v2, because a tab still running
// the previous reader answers an unknown schemaVersion with no rows (its home and index screens then show history as not
// loaded). Release two changes HISTORY_WRITE_SCHEMA to HISTORY_SCHEMA_V3 and nothing else. Before that change, confirm
// (1) the live site serves a release that contains this reader (version.json on the site is this release or later) and
// has done so for at least a day, so open tabs have seen the new-version notice (src/app/deploy-revision.js) and the
// service worker has rotated its shell cache; (2) node scripts/ci-history-access-check.mjs and
// node scripts/ci-history-field-time-contract-check.mjs pass with the constant changed; (3) after the first refresh-data
// run, public-data/freshness/refresh-data.json has no contractDrift on history.json and the live home screen loads history.
export const HISTORY_SCHEMA_V2 = 'history.v2';
export const HISTORY_SCHEMA_V3 = 'history.v3';
/** The shape producers write. See "Two-step switch" above before changing it. */
export const HISTORY_WRITE_SCHEMA = HISTORY_SCHEMA_V2;
export const HISTORY_ROW_KEY_MIN_DISTINCT = 16;
const ROW_KEYS = Object.freeze(['observedAt', 'sessionDate']); // always on the row: the freshness ledger reads them in place
const BASE = '@';
const CHECK_KEYS = Object.freeze(['fetchedAt', 'lastSuccessfulAt']);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonicalMs = (value) => {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : null;
};
export const HISTORY_DICTIONARY_KEYS = Object.freeze(['source', 'sourceKind', 'allowedUse', 'rule', 'universe', 'marketSession']);
const ABSENT = '-'; // a dictionary key this row's meta does not carry

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

function expandMeta(defaults, meta) {
  if (!meta || typeof meta !== 'object') return meta;
  const { checkedAt, [ABSENT]: absent = [], ...rest } = meta;
  const out = {};
  for (const key of HISTORY_DICTIONARY_KEYS) if (defaults && key in defaults && !absent.includes(key)) out[key] = defaults[key];
  Object.assign(out, rest);
  if (checkedAt !== undefined) {
    if (!('fetchedAt' in out)) out.fetchedAt = checkedAt;
    if (!('lastSuccessfulAt' in out)) out.lastSuccessfulAt = checkedAt;
  }
  return out;
}

function readProfiledRows(payload) {
  const profiles = Array.isArray(payload.profiles) ? payload.profiles : [];
  return payload.rows.map((row) => {
    if (!plain(row) || !plain(row.fieldMeta) || !plain(row.fieldMeta[BASE])) return row;
    const { [BASE]: at, ...stored } = row.fieldMeta;
    if (own(at, 'raw')) return { ...row, fieldMeta: at.raw };
    const base = Date.parse(at.checkedAt);
    const fieldMeta = {};
    for (const [field, meta] of Object.entries(stored)) {
      if (Array.isArray(meta)) { fieldMeta[field] = meta[0]; continue; }
      const profile = profiles[meta?.p];
      if (!profile) throw new Error(`history.v3 ${row.date} ${field}: no profile ${meta?.p}`);
      const checked = typeof meta.checkedAt === 'number' ? new Date(base + meta.checkedAt).toISOString() : undefined;
      const out = {};
      for (const key of profile.k) out[key] = own(meta, key) ? meta[key] : checked !== undefined && CHECK_KEYS.includes(key) ? checked : profile.v[key];
      fieldMeta[field] = out;
    }
    return { ...row, fieldMeta };
  });
}

function compactProfiledRows(list) {
  const distinct = new Map();
  for (const row of list) for (const meta of Object.values(plain(row) && plain(row.fieldMeta) ? row.fieldMeta : {})) {
    if (!plain(meta)) continue;
    for (const [key, value] of Object.entries(meta)) {
      if (!distinct.has(key)) distinct.set(key, new Set());
      distinct.get(key).add(JSON.stringify(value));
    }
  }
  const onRow = (key) => ROW_KEYS.includes(key) || distinct.get(key).size > HISTORY_ROW_KEY_MIN_DISTINCT;
  const verbatim = (meta) => !plain(meta) || own(meta, 'p') || own(meta, 'checkedAt');
  const profiles = [];
  const profileIndex = new Map();
  const rows = list.map((row) => {
    if (!row || typeof row !== 'object' || !row.fieldMeta) return row;
    if (!plain(row.fieldMeta) || own(row.fieldMeta, BASE)) return { ...row, fieldMeta: { [BASE]: { raw: row.fieldMeta } } };
    const checks = new Map();
    for (const [field, meta] of Object.entries(row.fieldMeta)) {
      if (verbatim(meta) || !own(meta, 'fetchedAt') || !own(meta, 'lastSuccessfulAt') || meta.fetchedAt !== meta.lastSuccessfulAt) continue;
      const ms = canonicalMs(meta.fetchedAt);
      if (ms !== null) checks.set(field, ms);
    }
    const base = checks.size ? Math.min(...checks.values()) : null;
    const fieldMeta = { [BASE]: base === null ? {} : { checkedAt: new Date(base).toISOString() } };
    for (const [field, meta] of Object.entries(row.fieldMeta)) {
      if (verbatim(meta)) { fieldMeta[field] = [meta]; continue; }
      const checked = checks.get(field);
      const k = Object.keys(meta);
      const v = {};
      const out = {};
      for (const key of k) {
        if (checked !== undefined && CHECK_KEYS.includes(key)) continue;
        if (onRow(key)) out[key] = meta[key]; else v[key] = meta[key];
      }
      const id = JSON.stringify([k, v]);
      if (!profileIndex.has(id)) { profileIndex.set(id, profiles.length); profiles.push({ k, v }); }
      fieldMeta[field] = { p: profileIndex.get(id), ...out, ...(checked === undefined ? {} : { checkedAt: checked - base }) };
    }
    return { ...row, fieldMeta };
  });
  return { schemaVersion: HISTORY_SCHEMA_V3, profiles, rows };
}

/** history.json payload (v1 array, history.v2 or history.v3 object) → the v1 rows. Anything else is no rows. */
export function readHistoryRows(payload, { deferMeta = false } = {}) {
  if (Array.isArray(payload)) return payload;
  if (payload && payload.schemaVersion === HISTORY_SCHEMA_V3 && Array.isArray(payload.rows)) return readProfiledRows(payload);
  if (!payload || payload.schemaVersion !== HISTORY_SCHEMA_V2 || !Array.isArray(payload.rows)) return [];
  const dictionary = payload.fieldDictionary || {};
  function expand(fields) {
    const result = {};
    for (const [field, meta] of Object.entries(fields)) result[field] = expandMeta(dictionary[field], meta);
    return result;
  }
  return payload.rows.map((row) => {
    if (!row || typeof row !== 'object' || !row.fieldMeta) return row;
    if (!deferMeta) return { ...row, fieldMeta: expand(row.fieldMeta) };
    // Charts usually need prices alone. Decode provenance once on first access, even for frozen rows.
    let packed = row.fieldMeta;
    let decoded;
    return { ...row, get fieldMeta() {
      if (packed) {
        decoded = expand(packed);
        packed = null;
      }
      return decoded;
    } };
  });
}

/** The v1 rows → the stored payload (HISTORY_WRITE_SCHEMA unless a schema is named); readHistoryRows() of it equals rows. */
export function compactHistoryRows(rows = [], { schema = HISTORY_WRITE_SCHEMA } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  if (schema === HISTORY_SCHEMA_V3) return compactProfiledRows(list);
  if (schema !== HISTORY_SCHEMA_V2) throw new Error(`unknown history schema: ${schema}`);
  // The field dictionary: per field and key, the value most rows carry.
  const counts = {};
  for (const row of list) for (const [field, meta] of Object.entries(row?.fieldMeta || {})) {
    if (!meta || typeof meta !== 'object') continue;
    for (const key of HISTORY_DICTIONARY_KEYS) {
      if (!(key in meta)) continue;
      const slot = ((counts[field] ||= {})[key] ||= new Map());
      const id = JSON.stringify(meta[key]);
      slot.set(id, (slot.get(id) || 0) + 1);
    }
  }
  const fieldDictionary = {};
  for (const field of Object.keys(counts).sort()) {
    const entry = {};
    for (const key of HISTORY_DICTIONARY_KEYS) {
      const slot = counts[field][key];
      if (!slot) continue;
      const [id] = [...slot.entries()].sort((a, b) => b[1] - a[1])[0];
      entry[key] = JSON.parse(id);
    }
    fieldDictionary[field] = entry;
  }
  const compactRows = list.map((row) => {
    if (!row || typeof row !== 'object' || !row.fieldMeta) return row;
    const fieldMeta = {};
    for (const [field, meta] of Object.entries(row.fieldMeta)) {
      if (!meta || typeof meta !== 'object') { fieldMeta[field] = meta; continue; }
      const defaults = fieldDictionary[field] || {};
      const out = {};
      const absent = [];
      for (const [key, value] of Object.entries(meta)) {
        if (HISTORY_DICTIONARY_KEYS.includes(key) && key in defaults && same(value, defaults[key])) continue;
        out[key] = value;
      }
      for (const key of Object.keys(defaults)) if (!(key in meta)) absent.push(key);
      if (absent.length) out[ABSENT] = absent;
      if ('fetchedAt' in out && 'lastSuccessfulAt' in out && out.fetchedAt === out.lastSuccessfulAt && !('checkedAt' in out)) {
        out.checkedAt = out.fetchedAt;
        delete out.fetchedAt;
        delete out.lastSuccessfulAt;
      }
      fieldMeta[field] = out;
    }
    return { ...row, fieldMeta };
  });
  return { schemaVersion: HISTORY_SCHEMA_V2, fieldDictionary, rows: compactRows };
}

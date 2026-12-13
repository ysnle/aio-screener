import { legacyCashCurrency, normalizeCashBalances } from './portfolio-cash.js';
import { journalIntake, normalizeJournal } from '../domain/portfolio/trade-journal.js';

/**
 * Full personal-data backup bundle (P1316/R661).
 *
 * The old export wrote only the positions array. The account ledger, FX legs, cash,
 * declared assumptions, trade journal and watchlists live under separate keys and
 * were silently lost on a device change — and would all be lost on any origin move,
 * because browser storage does not follow a new address. One versioned bundle carries
 * every personal section; import replaces each section it declares.
 *
 * Pure: the classic shell supplies a snapshot (already-decrypted runtime values) and
 * the section normalizers, so this module is testable without a browser. It never
 * reads storage, never touches the Vault, and never exports API keys or PINs.
 */

export const BACKUP_FORMAT = 'aio-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_SECTIONS = Object.freeze(['positions', 'ledger', 'fxLegs', 'cash', 'cashBalances', 'assumptions', 'journal', 'trades', 'watchlists', 'activeWatchlistId']);

const TICKER_RE = /^[A-Z0-9.\-^=]{1,12}$/i;
const MAX_JOURNAL = 80;
const CURRENCY_RE = /^[A-Z]{3}$/i;

// Same acceptance rule as the pre-P1316 import (v46.9 schema + XSS trimming).
export function sanitizePositions(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((p) => p && typeof p.ticker === 'string' && TICKER_RE.test(p.ticker.trim()))
    .map((p) => {
      const out = { ...p, ticker: p.ticker.trim().toUpperCase() };
      if (out.memo) out.memo = String(out.memo).slice(0, 200);
      if (out.note) out.note = String(out.note).slice(0, 200);
      out.qty = Number.isFinite(Number(out.qty)) ? Number(out.qty) : 0;
      // v59.45 (PASS27 P27-IMPORT-01): an unreadable or empty cost is unknown, not a ₩0 purchase — 'nonsense' became cost 0
      // and the P&L read +100%. The field is left absent (the readers already treat an absent cost as missing); a number,
      // 0 included, is kept as written.
      if (out.cost == null || String(out.cost).trim() === '' || !Number.isFinite(Number(out.cost))) delete out.cost;
      else out.cost = Number(out.cost);
      // A currency is a three-letter code or absent — the legacy table renders it as markup.
      for (const field of ['costCurrency', 'currency']) {
        if (field in out && !(typeof out[field] === 'string' && CURRENCY_RE.test(out[field].trim()))) delete out[field];
        else if (field in out) out[field] = out[field].trim().toUpperCase();
      }
      return out;
    })
    // The add form refuses qty <= 0 and a negative cost; an imported file is held to the same rule.
    .filter((p) => p.qty > 0 && !(p.cost < 0));
}

function sanitizeJournal(raw) {
  return (Array.isArray(raw) ? raw : [])
    // v59.45 (PASS27): a finite ts outside the Date range (1e20) threw from toISOString and escaped the parser.
    .filter((e) => e && typeof e.note === 'string' && e.note.trim() && Number.isFinite(new Date(Number(e.ts)).getTime()))
    .slice(0, MAX_JOURNAL)
    .map((e) => ({
      ts: Number(e.ts),
      date: typeof e.date === 'string' ? e.date.slice(0, 40) : new Date(Number(e.ts)).toISOString(),
      note: e.note.slice(0, 2000),
      tickers: (Array.isArray(e.tickers) ? e.tickers : []).filter((t) => typeof t === 'string' && TICKER_RE.test(t)).slice(0, 50)
    }));
}

// A list id that repeats after trimming keeps its first list (the active id names one list).
function sanitizeWatchlists(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : [])
    .filter((l) => l && typeof l.id === 'string' && l.id.trim() && typeof l.name === 'string' && l.name.trim())
    .filter((l) => { const id = l.id.trim().slice(0, 64); if (seen.has(id)) return false; seen.add(id); return true; })
    .slice(0, 50)
    .map((l) => ({
      ...l,
      id: l.id.trim().slice(0, 64),
      name: l.name.trim().slice(0, 50),
      // The live owner stores {sym,note,addedAt}; legacy strings become that shape.
      tickers: (Array.isArray(l.tickers) ? l.tickers : []).map((t) => {
        const raw = typeof t === 'string' ? { sym: t } : t;
        if (!raw || typeof raw.sym !== 'string' || !TICKER_RE.test(raw.sym.trim())) return null;
        const item = { sym: raw.sym.trim().toUpperCase(), note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : '' };
        if (typeof raw.addedAt === 'number' && Number.isFinite(raw.addedAt) && raw.addedAt >= 0) item.addedAt = raw.addedAt;
        return item;
      }).filter(Boolean).slice(0, 200)
    }));
}

function sanitizeCash(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? String(n) : null;
}

// Cash is one balance per currency. A bundle written before v57.81 carries one `cash` value; it becomes one
// balance in the currency that bundle declared (cash currency, else base — the same rule as the storage migration).
// Neither present stays null, so a restore clears cash exactly as the old restore removed the key.
function sanitizeCashBalances(raw) {
  if (Array.isArray(raw.cashBalances) || (raw.cashBalances && typeof raw.cashBalances === 'object')) return normalizeCashBalances(raw.cashBalances);
  const legacy = sanitizeCash(raw.cash);
  const currency = legacyCashUnit(raw);
  if (legacy == null || !currency) return null;
  return normalizeCashBalances([{ currency, amount: legacy }]);
}
function legacyCashUnit(raw) {
  const assumptions = raw.assumptions && typeof raw.assumptions === 'object' ? raw.assumptions : {};
  return legacyCashCurrency({ cashCurrency: assumptions.cashCurrency, baseCurrency: assumptions.baseCurrency });
}
// A legacy `cash` value with no declared currency has no unit: it is not a balance, and it is not dropped either. The
// restore writes it back under the legacy key as it was, where the storage read holds it for the reader to place.
function legacyHeldCash(raw) {
  if (Array.isArray(raw.cashBalances) || (raw.cashBalances && typeof raw.cashBalances === 'object')) return null;
  const legacy = sanitizeCash(raw.cash);
  return legacy != null && !legacyCashUnit(raw) ? legacy : null;
}

// Assumptions are stored as the raw declared text; keep only values the owning
// normalizer accepts, so an invalid declaration is never resurrected by a restore.
function sanitizeAssumptions(raw, deps) {
  const out = {};
  const kinds = deps.assumptionKinds || {};
  const src = raw && typeof raw === 'object' ? raw : {};
  Object.keys(kinds).forEach((name) => {
    const value = src[name];
    if (value == null || String(value).trim() === '') return;
    const normalize = deps.assumptionNormalizers && deps.assumptionNormalizers[kinds[name]];
    if (typeof normalize !== 'function' || normalize(value) == null) return;
    out[name] = kinds[name] === 'currency' ? normalize(value) : String(value).trim();
  });
  return out;
}

export function countBackupContents(contents = {}) {
  const ledger = contents.ledger;
  const ledgerEntries = ledger ? ((ledger.transactions || []).length + (ledger.valuations || []).length) : 0;
  const counts = {
    positions: (contents.positions || []).length,
    ledgerEntries,
    fxLegs: (contents.fxLegs || []).length,
    // The balances a restore writes (a parsed legacy single value is already one balance); the raw `cash` is not written.
    // An old single value with no unit (no balance list beside it) is still cash the file carries.
    cash: (contents.cashBalances || []).length + (contents.cashBalances == null && contents.cash != null ? 1 : 0),
    assumptions: Object.keys(contents.assumptions || {}).length,
    journal: (contents.journal || []).length,
    // 매매일지: trades plus one for a declared rule set (rules alone are worth keeping). A bundle without the section
    // leaves the stored journal as it is (js/aio-workspace.js restore).
    trades: (contents.trades?.trades || []).length + (Object.values(contents.trades?.rules || {}).some((value) => value != null) ? 1 : 0),
    watchlists: (contents.watchlists || []).length
  };
  // A declared ledger with coverage flags but no entries is still a declaration worth keeping.
  counts.total = Object.values(counts).reduce((sum, n) => sum + n, 0) + (ledger && !ledgerEntries ? 1 : 0);
  return counts;
}

export function describeBackupCounts(counts) {
  return [
    `포지션 ${counts.positions}`,
    `원장 ${counts.ledgerEntries}`,
    `환율 ${counts.fxLegs}`,
    `현금 ${counts.cash ? `${counts.cash}개 통화` : '없음'}`,
    `가정 ${counts.assumptions}`,
    `일지 ${counts.journal}`,
    ...(counts.trades ? [`매매일지 ${counts.trades}`] : []),
    `관심목록 ${counts.watchlists}`
  ].join(' · ');
}

const NAMED_SYMBOLS = 5;
const tickerCount = (rows) => new Set((Array.isArray(rows) ? rows : []).map((row) => String(row?.ticker || '').trim().toUpperCase()).filter(Boolean)).size;

/**
 * The import confirmation: what comes in (the first symbols by name, then 외 N종목; a bundle adds its section counts),
 * how many held symbols it replaces, and what the file changed on the way in. `held` is the current book (read here,
 * never kept); `mergedText` is the duplicate-row note from the holding-merge owner.
 */
export function describeImportConfirm(parsed, { held = [], mergedText = '' } = {}) {
  const symbols = (parsed?.contents?.positions || []).map((row) => row.ticker);
  const named = symbols.length
    ? `${symbols.slice(0, NAMED_SYMBOLS).join(', ')}${symbols.length > NAMED_SYMBOLS ? ` 외 ${symbols.length - NAMED_SYMBOLS}종목` : ''}`
    : '';
  const bundle = parsed?.kind === 'bundle';
  const heldCount = tickerCount(held);
  const adj = parsed?.adjustments || {};
  const dropped = (n, text) => (n > 0 ? text.replace('#', n) : '');
  const changed = [
    dropped(adj.positionsDropped, '읽을 수 없는 포지션 #개 제외'),
    dropped(adj.positionsCostUnknown, '매수 단가 없는 포지션 #개는 단가 미확인'),
    dropped(adj.ledgerDropped, '읽을 수 없는 원장 항목 #개 제외(포함 범위 선언 해제)'),
    dropped(adj.fxLegsDropped, '읽을 수 없는 환율 #개 제외'),
    dropped(adj.cashDropped, '읽을 수 없는 현금 #개 제외'),
    adj.cashUndeclared != null ? `통화가 없는 예전 현금 ${Number(adj.cashUndeclared).toLocaleString('en-US', { maximumFractionDigits: 2 })}은 합계에서 빼고 보관` : '',
    dropped(adj.assumptionsDropped, '읽을 수 없는 가정 #개 제외'),
    dropped(adj.journalDropped, '일지 #개 제외'),
    dropped(adj.tradesDropped, '읽을 수 없는 매매일지 #건 제외'),
    dropped(adj.tradeIdsRenamed, '겹치는 매매일지 번호 #건은 새 번호로'),
    dropped(adj.watchlistsDropped, '읽을 수 없거나 겹치는 관심목록 #개 제외'),
    dropped(adj.watchlistSymbolsDropped, '관심목록의 읽을 수 없는 종목 #개 제외'),
    mergedText || ''
  ].filter(Boolean).join(', ');
  return [
    bundle ? `전체 백업(${describeBackupCounts(parsed.counts || countBackupContents(parsed.contents))})을 가져옵니다.` : `포지션 ${symbols.length}개를 가져옵니다.`,
    named ? `들어올 종목: ${named}.` : '들어올 종목은 없습니다.',
    heldCount > 0 ? `지금 보유 ${heldCount}종목이 대체됩니다${bundle ? ', 다른 기록도 파일 내용으로 바뀝니다' : ''}.` : (bundle ? '기록은 파일 내용으로 바뀝니다.' : ''),
    changed ? `파일에서 바뀐 점: ${changed}.` : '',
    '가져오시겠습니까?'
  ].filter(Boolean).join(' ');
}

// Remind once there is something to lose and no backup within 30 days; an unreadable time counts as never.
// `recordCount` is every section the backup file carries (countBackupContents(...).total), not only the holdings: a
// ledger, journal or watchlist with no holding is still lost with the browser's storage.
export const BACKUP_REMINDER_DAYS = 30;
export function backupReminder({ lastBackupAt, recordCount, now = Date.now() } = {}) {
  if (!(recordCount > 0)) return null;
  const last = Date.parse(lastBackupAt || '');
  if (!Number.isFinite(last) || last > now) return { days: null, text: '아직 백업이 없습니다. 기록을 지우면 사라지니 \'내보내기\'로 저장해 두세요.' };
  const days = Math.floor((now - last) / 86_400_000);
  return days >= BACKUP_REMINDER_DAYS ? { days, text: `마지막 백업이 ${days}일 전입니다. '내보내기'로 저장해 두세요.` } : null;
}

export function buildPortfolioBackup(snapshot = {}, meta = {}) {
  const contents = {
    positions: Array.isArray(snapshot.positions) ? snapshot.positions : [],
    ledger: snapshot.ledger && typeof snapshot.ledger === 'object' ? snapshot.ledger : null,
    fxLegs: Array.isArray(snapshot.fxLegs) ? snapshot.fxLegs : [],
    cash: snapshot.cash == null ? null : String(snapshot.cash),
    cashBalances: Array.isArray(snapshot.cashBalances) ? normalizeCashBalances(snapshot.cashBalances).map((row) => ({ ...row })) : null,
    assumptions: snapshot.assumptions && typeof snapshot.assumptions === 'object' ? { ...snapshot.assumptions } : {},
    journal: Array.isArray(snapshot.journal) ? snapshot.journal : [],
    trades: snapshot.trades && typeof snapshot.trades === 'object' ? normalizeJournal(snapshot.trades) : null,
    watchlists: Array.isArray(snapshot.watchlists) ? snapshot.watchlists : [],
    activeWatchlistId: typeof snapshot.activeWatchlistId === 'string' && snapshot.activeWatchlistId ? snapshot.activeWatchlistId : null
  };
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: meta.exportedAt || new Date().toISOString(),
    appVersion: meta.appVersion || null,
    origin: meta.origin || null,
    counts: countBackupContents(contents),
    contents
  };
}

/**
 * Parse an imported file. Accepts the pre-P1316 positions array (kind 'positions',
 * positions only — other sections untouched) or a v1 bundle (kind 'bundle', every
 * section replaced). deps: { normalizeLedger, normalizeFxLegs, assumptionKinds,
 * assumptionNormalizers }.
 */
export function parsePortfolioBackup(text, deps = {}) {
  let data;
  try { data = typeof text === 'string' ? JSON.parse(text) : text; } catch (_) { return { ok: false, reason: 'invalid-json' }; }
  // v59.45 (PASS27): a well-formed file whose contents a normalizer cannot handle is a refused file, not an exception.
  try { return parseBackupData(data, deps); } catch (_) { return { ok: false, reason: 'invalid-contents' }; }
}

// v59.45 (PASS27 P27-IMPORT-01): what the import changed on the way in — rows dropped or a cost left unknown — so the
// confirmation can name it instead of showing only the counts that survived.
function positionAdjustments(raw, merged) {
  const list = Array.isArray(raw) ? raw : [];
  const kept = sanitizePositions(list);
  const costUnknown = kept.filter((p) => !('cost' in p)).length;
  return { positionsDropped: list.length - kept.length, positionsCostUnknown: costUnknown, positionsMerged: merged.notes };
}

// One row per ticker. A file that lists a ticker twice is merged by deps.mergePositions
// (src/domain/portfolio/holding-merge.js mergeDuplicatePositions: quantities add, the price is the weighted average,
// target weights add) so the backtest and the risk estimate read the same book; the confirmation names each merged
// ticker (adjustments.positionsMerged). The shell's import loads the merge first (window._aioHoldingMerge), so it stays
// out of the boot set; a caller without it gets the rows as written and no merge notes.
function importedPositions(raw, deps) {
  const kept = sanitizePositions(raw);
  return typeof deps.mergePositions === 'function' ? deps.mergePositions(kept) : { positions: kept, notes: [] };
}

// The shell (js/aio-workspace.js importPortfolio) names these in the confirmation.
// Preview and migration callers can inspect individual sections. A full replacement needs
// every section the shell would clear. Older v1 files use scalar cash and leave trades alone.
function completeForRestore(raw) {
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  return ['positions', 'fxLegs', 'journal', 'watchlists'].every(key => Array.isArray(raw[key]))
    && (raw.ledger === null || record(raw.ledger)) && record(raw.assumptions)
    && (raw.activeWatchlistId === null || typeof raw.activeWatchlistId === 'string')
    && (raw.cash === null || (['string', 'number'].includes(typeof raw.cash) && sanitizeCash(raw.cash) !== null))
    && (raw.cashBalances == null || Array.isArray(raw.cashBalances))
    && (raw.trades == null || record(raw.trades));
}

function parseBackupData(data, deps) {
  if (Array.isArray(data)) {
    const merged = importedPositions(data, deps);
    const positions = merged.positions;
    if (!positions.length) return { ok: false, reason: 'no-valid-positions' };
    return { ok: true, kind: 'positions', contents: { positions }, counts: countBackupContents({ positions }), adjustments: positionAdjustments(data, merged) };
  }
  if (!data || typeof data !== 'object' || data.format !== BACKUP_FORMAT) return { ok: false, reason: 'unknown-format' };
  if (data.version !== BACKUP_VERSION) return { ok: false, reason: 'unsupported-version' };
  const raw = data.contents && typeof data.contents === 'object' ? data.contents : {};
  if (deps.replaceAll && !completeForRestore(raw)) return { ok: false, reason: 'incomplete-bundle' };
  const normalizeLedger = typeof deps.normalizeLedger === 'function' ? deps.normalizeLedger : () => null;
  const normalizeFxLegs = typeof deps.normalizeFxLegs === 'function' ? deps.normalizeFxLegs : () => [];
  const watchlists = sanitizeWatchlists(raw.watchlists);
  const activeId = typeof raw.activeWatchlistId === 'string' && watchlists.some((l) => l.id === raw.activeWatchlistId) ? raw.activeWatchlistId : null;
  const merged = importedPositions(raw.positions, deps);
  // One intake of the trade journal: the restore writes its journal and the confirm names its dropped and renamed rows.
  const tradeIntake = raw.trades && typeof raw.trades === 'object' ? journalIntake(raw.trades) : null;
  const contents = {
    positions: merged.positions,
    ledger: normalizeLedger(raw.ledger),
    fxLegs: normalizeFxLegs(raw.fxLegs),
    cash: sanitizeCash(raw.cash),
    cashBalances: sanitizeCashBalances(raw),
    cashLegacyHeld: legacyHeldCash(raw),
    assumptions: sanitizeAssumptions(raw.assumptions, deps),
    journal: sanitizeJournal(raw.journal),
    trades: tradeIntake ? tradeIntake.journal : null,
    watchlists,
    activeWatchlistId: activeId
  };
  const counts = countBackupContents(contents);
  if (counts.total === 0) return { ok: false, reason: 'empty-bundle' };
  return { ok: true, kind: 'bundle', contents, counts, adjustments: sectionAdjustments(raw, contents, merged, deps, tradeIntake), exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null };
}

// What each section lost on the way in, counted against the normalized snapshot the restore writes, so the confirm names
// every section that changed rather than only positions and the ledger.
function sectionAdjustments(raw, contents, merged, deps, tradeIntake) {
  const len = (value) => (Array.isArray(value) ? value.length : 0);
  const rawLedgerRows = raw.ledger && typeof raw.ledger === 'object' ? len(raw.ledger.transactions) + len(raw.ledger.valuations) : 0;
  const ledgerRows = contents.ledger ? len(contents.ledger.transactions) + len(contents.ledger.valuations) : 0;
  const rawCash = Array.isArray(raw.cashBalances) || (raw.cashBalances && typeof raw.cashBalances === 'object')
    ? (Array.isArray(raw.cashBalances) ? raw.cashBalances.length : Object.keys(raw.cashBalances).length)
    : (raw.cash == null || String(raw.cash).trim() === '' ? 0 : 1);
  const kinds = deps.assumptionKinds || {};
  const declared = raw.assumptions && typeof raw.assumptions === 'object'
    ? Object.keys(kinds).filter((name) => raw.assumptions[name] != null && String(raw.assumptions[name]).trim() !== '').length : 0;
  const rawLists = Array.isArray(raw.watchlists) ? raw.watchlists : [];
  const keptIds = new Set(contents.watchlists.map((list) => list.id));
  const rawSymbols = rawLists.reduce((sum, list) => {
    const id = list && typeof list.id === 'string' && typeof list.name === 'string' && list.name.trim() ? list.id.trim().slice(0, 64) : '';
    if (!keptIds.delete(id)) return sum; // the first list kept under each id
    return sum + Math.min(200, len(list.tickers));
  }, 0);
  return {
    ...positionAdjustments(raw.positions, merged),
    ledgerDropped: Math.max(0, rawLedgerRows - ledgerRows),
    fxLegsDropped: Math.max(0, len(raw.fxLegs) - contents.fxLegs.length),
    cashDropped: Math.max(0, rawCash - len(contents.cashBalances) - (contents.cashLegacyHeld != null ? 1 : 0)),
    cashUndeclared: contents.cashLegacyHeld,
    assumptionsDropped: Math.max(0, declared - Object.keys(contents.assumptions).length),
    journalDropped: Math.max(0, len(raw.journal) - contents.journal.length),
    tradesDropped: tradeIntake ? tradeIntake.dropped : 0,
    tradeIdsRenamed: tradeIntake ? tradeIntake.duplicateIds : 0,
    watchlistsDropped: Math.max(0, rawLists.length - contents.watchlists.length),
    watchlistSymbolsDropped: Math.max(0, rawSymbols - contents.watchlists.reduce((sum, list) => sum + list.tickers.length, 0))
  };
}

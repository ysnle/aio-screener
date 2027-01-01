// history.json lane: field map, plausibility bounds, backfill, carry-forward and the per-cycle session upsert.
// Split out of scripts/fetch-data.mjs (pipeline redesign, 2026-10-19); fetch-data.mjs keeps the run order and re-exports
// every name it exported before.
import { readFile } from 'node:fs/promises';
import { deriveMarketSession } from '../build-market-snapshot.mjs';
import { atomicWriteFile } from '../lib/atomic-write.mjs';
import { latestCompletedUsSession, nyParts, resolveMarketCalendarSession } from '../../src/ai/time/market-session.js';
import { barSessionDateForField, historyFieldSessionDate, historyHeldSessionDate, historyObservationSession } from '../../src/domain/market/session/history-session.js';
import { round } from '../lib/producer-math.mjs';
import { isSessionComplete } from '../../src/domain/screener/price-factors.js';
import { compareUsdKrwCrossCheck } from '../lib/macro-sources.mjs';
import { HIST } from './paths.mjs';
import { mapLimit, fetchHistory, fetchHourlySessionClose, FOUR_PLACE_QUOTES } from './quotes.mjs';
import { fetchJSON } from '../lib/producer-http.mjs';
import { readNumber } from '../../src/domain/shared/number.js';
import { isoDay } from '../../src/domain/shared/session-date.js';
import { readHistoryRows, compactHistoryRows } from '../../src/domain/market/indices/history-rows.js';
import { closeSessionMarket } from '../../src/domain/market/session/close-series.js';

// history.json 레코드 필드 ↔ Yahoo 심볼 매핑 (백필 대상). F&G/IV는 과거 무료 소스 없어 제외(해당 일자 null).
const HIST_SYMBOLS = {
  '^GSPC': 'spx', '^IXIC': 'nasdaq', '^NDX': 'ndx', '^DJI': 'dow', '^RUT': 'rut',
  '^VIX': 'vix', '^VIX3M': 'vix3m', '^VVIX': 'vvix', '^TNX': 'tnx',
  'DX-Y.NYB': 'dxy', 'CL=F': 'wti', 'GC=F': 'gold',
  // Brent front-month futures, collected in SYMBOLS already, get the same completed-close column as WTI (CL=F).
  // The 거시 Brent value was FRED's Europe Brent *spot* (DCOILBRENTEU, days behind, 125-135 vs futures ~105 on 10/2-10/6),
  // a different basis than the WTI futures beside it.
  'BZ=F': 'brent',
  '^KS11': 'kospi', '^KQ11': 'kosdaq', 'BTC-USD': 'btc',
  // Ether, already a live quote (quotes.mjs), gets the same 24-hour completed-close column as bitcoin; old rows have none.
  'ETH-USD': 'eth',
  // P1246 (E3/E4 FX 축): USD/KRW도 같은 producer 경로(Yahoo chart 일별 종가, worker 프록시가
  // CORS를 처리)로 일별 히스토리를 갖는다. 새 출처·새 키·새 약관이 없고, 백테스트 랩의 통화 축이
  // 요구하던 "과거 FX 시계열 공급원"이 이 열이다. 교차검증은 FRED DEXKOUS(공식 bilateral)가 한다.
  'KRW=X': 'usdkrw',
  // USD/JPY joins the FX axis (yen carry / BOJ channel); the <60-observation rule backfills 1y on the next run.
  'JPY=X': 'usdjpy',
  // 20-year Treasury ETF closes feed the safe-haven component of the self-computed sentiment index.
  'TLT': 'tlt',
  // v57.83 (owner 2026-10-16: "지수는 덜 빠져도 AI·반도체는 많이 빠졌다"): the semiconductor ETF, already collected in
  // SYMBOLS, gets a daily close column so a semiconductor drawdown under a steady index (2026-02~03, 2026-07) is on record.
  // The <60-observation rule backfills one year on the next run. Nothing reads it for a judgement yet.
  'SMH': 'smh',
  // SOXX is the 'AI 주도' leadership proxy (market-read leadershipBreakOf). A core column, so the thin-
  // field rule (<60 observations) runs the full one-year daily backfill on the next run.
  'SOXX': 'soxx',
  // The equal-weight S&P 500 ETF, already in SYMBOLS, is the US theme stage's benchmark.
  'RSP': 'rsp',
  // v59.55 (owner 11/1, 매크로 원자재 장): COMEX silver futures, already a live quote, get a completed-close column beside
  // gold so the gold/silver ratio and silver's drawdown have a record. The <60-observation rule backfills one year.
  'SI=F': 'silver',
  // v59.70 (X bookmarks #6): consumer staples, utilities and health care, already live quotes, get completed-close columns
  // so the flows after a market-wide event (technology vs defensives vs equal-weight/small caps) read on closes.
  'XLP': 'xlp', 'XLU': 'xlu', 'XLV': 'xlv',
  // v59.70 (data audit R12): non-core research columns (quotes.mjs AUX_SYMBOLS); nothing reads them for a judgement yet.
  '^SOX': 'sox', '^MOVE': 'move', '^SKEW': 'skew', '^VIX9D': 'vix9d',
  // v59.75 (macro audit 11/7): the 금리와 환율 '그 밖의 통화' fold read live quotes only, so without the quote Worker it was
  // hidden. These four, already live quotes, get completed-close columns as the fold's fallback (the last close and its date).
  'EURUSD=X': 'eurusd', 'GBPUSD=X': 'gbpusd', 'CNY=X': 'usdcny', 'AUDUSD=X': 'audusd',
};
const HIST_FIELDS = ['spx','nasdaq','ndx','dow','rut','vix','vix3m','vvix','tnx','dxy','wti','brent','gold','silver','kospi','kosdaq','btc','eth','usdkrw','usdjpy','tlt','smh','soxx','rsp','xlp','xlu','xlv','sox','move','skew','vix9d','eurusd','gbpusd','usdcny','audusd','fg'];
// P1246 (data-refresh: 품질 경계): 히스토리 시장 필드의 **단일** 타당 범위 선언. producer가 이 범위를
// 벗어난 값을 관측으로 승격하지 않고(null + fieldMeta 없음 = P1101의 무관측 표기), 게이트가 같은 선언을
// 가져와 아티팩트를 검사한다 — 선언과 집행이 서로 다른 리터럴을 들고 어긋나는 경로를 만들지 않는다.
export const HIST_FIELD_PLAUSIBILITY = Object.freeze({
  spx: [500, 50000], nasdaq: [500, 100000], ndx: [500, 100000], dow: [2000, 150000], rut: [100, 10000],
  vix: [5, 200], vvix: [20, 400], tnx: [0, 20], dxy: [50, 200], wti: [1, 400], brent: [1, 400],
  gold: [100, 20000], kospi: [300, 20000], kosdaq: [100, 5000], btc: [1000, 2000000], eth: [10, 200000],
  // 원/달러는 1997년 외환위기 이후 800~2000원대를 벗어난 적이 없다. 공급자 오류(예: 지수/배율
  // 혼동)로 한 자리·두 자리 수가 들어오면 그대로 히스토리에 남아 백테스트 환산을 오염시킨다.
  usdkrw: [800, 2000],
  usdjpy: [50, 400],
  tlt: [20, 400],
  smh: [20, 2000],
  soxx: [20, 2000],
  rsp: [20, 2000],
  xlp: [10, 2000], xlu: [10, 2000], xlv: [10, 2000],
  silver: [1, 500],
  sox: [100, 50000], move: [20, 400], skew: [90, 200], vix9d: [5, 200],
  eurusd: [0.5, 2.5], gbpusd: [0.8, 3], usdcny: [4, 12], audusd: [0.3, 1.5],
});
export function histValueWithinPlausibility(field, value) {
  const range = HIST_FIELD_PLAUSIBILITY[field];
  if (!range) return true;
  return typeof value === 'number' && Number.isFinite(value) && value >= range[0] && value <= range[1];
}
const HIST_MARKET_FIELDS = HIST_FIELDS.filter(field => field !== 'fg');
// Breadth columns are produced by the screener lane, so a row written by the
// 30-minute market lane used to omit them entirely while the screener lane
// deleted the key when a window had too few eligible symbols. Rows then had
// different key sets and a one-row breadth lag was indistinguishable from
// "unavailable". Both lanes now publish every column; absence is null.
const HIST_BREADTH_FIELDS = ['breadth20','breadth50','breadth200','advanceRatio','advanceDecline','breadth40','breadthUp4','breadthDown4','breadthNewHighs','breadthNewLows','breadthLow20','breadthLow63','distributionDays','rallyPhase','rallyDay','followThroughDay','breadth50Rising']; // P1416 · v58.68 recent closing lows · v59.57 follow-through day · v59.70 above a rising 50-day line
const HIST_ALL_FIELDS = [...HIST_FIELDS, ...HIST_BREADTH_FIELDS];
// The Cboe put/call column (P1586 'pcr') is retired — Cboe's terms forbid storing and
// redistributing its statistics — and every write removes the stored values with their provenance.
export const RETIRED_HIST_FIELDS = Object.freeze(['pcr']);
// Per-row cycle metadata. Rows seeded by the historical backfill never carried
// it, so the column set differed by row; null records "not recorded" instead.
const HIST_ROW_META = ['seriesMode','cycleEnd','marketSnapshotRevision'];

// "No observation" is null with no fieldMeta entry; a fieldMeta entry always
// describes a finite value. Normalizing every row also normalizes rows written
// by earlier producer revisions, so no separate migration is needed.
export function normalizeHistoryRows(hist) {
  for (const row of hist) {
    if (!row || typeof row !== 'object') continue;
    if (!row.fieldMeta || typeof row.fieldMeta !== 'object') row.fieldMeta = {};
    for (const key of HIST_ROW_META) if (row[key] === undefined) row[key] = null;
    for (const field of RETIRED_HIST_FIELDS) { delete row[field]; delete row.fieldMeta[field]; }
    for (const field of HIST_ALL_FIELDS) {
      if (row[field] === undefined) row[field] = null;
      if (readNumber(row[field]) == null) delete row.fieldMeta[field];
    }
  }
  return hist;
}

// v53.14/AR-07 Batch 0: history.json은 행의 공통 date만으로 관측시각을 대표하지 않는다.
// 각 수치에 source/observedAt/fetchedAt/allowedUse를 보존해 미국·한국·24/7 자산의
// 거래일·수집일을 섞지 않는다. 기존 숫자 필드는 하위 호환으로 유지한다.
// Codex browser audit H02: no refresh ran between the US 10/5 close and the 10/6 open, so the 10/5
// S&P 500 close never entered history and "어제와 달라진 점" compared 10/2 with 10/6. The daily backfill only ran
// for thin histories. A completed US session missing from the last ten days now triggers the same backfill,
// which writes the provider's daily bar for that session (completed bars only).
export function missingRecentUsSessions(hist, nowMs = Date.now(), lookbackDays = 10) {
  const basis = latestCompletedUsSession(nowMs);
  if (!basis?.date) return [];
  const have = new Set();
  for (const row of Array.isArray(hist) ? hist : []) {
    if (readNumber(row?.spx) == null) continue;
    const meta = row?.fieldMeta?.spx;
    if (meta?.observationRelation === 'carried-forward') continue;
    const at = meta?.observedAt ? Date.parse(meta.observedAt) : NaN;
    have.add(Number.isFinite(at) ? nyParts(at).date : row.date);
  }
  const missing = [];
  let cursor = basis.date;
  for (let i = 0; i < lookbackDays; i += 1) {
    const session = resolveMarketCalendarSession({ market: 'US', date: cursor });
    if (session?.status === 'open' && !have.has(cursor)) missing.push(cursor);
    cursor = new Date(Date.parse(`${cursor}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  }
  return missing.sort();
}

// v59.74 (weekly outlook review 11/7): a weekday row of a US-session field whose value is a carried-forward earlier
// session (11/2 and 11/4: Nasdaq-100, WTI, Brent, gold, silver, DXY held 10/30 and 11/3). The 23:51Z run reads futures
// and ^NDX as still in session and records the previous close; keepDisplacedSessions then found the row "already
// filled" by that placeholder and dropped the real close. Such rows trigger the daily backfill, whose bars replace a
// value from another session (mergeBackfillBars), so a gap left by an earlier run is repaired on the next refresh.
// Korean fields (KRX holidays), 24/7 BTC and FX (their own day boundary) are not US sessions and are not checked.
// Derived from the column list (the hand-kept list missed sox, skew, vix3m, vvix and move, so their 11/13 close stayed
// on the 11/14 row only).
const NON_US_SESSION_FIELDS = new Set(['kospi', 'kosdaq', 'btc', 'eth', 'usdkrw', 'usdjpy', 'eurusd', 'gbpusd', 'usdcny', 'audusd']);
export const US_SESSION_HISTORY_FIELDS = Object.freeze(HIST_MARKET_FIELDS.filter((field) => !NON_US_SESSION_FIELDS.has(field)));
export function heldUsSessionFields(hist, nowMs = Date.now(), lookbackDays = 10, fields = US_SESSION_HISTORY_FIELDS) {
  const basis = latestCompletedUsSession(nowMs);
  if (!basis?.date) return [];
  const floor = new Date(Date.parse(`${basis.date}T12:00:00Z`) - lookbackDays * 86400000).toISOString().slice(0, 10);
  const out = [];
  for (const row of Array.isArray(hist) ? hist : []) {
    const date = String(row?.date || '');
    if (!isoDay(date) || date < floor || date > basis.date) continue;
    if (resolveMarketCalendarSession({ market: 'US', date })?.status !== 'open') continue;
    for (const field of fields) {
      const meta = row.fieldMeta?.[field];
      if (typeof row[field] !== 'number') continue;
      // A provisional close whose settle never arrived as a previous-close read (the next session settled first) is
      // repaired by the same backfill; the session that just closed keeps its provisional value until its settle.
      if (isProvisionalClose(meta) && meta.sessionDate < basis.date) { out.push({ date, field, session: meta.sessionDate, provisional: true }); continue; }
      if (meta?.observationRelation !== 'carried-forward') continue;
      const session = historyFieldSessionDate(meta, field) || meta.sessionDate || null;
      if (session && session < date) out.push({ date, field, session });
    }
  }
  return out;
}

// The research columns of quotes.mjs AUX_SYMBOLS. Their thin history never triggers the full backfill
// (all ~30 symbols); they backfill on their own, once an hour at most (minute < 30), so a series the provider does not
// serve costs four requests an hour instead of a full refetch every cycle.
// The four fold currencies backfill on the same lane.
const AUX_HIST_SYMBOLS = Object.freeze(['^SOX', '^MOVE', '^SKEW', '^VIX9D', 'EURUSD=X', 'GBPUSD=X', 'CNY=X', 'AUDUSD=X']);
const AUX_HIST_FIELDS = new Set(AUX_HIST_SYMBOLS.map((sym) => HIST_SYMBOLS[sym]));

// Both callers have checked session completion. An hourly substitute stays replaceable.
export function backfillCloseMeta(sessionDate, approximate = false) {
  return {
    sessionDate, marketSession: 'COMPLETED', valueBasis: 'latest-completed-close',
    ...(approximate ? { closeApproximate: true } : {}),
  };
}

async function backfillHistory(hist, syms = Object.keys(HIST_SYMBOLS)) {
  const byDate = {};
  const results = await mapLimit(syms, 4, async (sym) => ({ sym, rows: await fetchHistory(sym, '1y') }));
  for (const r of results) {
    if (!r || r.__error || !Array.isArray(r.rows)) continue;
    const field = HIST_SYMBOLS[r.sym];
    // A futures/FX/DXY/BTC bar is still trading until the next bar opens, so the newest bar of a continuous
    // instrument is never written as a completed close (the market lane records it as a previous close once closed).
    const continuous = /(=F|=X)$|^DX-Y\.NYB$|-USD$/.test(r.sym);
    for (const [barIndex, bar] of r.rows.entries()) {
      if (continuous && barIndex === r.rows.length - 1) continue;
      // A bar is keyed by its own session in its zone. Yahoo FX bars open at 00:00 London (23:00Z in summer),
      // so the UTC date of the stamp filed the 10/9 won bar under 10/8.
      const sessionDate = barSessionDateForField(field, bar.observedAt) || bar.date;
      const row = { ...bar, date: sessionDate };
      // 품질 경계는 백필 레인에도 똑같이 적용된다. 선언된 타당 범위를 벗어난 공급자 값은
      // 관측으로 승격하지 않는다 — 그 날짜의 행 자체를 만들지 않는다(값도 fieldMeta도 없음).
      if (!histValueWithinPlausibility(field, row.close)) continue;
      if (!isSessionComplete(row.date, /^\^?(KS|KQ)/.test(r.sym) ? 'kr' : 'us')) continue; // No partial bar
      if (!byDate[row.date]) byDate[row.date] = { date: row.date };
      byDate[row.date][field] = row.close;
      byDate[row.date].fieldMeta = byDate[row.date].fieldMeta || {};
      byDate[row.date].fieldMeta[field] = {
        observedAt: row.observedAt || null,
        fetchedAt: row.fetchedAt || null,
        lastSuccessfulAt: row.fetchedAt || null,
        source: 'Yahoo chart',
        sourceKind: 'T3_PUBLIC_DELAYED',
        allowedUse: 'research-history',
        // Every history fieldMeta must declare how the timestamp was obtained.
        // This backfill lane published neither marker, so a row it wrote last would fail
        // the artifact gate that requires an observation relation on every market field.
        ...backfillCloseMeta(sessionDate), observationRelation: 'latest-completed-close',
        observedAtSource: row.observedAt ? 'provider-current' : 'unavailable',
      };
    }
    // A US session the daily chart lists with an empty close takes that session's last hourly close, marked
    // closeApproximate (measured 10/20-10/22: S&P 500 within 0.01% of the daily close). Korea is left empty — the
    // hourly bars miss KRX's closing auction (KOSPI 10/21 5,703 hourly vs 5,736 daily).
    if (continuous || /^\^?(KS|KQ)/.test(r.sym)) continue;
    const recent = Date.now() - 21 * 86400000;
    for (const date of r.rows.nullCloseDates || []) {
      if (Date.parse(`${date}T12:00:00Z`) < recent || byDate[date]?.[field] != null || !isSessionComplete(date, 'us')) continue;
      const filled = await fetchHourlySessionClose(r.sym, date, 'America/New_York').catch(() => null);
      if (!filled || !histValueWithinPlausibility(field, filled.close)) continue;
      if (!byDate[date]) byDate[date] = { date };
      byDate[date][field] = round(filled.close, 2);
      byDate[date].fieldMeta = byDate[date].fieldMeta || {};
      byDate[date].fieldMeta[field] = {
        observedAt: filled.openAt, fetchedAt: new Date().toISOString(), lastSuccessfulAt: new Date().toISOString(),
        source: 'Yahoo chart (60m)', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'research-history',
        ...backfillCloseMeta(date, true), observationRelation: 'latest-completed-close', observedAtSource: 'provider-current',
      };
    }
  }
  return mergeBackfillBars(hist, byDate, HIST_FIELDS);
}

// A backfill only fills gaps. It runs whenever any field is thin, so overwriting every row replaced the
// producer's completed-close record (valueBasis, close-time observedAt) with a daily bar stamped at its bar start, and
// the score's close-basis selector then rejected that day's VIX/SPX.
// v58.68 (live 2026-10-21/22): a "completed record" only counts for its own session. After the 14-hour refresh outage
// the 10/21 row still held the 10/20 close the morning cut had recorded (valueBasis previous-completed-close), so the
// backfill kept it, the 10/21 US close never entered history, and every 1-day change on 10/22 was read against 10/20.
// A value whose own session differs from the bar's session is not that session's close and is replaced.
/** Two field metas that differ only in when they were checked (fetchedAt, lastSuccessfulAt) describe one observation. */
function sameObservation(a, b) {
  if (!a || !b) return false;
  const core = ({ fetchedAt, lastSuccessfulAt, ...rest }) => JSON.stringify(Object.keys(rest).sort().map((key) => [key, rest[key]]));
  return core(a) === core(b);
}

/**
 * v60.39: a lane that recomputes every row (the screener breadth lane) keeps the check time of each cell whose value and
 * observation did not change, so a re-run rewrites only the cells that moved. `before` is the history as it was read.
 */
export function keepCheckTimes(before, rows) {
  const prior = new Map((Array.isArray(before) ? before : []).map((row) => [row?.date, row]));
  for (const row of Array.isArray(rows) ? rows : []) {
    const was = prior.get(row?.date);
    if (!was?.fieldMeta || !row?.fieldMeta) continue;
    for (const field of Object.keys(row.fieldMeta)) {
      if (was[field] === row[field] && sameObservation(was.fieldMeta[field], row.fieldMeta[field])) row.fieldMeta[field] = was.fieldMeta[field];
    }
  }
  return rows;
}

export function mergeBackfillBars(hist, byDate, fields = HIST_FIELDS) {
  let added = 0;
  for (const date of Object.keys(byDate)) {
    const existing = hist.find(h => h && h.date === date);
    if (existing) {
      existing.fieldMeta = existing.fieldMeta || {};
      for (const f of fields) {
        if (byDate[date][f] == null) continue;
        const meta = existing.fieldMeta[f];
        // v59.74 (live 11/7): a carried-forward placeholder holds another session's close, so it is never this bar's
        // completed record. historyFieldSessionDate returns null for it and the observedAt fallback read the placeholder's
        // fetch stamp (11/2 14:30Z) as an 11/2 session, so the held-session backfill kept the 10/30 close it came to replace.
        const carried = meta?.observationRelation === 'carried-forward';
        const ownSession = meta && !carried ? historyObservationSession(meta, f) : null;
        // A value whose day names no session (a weekend restamp of Friday's price) is no bar's completed record either.
        const offSession = meta && !carried && !ownSession && historyHeldSessionDate(meta, f) != null;
        const barSession = byDate[date].fieldMeta?.[f]?.sessionDate || date;
        // A provisional close (the 17:00 ET print) is not its session's completed record; the bar replaces it.
        const provisional = isProvisionalClose(meta);
        const upgrade = meta?.closeApproximate && byDate[date].fieldMeta?.[f]?.valueBasis === 'latest-completed-close' && !byDate[date].fieldMeta[f].closeApproximate;
        if (!carried && !offSession && !provisional && readNumber(existing[f]) != null && !upgrade && meta?.valueBasis && (!ownSession || ownSession === barSession)) continue;
        // The same bar read again (same value, same observation) keeps the stamp it was first checked at. Every
        // cycle used to restamp ~250 old rows' check time while 0-3 values changed, so each commit rewrote the whole file.
        if (existing[f] === byDate[date][f] && sameObservation(meta, byDate[date].fieldMeta?.[f])) continue;
        existing[f] = byDate[date][f];
        if (byDate[date].fieldMeta?.[f]) existing.fieldMeta[f] = byDate[date].fieldMeta[f];
      }
      continue;
    }
    const base = { date, fieldMeta: byDate[date].fieldMeta || {} };
    for (const f of fields) base[f] = (byDate[date][f] != null ? byDate[date][f] : null);
    hist.push(base);
    added++;
  }
  hist.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { hist, added };
}

// Weekend/holiday rows can legitimately repeat the previous observed close.
// Carry the earlier evidence forward explicitly instead of pretending that the
// market observed a new value on the calendar bucket date.
function carryForwardHistoryEvidence(hist) {
  const rows = [...hist].sort((a, b) => String(a?.date || '').localeCompare(String(b?.date || '')));
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    row.fieldMeta = row.fieldMeta || {};
    for (const field of HIST_MARKET_FIELDS) {
      if (typeof row[field] !== 'number' || row.fieldMeta[field]?.observedAt) continue;
      for (let j = i - 1; j >= 0; j--) {
        const prior = rows[j];
        const priorMeta = prior?.fieldMeta?.[field];
        if (typeof prior?.[field] !== 'number' || !priorMeta?.observedAt) continue;
        // The old common-date record may contain an unverified weekend value.
        // Replace it with the last observed close before carrying the evidence;
        // the relation is explicit and downgraded to reference-only.
        row[field] = prior[field];
        row.fieldMeta[field] = {
          ...priorMeta,
          allowedUse: 'reference-only',
          observationRelation: 'carried-forward',
          carriedFrom: prior.date,
        };
        break;
      }
    }
  }
  return hist;
}

// history.json carried one market session under two row dates. A row is keyed by the UTC run date and holds
// the latest completed close known at that run, so the backfill lane's 10/12 DXY bar (row 10/12) and the market lane's
// previous close at the 10/13 23:51Z run (the same 10/12 close, row 10/13) were two "observations" of 102.58, and a
// weekend row repeated Friday's close as if new. Each field's session is now compared across rows: the earliest row
// that records a session owns it, and a later row with the same session is marked held (carried-forward, carriedFrom,
// heldReason) — never deleted. When two producer-dated reads of one session differ, the later read (the provider's
// settled bar) revises the owner and the replaced value is kept in `revisions`. Legacy pairs that differ keep both
// values; readers resolve them by settle time. Idempotent: a held field is skipped on the next run.
export function holdRepeatedSessions(hist, { at = new Date().toISOString(), fields = HIST_MARKET_FIELDS } = {}) {
  const rows = (Array.isArray(hist) ? hist : []).filter((row) => row && typeof row === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(row.date || '')))
    .sort((a, b) => a.date.localeCompare(b.date));
  const held = [];
  const revised = [];
  const dated = (meta) => /^\d{4}-\d{2}-\d{2}$/.test(String(meta?.sessionDate || ''));
  for (const field of fields) {
    const owners = new Map();
    // v58.72 (ci-history-session-model-check): a settled read held in a later row, in this run or an earlier one, also
    // settles its session; before, only the owner row's own relation was checked.
    const settled = new Set();
    for (const row of rows) {
      const value = row[field];
      const meta = row.fieldMeta?.[field];
      if (typeof value !== 'number' || !Number.isFinite(value) || !meta?.observedAt) continue;
      const session = historyObservationSession(meta, field);
      const wasSettled = settled.has(session);
      if (session && (meta.observationRelation === 'latest-completed-close' || meta.heldRelation === 'latest-completed-close')) settled.add(session);
      if (meta.observationRelation === 'carried-forward') continue;
      if (!session) {
        // A read whose day names no session (Yahoo's weekend restamp of the won at Friday's price, 11/15 03:30Z) is not
        // an observation: held as a copy of the last session it can repeat, so it owns, settles and revises nothing.
        const repeats = historyHeldSessionDate(meta, field);
        if (!repeats) continue;
        row.fieldMeta[field] = {
          ...meta,
          allowedUse: 'reference-only',
          observationRelation: 'carried-forward',
          heldRelation: meta.observationRelation || null,
          heldReason: 'no-session-on-stamp-day',
          carriedFrom: owners.get(repeats)?.date || null,
          sessionDate: repeats,
        };
        held.push({ date: row.date, field, session: repeats, carriedFrom: owners.get(repeats)?.date || null });
        continue;
      }
      const owner = owners.get(session);
      if (!owner) { owners.set(session, row); continue; }
      const ownerMeta = owner.fieldMeta[field];
      // v58.71 (pipeline audit): today's row is rewritten every run, so two reads of one bar alternated as revisions
      // (usdkrw 1341.64/1341.17, dow 52495.88/52495.9). A previous-close read does not revise a settled session, and a
      // value the owner already replaced never comes back.
      const settledOwner = wasSettled && meta.observationRelation === 'previous-completed-close';
      // The first settled read of a session wins even over a value a previous-close read had displaced.
      const firstSettled = !wasSettled && meta.observationRelation === 'latest-completed-close';
      const replacedBefore = !firstSettled && Array.isArray(ownerMeta.revisions) && ownerMeta.revisions.some((entry) => entry?.value === value);
      // A provisional close yields to the first other read of its session, value and relation together (the replaced
      // print stays in `revisions`), and a provisional read never revises an owner that is not provisional.
      const provisionalOwner = isProvisionalClose(ownerMeta) && !isProvisionalClose(meta);
      const provisionalRead = isProvisionalClose(meta) && !isProvisionalClose(ownerMeta);
      if (provisionalOwner) {
        const { revisions: _readRevisions, ...read } = meta;
        owner.fieldMeta[field] = { ...read, sessionDate: session, revisions: [...(Array.isArray(ownerMeta.revisions) ? ownerMeta.revisions : []),
          { value: owner[field], observedAt: ownerMeta.observedAt || null, fetchedAt: ownerMeta.fetchedAt || null, relation: PROVISIONAL_CLOSE_RELATION, revisedAt: at, revisedFromRow: row.date }].slice(-5) };
        revised.push({ date: owner.date, field, session, from: owner[field], to: value, by: row.date });
        owner[field] = value;
      } else if (owner[field] !== value && !provisionalRead && !settledOwner && !replacedBefore) {
        if (!dated(ownerMeta) || !dated(meta)) continue;
        ownerMeta.revisions = [...(Array.isArray(ownerMeta.revisions) ? ownerMeta.revisions : []),
          { value: owner[field], observedAt: ownerMeta.observedAt || null, fetchedAt: ownerMeta.fetchedAt || null, revisedAt: at, revisedFromRow: row.date }].slice(-5);
        revised.push({ date: owner.date, field, session, from: owner[field], to: value, by: row.date });
        owner[field] = value;
      }
      row.fieldMeta[field] = {
        ...meta,
        allowedUse: 'reference-only',
        observationRelation: 'carried-forward',
        heldRelation: meta.observationRelation || null,
        heldReason: 'session-already-recorded',
        carriedFrom: owner.date,
        sessionDate: session,
      };
      held.push({ date: row.date, field, session, carriedFrom: owner.date });
    }
  }
  return { held, revised };
}

// A held copy repeats its session, so it carries that session's recorded close and observation; the replaced read stays
// in `heldRead`. Runs after holdRepeatedSessions. The latest row is left as read (the history-time check holds it to the
// market snapshot's previous value) and is aligned once a newer row exists.
export function alignHeldCopies(hist, { fields = HIST_MARKET_FIELDS } = {}) {
  const rows = Array.isArray(hist) ? hist : [];
  const byDate = new Map(rows.filter((row) => row && typeof row === 'object').map((row) => [row.date, row]));
  const latest = [...byDate.keys()].filter((date) => isoDay(date)).sort().at(-1);
  const aligned = [];
  for (const row of rows) {
    if (!row?.fieldMeta || row.date === latest) continue;
    for (const field of fields) {
      const meta = row.fieldMeta[field];
      if (meta?.observationRelation !== 'carried-forward' || !meta.carriedFrom || typeof row[field] !== 'number') continue;
      const owner = byDate.get(meta.carriedFrom);
      const ownerMeta = owner?.fieldMeta?.[field];
      if (!owner || owner === row || typeof owner[field] !== 'number' || !Number.isFinite(owner[field]) || !ownerMeta || ownerMeta.observationRelation === 'carried-forward') continue;
      if (meta.sessionDate && ownerMeta.sessionDate && meta.sessionDate !== ownerMeta.sessionDate) continue;
      if (row[field] === owner[field] && meta.observedAt === ownerMeta.observedAt) continue;
      const { revisions, keptFromRow, replacedCarriedFrom, ...observation } = ownerMeta;
      row.fieldMeta[field] = {
        ...observation,
        allowedUse: 'reference-only',
        observationRelation: 'carried-forward',
        heldRelation: meta.heldRelation ?? null,
        heldReason: meta.heldReason || 'session-already-recorded',
        carriedFrom: owner.date,
        sessionDate: ownerMeta.sessionDate || meta.sessionDate || null,
        heldRead: meta.heldRead || { value: row[field], observedAt: meta.observedAt || null, valueBasis: meta.valueBasis || null },
      };
      if (row[field] !== owner[field]) aligned.push({ date: row.date, field, session: row.fieldMeta[field].sessionDate, from: row[field], to: owner[field] });
      row[field] = owner[field];
    }
  }
  return aligned;
}

// v58.71 (pipeline audit): today's row holds the previous session's close until this session's close arrives, and the
// same-row upsert then overwrote it. The session survived only if some run had written it into its own row in a narrow
// window (FX one hour), so the 10/21-22 outage left no row owning usdkrw 10/21. Before the upsert, a field whose current
// session is about to be replaced by another session, and that no other row owns, is written into the row of its own
// session date (only where that row has no value for the field). Returns the displaced fields it kept.
export function keepDisplacedSessions(hist, today, rec, { fields = HIST_MARKET_FIELDS } = {}) {
  const rows = Array.isArray(hist) ? hist : [];
  const current = rows.find((row) => row?.date === today);
  if (!current) return [];
  const kept = [];
  for (const field of fields) {
    const value = current[field];
    const meta = current.fieldMeta?.[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || !meta || meta.observationRelation === 'carried-forward') continue;
    const session = readSession(meta, field);
    const incoming = readSession(rec?.fieldMeta?.[field], field);
    if (!session || !incoming || incoming === session) continue;
    const entry = keepInSessionRow(rows, field, value, meta, today);
    if (entry) kept.push(entry);
  }
  return kept;
}

// v60.72 (producer-dates): BTC's daily bar closes at 00:00Z, after every run of its own UTC day, so the market lane only
// ever read it as the next day's previous close and filed session D on row D+1 (11/28 held 11/27, 11/29 held 11/28)
// while the backfilled rows before it held each session on its own row: the BTC column sat a day behind the other
// fields from 11/27. A previous close of an earlier session that no row owns is written into its own session's row
// before the upsert; holdRepeatedSessions then holds today's copy. A session some row already owns is left alone.
export function keepEarlierSessionReads(hist, today, rec, { fields = HIST_MARKET_FIELDS } = {}) {
  const rows = Array.isArray(hist) ? hist : [];
  const kept = [];
  for (const field of fields) {
    const meta = rec?.fieldMeta?.[field];
    if (typeof rec?.[field] !== 'number' || !Number.isFinite(rec[field]) || meta?.observationRelation !== 'previous-completed-close') continue;
    const entry = keepInSessionRow(rows, field, rec[field], meta, today);
    if (entry) kept.push(entry);
  }
  return kept;
}

const readSession = (meta, field) => (meta?.observedAt ? historyObservationSession(meta, field) : null);
/**
 * Writes a read of an earlier session than `fromDate` into the row of that session, unless another row already holds
 * a settled read of it or that row holds its own value for it. Returns what it kept, else null.
 */
export function keepInSessionRow(rows, field, value, meta, fromDate) {
  const session = readSession(meta, field);
  if (!session || !/^\d{4}-\d{2}-\d{2}$/.test(session) || session >= fromDate) return null;
  // The time contract (ci-history-field-time-contract-check) refuses a row holding a value observed after its UTC day,
  // so a close stamped after its session's row ended is not moved there (that session's daily bar, when the backfill
  // runs, is the row's record).
  if (!(Date.parse(meta.observedAt) <= Date.parse(`${session}T23:59:59.999Z`))) return null;
  // A provisional close owns its session only until a settled read of it exists, so it neither keeps the settle out
  // nor survives as the target row's value.
  const owned = rows.some((row) => row?.date !== fromDate && typeof row?.[field] === 'number' && row.fieldMeta?.[field]?.observationRelation !== 'carried-forward' && !isProvisionalClose(row.fieldMeta?.[field]) && readSession(row.fieldMeta?.[field], field) === session);
  if (owned) return null;
  let target = rows.find((row) => row?.date === session);
  // P1095 (ci-artifact-semantics-check): an existing session row whose completed cycleEnd preceded this
  // previous-completed-close observation (e.g. a 23:00Z FX cut filed back into an early-close day whose last run
  // closed before 23:00Z) cannot hold a previous-close stamp after its own cut; today's row keeps the read and the
  // daily backfill fills that session's own settled bar.
  if (field !== 'btc' && field !== 'eth' && target?.cycleEnd && meta.observationRelation === 'previous-completed-close'
      && meta.observedAtSource === 'provider-previous-close' && Date.parse(meta.observedAt) > Date.parse(target.cycleEnd)) {
    return null;
  }
  // A value carried forward from an earlier session is a placeholder, not this session's close — it is
  // replaced (the 11/4 row held the 11/3 WTI close, so the 11/4 close displaced from the 11/5 row was dropped).
  const targetMeta = target?.fieldMeta?.[field];
  const placeholder = (targetMeta?.observationRelation === 'carried-forward' && (historyFieldSessionDate(targetMeta, field) || targetMeta.sessionDate || session) !== session)
    || (isProvisionalClose(targetMeta) && !isProvisionalClose(meta));
  if (target && typeof target[field] === 'number' && Number.isFinite(target[field]) && !placeholder) return null;
  if (!target) { target = { date: session, fieldMeta: {} }; rows.push(target); }
  target[field] = value;
  target.fieldMeta = { ...(target.fieldMeta || {}), [field]: { ...meta, sessionDate: session, keptFromRow: fromDate, ...(placeholder ? { replacedCarriedFrom: targetMeta.carriedFrom || null } : {}) } };
  return { field, session, value, ...(placeholder ? { replacedPlaceholder: true } : {}) };
}

// A read that names no session (withHistorySession left none: a weekend or holiday restamp of the last close) is not an
// observation, so it never replaces a value today's row already holds — the upsert would drop that row's session close
// (or its held copy) for it. Without a value on the row it is written and holdRepeatedSessions holds it. Removes such
// fields from `rec` before keepDisplacedSessions and the upsert; returns the fields it removed.
export function dropSessionlessReads(hist, today, rec, { fields = HIST_MARKET_FIELDS } = {}) {
  const current = (Array.isArray(hist) ? hist : []).find((row) => row?.date === today);
  if (!current || !rec?.fieldMeta) return [];
  const dropped = [];
  for (const field of fields) {
    const meta = rec.fieldMeta[field];
    if (!meta || typeof rec[field] !== 'number' || historyObservationSession(meta, field)) continue;
    if (typeof current[field] !== 'number' || !Number.isFinite(current[field]) || !historyHeldSessionDate(meta, field)) continue;
    delete rec[field];
    delete rec.fieldMeta[field];
    dropped.push(field);
  }
  return dropped;
}

// Every completed close names its session. A previous close takes the provider bar's own trading date
// or, when the provider gave none, the session its bar-boundary stamp determines; a closing print takes its
// exchange-local date. A print stamped on a day its market has no session names none (historyObservationSession) and is
// held by holdRepeatedSessions. The intake step of updateHistory, exported for the history session model.
export function withHistorySession(meta, field) {
  if (!meta || meta.sessionDate) return meta;
  const session = historyObservationSession(meta, field);
  return session ? { ...meta, sessionDate: session } : meta;
}

// Futures and the dollar index settle 3.4-5.4 hours after their 17:00 ET halt, so until then the provider's previous
// close is still the session before (live 2026-11-26: the 11/25 row held the 11/24 DXY, WTI, Brent, gold and silver all
// Korean morning). For those fields the last hourly bar ending at or before 17:00 ET of the US session that just closed
// is written as that session's provisional close: typed by its own relation, never a settled close (the 17:00 print is
// 0.2-0.7% off the settle), and replaced whole by the first read of the settle (holdRepeatedSessions, mergeBackfillBars).
export const PROVISIONAL_CLOSE_RELATION = 'provisional-session-close';
export const PROVISIONAL_CLOSE_FIELDS = Object.freeze(['dxy', 'wti', 'brent', 'gold', 'silver']);
const PROVISIONAL_CUT_MINUTE = 17 * 60;
const PROVISIONAL_BAR_WINDOW_MS = 2 * 3600000; // a bar older than the hour before the halt is not the halt print
function isProvisionalClose(meta) {
  return meta?.observationRelation === PROVISIONAL_CLOSE_RELATION;
}

/** True when a read of `session` other than a provisional one is on record for the field (live, or held as a copy). */
function settledReadOnRecord(hist, field, session) {
  return (Array.isArray(hist) ? hist : []).some((row) => {
    const meta = row?.fieldMeta?.[field];
    if (typeof row?.[field] !== 'number' || !Number.isFinite(row[field]) || !meta?.observedAt) return false;
    if (meta.observationRelation === 'carried-forward') return meta.sessionDate === session && !!meta.heldRelation && meta.heldRelation !== PROVISIONAL_CLOSE_RELATION;
    return !isProvisionalClose(meta) && historyObservationSession(meta, field) === session;
  });
}

/**
 * The fields whose read in `rec` names a session before the US session that just closed, while no settled read of that
 * session is on record, once its 17:00 ET halt has passed. A day without a US session adds no session of its own (the
 * target stays the last open one), so a weekend or holiday run only ever fills a settle that is still missing.
 */
export function provisionalCloseTargets(hist, rec, nowMs, fields = PROVISIONAL_CLOSE_FIELDS) {
  const basis = latestCompletedUsSession(nowMs);
  if (!basis?.date || !Number.isFinite(basis.closeMs)) return [];
  const cutMs = basis.closeMs + (PROVISIONAL_CUT_MINUTE - nyParts(basis.closeMs).minute) * 60000;
  if (!(nowMs >= cutMs)) return [];
  const targets = [];
  for (const field of fields) {
    const read = rec?.fieldMeta?.[field];
    const readSession = typeof rec?.[field] === 'number' && read ? historyObservationSession(read, field) : null;
    if (readSession && readSession >= basis.date) continue;
    if (settledReadOnRecord(hist, field, basis.date)) continue;
    targets.push({ field, session: basis.date, cutMs });
  }
  return targets;
}

/** The last hourly bar (open stamps in seconds) ending at or before the cut, and within the hour before it; else null. */
export function provisionalCloseBar(bars, cutMs) {
  const stamps = Array.isArray(bars?.timestamp) ? bars.timestamp : [];
  const closes = Array.isArray(bars?.close) ? bars.close : [];
  let best = null;
  for (let i = 0; i < stamps.length; i += 1) {
    const openMs = Number(stamps[i]) * 1000;
    const close = closes[i] == null ? NaN : Number(closes[i]);
    if (!Number.isFinite(openMs) || !Number.isFinite(close) || close <= 0) continue;
    if (openMs + 3600000 > cutMs || openMs < cutMs - PROVISIONAL_BAR_WINDOW_MS) continue;
    if (!best || openMs > best.openMs) best = { openMs, close };
  }
  return best ? { close: best.close, observedAt: new Date(best.openMs + 3600000).toISOString() } : null;
}

/**
 * Writes each target's provisional close into `rec` (value and fieldMeta) from its hourly bars; returns what it wrote.
 * The read it replaces is an earlier session's; when that session has no settled read on record (its settle first
 * arrived in this run) it is kept in its own session's row, so the provisional close never costs a settle.
 */
export function withProvisionalCloses(hist, rec, targets, barsByField, { fetchedAt = new Date().toISOString() } = {}) {
  const written = [];
  for (const { field, session, cutMs } of Array.isArray(targets) ? targets : []) {
    const bar = provisionalCloseBar(barsByField?.[field], cutMs);
    const value = bar ? round(bar.close, 2) : null;
    if (value == null || !histValueWithinPlausibility(field, value)) continue;
    const replaced = rec.fieldMeta?.[field];
    if (Array.isArray(hist) && typeof rec[field] === 'number' && replaced) keepInSessionRow(hist, field, rec[field], replaced, rec.date);
    rec[field] = value;
    rec.fieldMeta = rec.fieldMeta || {};
    rec.fieldMeta[field] = {
      observedAt: bar.observedAt, fetchedAt, lastSuccessfulAt: fetchedAt,
      source: 'Yahoo chart (60m)', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'provisional-reference',
      marketSession: 'COMPLETED', observedMarketSession: null,
      valueBasis: PROVISIONAL_CLOSE_RELATION, observationRelation: PROVISIONAL_CLOSE_RELATION, observedAtSource: 'provider-current',
      sessionDate: session,
    };
    written.push({ field, session, value });
  }
  return written;
}

const YAHOO_CHART_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
// A rolling crude contract is read on the contract the quote priced (quotes.mjs alignRollingFuturesQuote), so the
// provisional close and the settle that replaces it are one contract's.
async function fetchProvisionalBars(targets, quotes = []) {
  const bySymbol = new Map((Array.isArray(quotes) ? quotes : []).map((q) => [q?.symbol, q]));
  const out = {};
  await mapLimit(targets, 4, async ({ field }) => {
    const symbol = Object.keys(HIST_SYMBOLS).find((sym) => HIST_SYMBOLS[sym] === field);
    const chartSymbol = bySymbol.get(symbol)?.contract || symbol;
    for (const host of YAHOO_CHART_HOSTS) {
      try {
        const res = (await fetchJSON(`${host}/v8/finance/chart/${encodeURIComponent(chartSymbol)}?interval=60m&range=5d`, {}, 1))?.chart?.result?.[0];
        if (res) { out[field] = { timestamp: res.timestamp || [], close: res.indicators?.quote?.[0]?.close || [] }; return; }
      } catch (_) { /* the other host */ }
    }
  });
  return out;
}

// ── 24-hour instruments (v60.85, live 12/2-12/4 "BTC lag") ──
// A field whose instrument trades around the clock (closeSessionMarket(field) === null: bitcoin) has one session per UTC
// day: the provider's daily bar stamped D 00:00Z closes at D+1 00:00Z. The rule, in one place:
//   - once D+1 00:00Z has passed, row D holds D's completed close from that bar, never a carried value once the bar exists;
//   - before then row D holds the previous completed close, marked carried (the intraday price lives in the market
//     snapshot, which facts.js liveObservations reads);
//   - a completed bar the provider has not served keeps the carry, is re-checked every run (its check time advances) and,
//     ALL_DAY_BAR_GAP_MS after the day ended, is a gap the history time contract counts.
// The market lane alone missed it: it learns D's close only as the next day's previous close, and Yahoo leaves BTC's just
// completed bar empty for up to seven hours after 00:00Z (12/2 00:20-06:51Z, 12/4 00:20Z+), so the 12/1 and 12/3 rows kept
// the day before's close and the 12/2 and 12/4 rows had none; a refresh outage over a whole UTC day lost the close for good.
export const ALL_DAY_HISTORY_FIELDS = Object.freeze(HIST_MARKET_FIELDS.filter((field) => closeSessionMarket(field) === null));
export const ALL_DAY_LOOKBACK_DAYS = 7;
export const ALL_DAY_BAR_GAP_MS = 12 * 3600000;
const UTC_DAY_MS = 86400000;
const utcDayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const positive = (value) => { const number = readNumber(value); return number > 0 ? number : null; };

/**
 * The completed UTC-day closes in a provider daily chart of a 24-hour instrument ({timestamp: bar opens in seconds, open,
 * close}), keyed by session date. A bar counts once its day has ended. Its close is the bar's own close or, while the provider
 * has not filled the completed bar, the next bar's open: Yahoo's BTC-USD daily open equals the previous bar's close exactly
 * (7 of 7 bars 11/26-12/2, read 2026-12-04 00:39Z while the 12/3 bar was still empty and the 12/4 bar opened at 52,761.32).
 */
export function allDayCompletedCloses(bars, nowMs) {
  const stamps = Array.isArray(bars?.timestamp) ? bars.timestamp : [];
  const opens = Array.isArray(bars?.open) ? bars.open : [];
  const closes = Array.isArray(bars?.close) ? bars.close : [];
  const indexByOpen = new Map(stamps.map((stamp, i) => [Number(stamp) * 1000, i]));
  const out = new Map();
  for (const [openMs, i] of indexByOpen) {
    if (!Number.isFinite(openMs) || openMs % UTC_DAY_MS !== 0 || !(openMs + UTC_DAY_MS <= nowMs)) continue;
    const own = positive(closes[i]);
    const next = indexByOpen.get(openMs + UTC_DAY_MS);
    const close = own ?? (next == null ? null : positive(opens[next]));
    if (close == null) continue;
    out.set(utcDayOf(openMs), { close: round(close, 2), observedAt: new Date(openMs).toISOString(), closeFrom: own != null ? 'daily-bar-close' : 'next-bar-open' });
  }
  return out;
}

/** True when the row's cell is a settled read of the row's own session (not carried, not provisional). */
function ownsAllDaySession(row, field) {
  const meta = row?.fieldMeta?.[field];
  return typeof row?.[field] === 'number' && Number.isFinite(row[field]) && !!meta?.observedAt && meta.observationRelation !== 'carried-forward'
    && !isProvisionalClose(meta) && historyObservationSession(meta, field) === row.date;
}

/** The completed UTC days of the lookback window before `nowMs`'s day, oldest first. */
function completedAllDayDates(nowMs, lookbackDays = ALL_DAY_LOOKBACK_DAYS) {
  const today = Date.parse(`${utcDayOf(nowMs)}T00:00:00Z`);
  return Array.from({ length: lookbackDays }, (_, i) => utcDayOf(today - (lookbackDays - i) * UTC_DAY_MS));
}

/** The 24-hour fields with a completed day in the window whose row does not own its close and that `rec` does not bring. */
export function allDayFieldsNeedingBars(hist, rec, nowMs, { fields = ALL_DAY_HISTORY_FIELDS, lookbackDays = ALL_DAY_LOOKBACK_DAYS } = {}) {
  const rows = Array.isArray(hist) ? hist : [];
  return fields.filter((field) => {
    const brought = typeof rec?.[field] === 'number' && rec.fieldMeta?.[field] ? historyObservationSession(rec.fieldMeta[field], field) : null;
    return completedAllDayDates(nowMs, lookbackDays).some((date) => date !== brought && !ownsAllDaySession(rows.find((row) => row?.date === date), field));
  });
}

/**
 * Writes each completed day's close (allDayCompletedCloses) into its own row wherever that row does not own it: a carried
 * copy, an empty cell, a read of another session, or a missing row. A close taken from the next bar's open yields to the
 * bar's own close once the provider fills it (the replaced value is kept in `revisions`). Runs before the market lane's
 * keeper and upsert, so today's previous-close read of the same session is held, not filed again. Returns what it wrote.
 */
export function settleAllDayRows(hist, closesByField, { nowMs, fetchedAt = new Date(nowMs).toISOString(), fields = ALL_DAY_HISTORY_FIELDS, lookbackDays = ALL_DAY_LOOKBACK_DAYS } = {}) {
  const rows = Array.isArray(hist) ? hist : [];
  const written = [];
  for (const field of fields) {
    const closes = closesByField?.[field];
    if (!(closes instanceof Map)) continue;
    for (const date of completedAllDayDates(nowMs, lookbackDays)) {
      const bar = closes.get(date);
      if (!bar || !histValueWithinPlausibility(field, bar.close)) continue;
      let row = rows.find((candidate) => candidate?.date === date);
      const meta = row?.fieldMeta?.[field];
      const owned = ownsAllDaySession(row, field);
      const upgrade = owned && meta.closeFrom === 'next-bar-open' && bar.closeFrom === 'daily-bar-close' && row[field] !== bar.close;
      if (owned && !upgrade) continue;
      if (!row) { row = { date, fieldMeta: {} }; rows.push(row); }
      row.fieldMeta = row.fieldMeta || {};
      const replaced = typeof row[field] === 'number' ? { value: row[field], relation: meta?.observationRelation || null, sessionDate: meta?.sessionDate || null } : null;
      row[field] = bar.close;
      row.fieldMeta[field] = {
        observedAt: bar.observedAt, fetchedAt, lastSuccessfulAt: fetchedAt,
        source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'research-history',
        marketSession: 'COMPLETED', valueBasis: 'latest-completed-close',
        observationRelation: 'latest-completed-close', observedAtSource: 'provider-current',
        sessionDate: date, closeFrom: bar.closeFrom,
        ...(upgrade ? { revisions: [...(Array.isArray(meta.revisions) ? meta.revisions : []), { value: replaced.value, observedAt: meta.observedAt || null, fetchedAt: meta.fetchedAt || null, revisedAt: fetchedAt, closeFrom: 'next-bar-open' }].slice(-5) } : {}),
        ...(!owned && replaced?.relation === 'carried-forward' ? { replacedCarriedFrom: meta.carriedFrom || null } : {}),
      };
      written.push({ date, field, value: bar.close, closeFrom: bar.closeFrom, ...(replaced ? { replaced } : {}) });
    }
  }
  rows.sort((a, b) => String(a?.date || '').localeCompare(String(b?.date || '')));
  return written;
}

/**
 * After the hold and alignment steps: today's row of a 24-hour field without a value takes the previous completed close as a
 * carried copy (heldReason day-in-progress), and every completed day whose bar is still missing keeps its carry with this
 * run as its check time (barPendingSince marks the first such run). Returns the pending days; `overdue` once
 * ALL_DAY_BAR_GAP_MS has passed since the day ended.
 */
export function carryAllDayCells(hist, { nowMs, fetchedAt = new Date(nowMs).toISOString(), fields = ALL_DAY_HISTORY_FIELDS, lookbackDays = ALL_DAY_LOOKBACK_DAYS } = {}) {
  const rows = (Array.isArray(hist) ? hist : []).filter((row) => row && isoDay(row.date)).sort((a, b) => a.date.localeCompare(b.date));
  const today = utcDayOf(nowMs);
  const pending = [];
  for (const field of fields) {
    const current = rows.find((row) => row.date === today);
    const owner = rows.filter((row) => row.date < today && ownsAllDaySession(row, field)).at(-1);
    // An empty cell, or this lane's own copy of a close older than the latest one on record (a bar settled after it was
    // written); a copy of the market read stays as read, so the row matches the snapshot's previous close.
    const stale = current?.fieldMeta?.[field]?.heldReason === 'day-in-progress' && owner && current.fieldMeta[field].carriedFrom !== owner.date;
    if (current && (typeof current[field] !== 'number' || stale)) {
      if (owner) {
        const { revisions, keptFromRow, replacedCarriedFrom, closeFrom, barPendingSince, ...observation } = owner.fieldMeta[field];
        current[field] = owner[field];
        current.fieldMeta = current.fieldMeta || {};
        current.fieldMeta[field] = {
          ...observation, fetchedAt, lastSuccessfulAt: fetchedAt, marketSession: 'COMPLETED', valueBasis: observation.valueBasis || 'latest-completed-close',
          allowedUse: 'reference-only', observationRelation: 'carried-forward', heldRelation: observation.observationRelation || null,
          heldReason: 'day-in-progress', carriedFrom: owner.date, sessionDate: historyObservationSession(owner.fieldMeta[field], field),
        };
      }
    }
    for (const date of completedAllDayDates(nowMs, lookbackDays)) {
      const row = rows.find((candidate) => candidate.date === date);
      if (!row || ownsAllDaySession(row, field)) continue;
      const meta = row.fieldMeta?.[field];
      if (typeof row[field] === 'number' && meta) row.fieldMeta[field] = { ...meta, fetchedAt, lastSuccessfulAt: fetchedAt, barPendingSince: meta.barPendingSince || fetchedAt };
      pending.push({ date, field, overdue: nowMs >= Date.parse(`${date}T00:00:00Z`) + UTC_DAY_MS + ALL_DAY_BAR_GAP_MS });
    }
  }
  return pending;
}

/** The provider's recent daily bars (opens and closes) of each 24-hour field; a field the provider does not answer is left out. */
async function fetchAllDayBars(fields) {
  const out = {};
  await mapLimit(fields, 2, async (field) => {
    const symbol = Object.keys(HIST_SYMBOLS).find((sym) => HIST_SYMBOLS[sym] === field);
    for (const host of YAHOO_CHART_HOSTS) {
      try {
        const res = (await fetchJSON(`${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=10d`, {}, 1))?.chart?.result?.[0];
        const quote = res?.indicators?.quote?.[0];
        if (res && Array.isArray(res.timestamp)) { out[field] = { timestamp: res.timestamp, open: quote?.open || [], close: quote?.close || [] }; return; }
      } catch (_) { /* the other host */ }
    }
  });
  return out;
}

export function usPreOpenIndexPrint(symbol, observedAt) {
  if (!/^\^(VIX|VIX3M|VVIX|GSPC|IXIC|NDX|DJI|RUT|TNX)$/.test(String(symbol || ''))) return false;
  const at = Date.parse(observedAt || '');
  if (!Number.isFinite(at)) return false;
  const parts = nyParts(at);
  const day = new Date(at).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' });
  return !['Sat', 'Sun'].includes(day) && parts.minute < 9 * 60 + 30;
}

// Futures, DXY and FX reopen at 18:00 ET for the next trading day. A print from that evening (the 10/04 and 10/11
// Sunday 23:01-23:26Z WTI/DXY/gold/won prints filed as MARKET_CLOSED) belongs to a session that has not completed, so
// it is never a completed close; the history takes the previous completed close instead.
// v58.71 (pipeline audit): spot FX reopens at 17:00 ET, an hour before futures — the Sunday 21:17Z (17:17 EDT) won and
// yen prints of 10/18 were filed as a completed "Sunday session" and became Monday's base.
export function continuousReopenPrint(symbol, observedAt) {
  if (!/(=F|=X)$|^DX-Y\.NYB$/.test(String(symbol || ''))) return false;
  const at = Date.parse(observedAt || '');
  if (!Number.isFinite(at)) return false;
  const day = new Date(at).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' });
  const reopenMinute = /=X$/.test(String(symbol)) ? 17 * 60 : 18 * 60;
  return !['Fri', 'Sat'].includes(day) && nyParts(at).minute >= reopenMinute;
}

// An observation keeps its own session boundary after a weekend or holiday halt.
export function requiresPreviousClose(symbol, observedAt, session) {
  return ['CURRENT_SESSION', 'DELAYED_IN_SESSION'].includes(session)
    || usPreOpenIndexPrint(symbol, observedAt) || continuousReopenPrint(symbol, observedAt);
}

// ── WO-7 (ops): 일별 히스토리 축적 (public-data/history.json) ──
// 왜: data.json은 매 실행 덮어쓰기라 과거가 안 남는다. 52주 VIX(IV Rank)·breadth 사이클·F&G 추이
//     차트가 하드코딩 시드 배열에 의존하는 근본 원인. 하루 1건(같은 날은 최신값으로 upsert =
//     마지막 실행이 종가에 가까움)씩 핵심 지표를 append → 시간이 지나면 사이트가 자체 실데이터 사용.
// 핵심 심볼(SPX/VIX) 없으면 스킵(널 레코드 오염 방지). ~420일(14개월) cap.
// An intraday feed may offer only approximate previous closes for both indices.
// The same UTC bucket already holds the exact prior close from the morning run.
// The sparse upsert preserves that evidence without stamping a new observation.
export function hasRecordedCoreClose(hist, nowMs, quotes) {
  const session = latestCompletedUsSession(nowMs)?.date;
  const today = new Date(nowMs).toISOString().slice(0, 10);
  if (!session || session >= today) return false;
  const row = hist.find((item) => item.date === today);
  return [['^GSPC', 'spx'], ['^VIX', 'vix']].some(([symbol, field]) => {
    const quote = quotes[symbol];
    const meta = row?.fieldMeta?.[field];
    return ['CURRENT_SESSION', 'DELAYED_IN_SESSION'].includes(quote?.observedMarketSession)
      && histValueWithinPlausibility(field, row?.[field]) && Number.isFinite(row?.[field])
      && meta?.marketSession === 'COMPLETED' && !meta.closeApproximate
      && ['latest-completed-close', 'previous-completed-close'].includes(meta.valueBasis)
      && meta.sessionDate === session && Date.parse(meta.observedAt) <= nowMs;
  });
}

// A retained revision belongs to an earlier observation window. Never append
// a new UTC bar under it even when a failed attempt includes its own quotes.
export async function recordPublishedHistory(data, publication, officialFx, writer = updateHistory) {
  if (publication?.published !== true || !publication.snapshot) return null;
  return writer(data, publication.snapshot, officialFx);
}

export async function updateHistory(data, marketSnapshot = null, officialFx = null) {
  try {
    const snapshotBySym = new Map((marketSnapshot?.quotes || []).map((row) => [row.instrumentId, row]));
    const bySymQuote = {};
    const bySym = {};
    for (const q of data.quotes || []) {
      // A retained last-known-good snapshot (publication blocked this cycle) labels an earlier observation; its session
      // belongs to this quote only when both describe the same print.
      const snapshotRow = snapshotBySym.get(q.symbol);
      const samePrint = snapshotRow && Date.parse(snapshotRow.observedAt || '') === Date.parse(q.observedAt || '');
      const session = (samePrint && snapshotRow.session) || deriveMarketSession({
        instrumentId: q.symbol,
        observedAt: q.observedAt,
        providerSession: q.marketSession || q.marketState,
        now: Date.parse(data.meta?.generatedAt || '') || Date.now(),
      });
      const isOpenPoint = session === 'CURRENT_SESSION' || session === 'DELAYED_IN_SESSION';
      const previousClose = Number(q.regularMarketPreviousClose ?? q.chartPreviousClose);
      const previousObservedAt = q.regularMarketPreviousCloseObservedAt || null;
      // VIX-family indices also print in Cboe's extended hours; a weekday print before the 09:30 ET open
      // is that session's pre-open value, not a completed close (10/12 07:01 ET VIX 15.48 was filed as one).
      // An evening reopen print of a futures/FX/DXY session is the same case (continuousReopenPrint).
      const preOpenPrint = !isOpenPoint && requiresPreviousClose(q.symbol, q.observedAt, session);
      // An hourly stand-in for an empty daily bar (quotes.mjs previousCloseApproximate) prices the change, not history.
      const usePreviousClose = (isOpenPoint || preOpenPrint) && Number.isFinite(previousClose) && previousClose > 0 && !q.previousCloseApproximate;
      // In session without a previous close there is no completed close to record; the
      // intraday price must not be written as one (fail closed, like P1095's timestamp rule).
      bySym[q.symbol] = usePreviousClose ? previousClose : (isOpenPoint || preOpenPrint) ? null : q.regularMarketPrice;
      // A history row is a completed daily close, not the provider's intraday
      // previous-value anchor — and that holds for 24/7 assets too. BTC/ETH have a real
      // previous completed daily bar (regularMarketPreviousClose, stamped with the boundary
      // that closed it, see regularMarketPreviousCloseObservedAt above), so they take the
      // same path as sessioned instruments.
      // This lane used to override continuous quotes back to regularMarketPrice.
      // P1144's premise ("a 24/7 quote has no previous completed day") was false — the daily
      // chart provides one — and recording a mid-day observation as a completed daily close is
      // exactly what ci-history-field-time-contract-check rejects as "in-session observation
      // promoted as daily close", which kept CI red and Pages undeployed.
      // A previous-completed-close value must not inherit the CURRENT
      // observation's timestamp. The old fallback (`previousObservedAt || q.observedAt`)
      // did exactly that whenever the provider omitted
      // `regularMarketPreviousCloseObservedAt`, so history.json published the prior
      // session's close stamped with the current cut (dxy/wti/gold/kospi/kosdaq/btc):
      // 14 fields split across two time conventions, six of them shifted by a session,
      // with nothing marking the substitution. Fail closed instead — no timestamp means
      // a consumer must not read the value as a current observation.
      const effectiveUsePreviousClose = usePreviousClose;
      const bySymQuoteEntry = {
        ...q,
        observedAt: effectiveUsePreviousClose ? previousObservedAt : q.observedAt,
        observationRelation: effectiveUsePreviousClose ? 'previous-completed-close' : 'latest-completed-close',
        observedAtSource: effectiveUsePreviousClose
          ? (previousObservedAt ? 'provider-previous-close' : 'unavailable')
          : 'provider-current',
        marketSession: 'COMPLETED',
        observedMarketSession: session,
        valueBasis: effectiveUsePreviousClose ? 'previous-completed-close' : 'latest-completed-close',
        allowedUse: 'completed-market-series',
        sessionDate: effectiveUsePreviousClose ? (q.previousCloseSessionDate || null) : null,
        // Lag evidence (v60.85): the provider's own print time, and why its value was not taken as this session's close.
        providerAt: q.observedAt || null,
        ...(effectiveUsePreviousClose ? { notTaken: isOpenPoint ? 'classified-in-session' : 'pre-open-print' } : {}),
      };
      bySymQuote[q.symbol] = bySymQuoteEntry;
      if (q.symbol === 'DX-Y.NYB') {
        console.log('[history-close]', JSON.stringify({ symbol: q.symbol, observedAt: q.observedAt, session,
          snapshotAt: snapshotRow?.observedAt, basis: bySymQuoteEntry.valueBasis, price: q.regularMarketPrice,
          previousClose, history: bySym[q.symbol] }));
      }
    }
    const pick = (s) => (typeof bySym[s] === 'number' && isFinite(bySym[s])) ? round(bySym[s], FOUR_PLACE_QUOTES.has(s) ? 4 : 2) : null;
    // P1246 (품질 경계): 히스토리에 실릴 값은 선언된 타당 범위 안에 있어야 한다. 범위 밖 값은 관측이
    // 아니라 공급자 오류로 취급해 null로 남긴다(값도 fieldMeta도 없음 — P1101의 무관측 표기).
    const pickField = (field, symbol) => {
      const value = pick(symbol);
      if (value == null) return null;
      if (histValueWithinPlausibility(field, value)) return value;
      console.warn(`[fetch-data] history: ${field}(${symbol})=${value} 이 타당 범위 밖 — 관측으로 기록하지 않음`);
      return null;
    };
    let hist = [];
    try { hist = readHistoryRows(JSON.parse(await readFile(HIST, 'utf8'))); } catch { /* 최초 실행 */ } // v1 or history.v2
    if (pick('^GSPC') === null && pick('^VIX') === null &&
        !hasRecordedCoreClose(hist, Date.parse(data.meta?.generatedAt || '') || Date.now(), bySymQuote)) {
      console.warn('[fetch-data] history: 핵심 심볼(SPX/VIX) 없음 — 히스토리 갱신 스킵');
      return null;
    }
    const fetchedAt = data.meta?.generatedAt || new Date().toISOString();
    const cycleEnd = data.meta?.newsCycleEnd || fetchedAt;
    boundPreviousCloseToCut({ bySym, bySymQuote, cycleEnd });
    const fieldMeta = {};
    const historyMeta = (field, quote, fallback = {}) => ({
      observedAt: quote?.observedAt || fallback.observedAt || null,
      fetchedAt: quote?.fetchedAt || fetchedAt,
      lastSuccessfulAt: quote?.fetchedAt || fetchedAt,
      source: quote?.source || fallback.source || 'Yahoo chart',
      sourceKind: quote?.sourceTier || fallback.sourceKind || 'public-information-service',
      allowedUse: quote?.allowedUse || fallback.allowedUse || 'reference',
      marketSession: quote?.marketSession || quote?.marketState || fallback.marketSession || null,
      observedMarketSession: quote?.observedMarketSession || fallback.observedMarketSession || null,
      valueBasis: quote?.valueBasis || fallback.valueBasis || null,
      // bySymQuote computes observationRelation/observedAtSource, but this projection
      // dropped both, so history.json never published the substitution marker the
      // previous-completed-close fix was supposed to expose. The artifact gate skipped its
      // assertions forever because it looks for exactly this field. Publish what the
      // producer already knows instead of recomputing it downstream.
      observationRelation: quote?.observationRelation || fallback.observationRelation || 'latest-completed-close',
      observedAtSource: quote?.observedAtSource || fallback.observedAtSource || 'provider-current',
      ...(quote?.sessionDate ? { sessionDate: quote.sessionDate } : {}),
      ...(quote?.providerAt ? { providerAt: quote.providerAt } : {}),
      ...(quote?.notTaken ? { notTaken: quote.notTaken } : {}),
    });
    // 값과 증거를 **한 번의 열거**에서 만든다. 종전에는 `rec`의 명시적 pick 목록과 이 루프가
    // 같은 HIST_SYMBOLS 매핑을 두 번 나열해, 한쪽만 고치면 값과 fieldMeta가 서로 다른 필드 집합을
    // 갖게 됐다(새 필드를 추가할 때 특히 조용히 어긋난다).
    const fieldValues = {};
    for (const [sym, field] of Object.entries(HIST_SYMBOLS)) {
      const value = pickField(field, sym);
      if (value === null) continue;
      fieldValues[field] = value;
      fieldMeta[field] = withHistorySession(historyMeta(field, bySymQuote[sym]), field);
    }
    // A retained Fear & Greed value (source-planes fallback: stale-reference) is not a new observation; the row keeps
    // only what the publisher's dated series gives it below.
    const fgCurrent = typeof data.fearGreed?.score === 'number' && !['stale-reference', 'unavailable'].includes(data.fearGreed.status);
    if (fgCurrent) {
      const rawAsOf = data.fearGreed.asOf;
      const asOfMs = typeof rawAsOf === 'number' ? (rawAsOf < 1e12 ? rawAsOf * 1000 : rawAsOf) : Date.parse(rawAsOf || '');
      fieldMeta.fg = historyMeta('fg', null, {
        observedAt: Number.isFinite(asOfMs) ? new Date(asOfMs).toISOString() : null,
        source: data.fearGreed._source || 'CNN Fear & Greed',
        sourceKind: 'public-api',
        allowedUse: 'reference',
        // F&G is a publisher-dated daily value, not a market close cut.
        observationRelation: 'day-scoped-published',
        observedAtSource: Number.isFinite(asOfMs) ? 'publisher-as-of' : 'unavailable',
      });
    }
    const today = new Date(fetchedAt).toISOString().slice(0, 10); // UTC 일자 bucket; fieldMeta is authoritative
    const rec = {
      date: today,
      seriesMode: 'completed-market-cut',
      cycleEnd: cycleEnd,
      marketSnapshotRevision: data.meta?.marketSnapshotRevision || marketSnapshot?.revision || null,
      ...fieldValues,
      fg: fgCurrent ? data.fearGreed.score : null,
      fieldMeta,
    };
    // CNN publishes a dated historical series in the same response as the
    // current Fear & Greed value. Backfill those observations with their real
    // dates instead of waiting 60 future refresh cycles or inventing history.
    for (const point of Array.isArray(data.fearGreed?.history) ? data.fearGreed.history : []) {
      const date = String(point?.observedAt || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || readNumber(point?.score) == null) continue;
      let row = hist.find((item) => item?.date === date);
      if (!row) { row = { date, fieldMeta: {} }; hist.push(row); }
      const meta = {
        observedAt: point.observedAt,
        fetchedAt,
        lastSuccessfulAt: fetchedAt,
        source: 'CNN Fear & Greed historical graph',
        sourceKind: 'secondary-index',
        allowedUse: 'reference-history'
      };
      // The graph returns the same year of points every cycle; a point already on record keeps its check time
      // (this lane restamped 251 rows on every refresh, so each commit rewrote the whole file).
      if (row.fg === Number(point.score) && sameObservation(row.fieldMeta?.fg, meta)) continue;
      row.fg = Number(point.score);
      row.fieldMeta = row.fieldMeta || {};
      row.fieldMeta.fg = meta;
    }
    // `fieldMeta.fg` cites the CNN historical graph, so the row value must be
    // that series' point for the day. The headline `fearGreed.score` is rounded
    // separately, and spreading it over the row published 26 beside provenance
    // that recorded 26.11.
    const fgSeriesValue = hist.find((row) => row?.date === today)?.fg;
    if (readNumber(fgSeriesValue) != null) rec.fg = Number(fgSeriesValue);
    // 최초/얇을 때(또는 BACKFILL=1) 6개월 일별 종가로 과거 시드 — 차트 대기 제거(멱등).
    let backfilled = 0;
    const needsFieldMeta = hist.some(row => HIST_MARKET_FIELDS.some(field => typeof row?.[field] === 'number' && !row?.fieldMeta?.[field]?.observedAt));
    const thinField = (field) => hist.filter((row) => typeof row?.[field] === 'number' && Number.isFinite(row[field])).length < 60;
    const needsFieldBackfill = HIST_MARKET_FIELDS.some((field) => !AUX_HIST_FIELDS.has(field) && thinField(field));
    const thinAux = AUX_HIST_SYMBOLS.filter((sym) => thinField(HIST_SYMBOLS[sym]));
    const missingSessions = missingRecentUsSessions(hist);
    if (missingSessions.length) console.log(`[fetch-data] 최근 미국 거래일 종가 누락 ${missingSessions.join(',')} — 일봉 백필 실행`);
    const heldFields = heldUsSessionFields(hist, Date.parse(fetchedAt) || Date.now());
    if (heldFields.length) console.log(`[fetch-data] 미국 거래일인데 이전 종가로 채워진 값 ${heldFields.length}건 (${heldFields.slice(0, 6).map((row) => `${row.field} ${row.date}`).join(', ')}) — 일봉 백필 실행`);
    // A held weekday field refetches only its own symbols, at most once an hour (minute < 30) like the aux lane, so
    // a session the provider never serves costs a few requests an hour, not a full one-year refetch every cycle.
    const heldSyms = [...new Set(heldFields.map((row) => Object.keys(HIST_SYMBOLS).find((sym) => HIST_SYMBOLS[sym] === row.field)).filter(Boolean))];
    if (hist.length < 60 || process.env.BACKFILL === '1' || needsFieldMeta || needsFieldBackfill || missingSessions.length) {
      try { const bf = await backfillHistory(hist); hist = bf.hist; backfilled = bf.added; } catch (e) { console.warn('[fetch-data] backfill 실패(무시):', e && e.message || e); }
    } else if (heldSyms.length && new Date(fetchedAt).getUTCMinutes() < 30) {
      try { const bf = await backfillHistory(hist, heldSyms); hist = bf.hist; backfilled = bf.added; console.log(`[fetch-data] held-session backfill ${heldSyms.join(',')}`); } catch (e) { console.warn('[fetch-data] held-session backfill 실패(무시):', e && e.message || e); }
    } else if (thinAux.length && new Date(fetchedAt).getUTCMinutes() < 30) {
      try { const bf = await backfillHistory(hist, thinAux); hist = bf.hist; backfilled = bf.added; console.log(`[fetch-data] aux history backfill ${thinAux.join(',')}: +${bf.added}`); } catch (e) { console.warn('[fetch-data] aux backfill 실패(무시):', e && e.message || e); }
    }
    hist = carryForwardHistoryEvidence(hist);
    const provisionalTargets = provisionalCloseTargets(hist, rec, Date.parse(fetchedAt) || Date.now());
    if (provisionalTargets.length) {
      const provisional = withProvisionalCloses(hist, rec, provisionalTargets, await fetchProvisionalBars(provisionalTargets, data.quotes), { fetchedAt });
      console.log(`[fetch-data] history: provisional ${provisionalTargets[0].session} close (17:00 ET print, settle pending) ${provisional.map((row) => `${row.field} ${row.value}`).join(', ') || 'none — hourly bars unavailable'}`);
    }
    const runMs = Date.parse(fetchedAt) || Date.now();
    const allDayFields = allDayFieldsNeedingBars(hist, rec, runMs);
    if (allDayFields.length) {
      const bars = await fetchAllDayBars(allDayFields);
      const closesByField = Object.fromEntries(Object.entries(bars).map(([field, chart]) => [field, allDayCompletedCloses(chart, runMs)]));
      const settled = settleAllDayRows(hist, closesByField, { nowMs: runMs, fetchedAt });
      console.log(`[fetch-data] history: 24-hour daily closes ${settled.map((row) => `${row.field} ${row.date} ${row.value} (${row.closeFrom})`).join(', ') || `none served yet (${allDayFields.join(', ')})`}`);
    }
    const sessionless = dropSessionlessReads(hist, today, rec);
    if (sessionless.length) console.log(`[fetch-data] history: ${sessionless.length} read(s) stamped on a day without a session kept out of today's row (${sessionless.join(', ')})`);
    const displaced = keepDisplacedSessions(hist, today, rec);
    if (displaced.length) console.log(`[fetch-data] history: kept ${displaced.length} session close(s) in their own rows before the upsert (${displaced.map((row) => `${row.field} ${row.session}`).join(', ')})`);
    const earlier = keepEarlierSessionReads(hist, today, rec);
    if (earlier.length) console.log(`[fetch-data] history: filed ${earlier.length} previous close(s) under their own session row (${earlier.map((row) => `${row.field} ${row.session}`).join(', ')})`);
    const idx = hist.findIndex(h => h && h.date === today);
    if (idx >= 0) hist[idx] = { ...hist[idx], ...rec, fieldMeta: { ...(hist[idx].fieldMeta || {}), ...fieldMeta } }; else hist.push(rec); // 같은 날 = upsert
    // A session already recorded on an earlier row is held on this one, never a second observation.
    const held = holdRepeatedSessions(hist, { at: fetchedAt });
    if (held.held.length || held.revised.length) console.log(`[fetch-data] history: 같은 세션 반복 ${held.held.length}건 보류 표시, 재조회 갱신 ${held.revised.length}건`);
    const copies = alignHeldCopies(hist);
    if (copies.length) console.log(`[fetch-data] history: held copies set to their session's recorded close ${copies.length} (${copies.slice(0, 6).map((row) => `${row.field} ${row.date}`).join(', ')})`);
    const allDayPending = carryAllDayCells(hist, { nowMs: runMs, fetchedAt });
    if (allDayPending.length) console.log(`[fetch-data] history: 24-hour daily bar not served yet ${allDayPending.map((row) => `${row.field} ${row.date}${row.overdue ? ' (gap)' : ''}`).join(', ')}`);
    hist.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    if (hist.length > 420) hist = hist.slice(hist.length - 420);  // 14개월 cap
    await atomicWriteFile(HIST, JSON.stringify(compactHistoryRows(normalizeHistoryRows(hist)))); // HISTORY_WRITE_SCHEMA (history-rows.js)
    // 이번 실행이 실제로 기록한 USD/KRW 확정 종가. FRED DEXKOUS 교차검증이 이 값을 기준으로
    // 삼는다 — 아티팩트가 실제로 담은 값이어야 검증이 의미를 갖는다. 없으면 null로 남겨 교차검증이
    // "판정 불가"를 말하게 한다(값을 지어내지 않는다).
    const fxObservation = Number.isFinite(fieldValues.usdkrw)
      ? { value: fieldValues.usdkrw, date: today, observedAt: fieldMeta.usdkrw?.observedAt || null, valueBasis: fieldMeta.usdkrw?.valueBasis || null }
      : null;
    // 공식 관측일과 **같은 시점**의 우리 확정 종가를 골라 비교한다. 하루 어긋난 봉까지는 같은
    // 시점으로 보되 실제 날짜를 레코드에 남긴다. 그 이상 벌어지면 최신값으로 대신하지 않고 '판정 불가'
    // 로 남긴다 — 시점이 다른 두 값을 비교해 불일치라고 말하는 것은 공표 지연을 데이터 오류로
    // 오표기하는 것이다.
    const officialDate = String(officialFx?.observedAt || '').slice(0, 10);
    const alignedRow = /^\d{4}-\d{2}-\d{2}$/.test(officialDate)
      ? [officialDate,
          new Date(Date.parse(`${officialDate}T00:00:00Z`) - 86400000).toISOString().slice(0, 10),
          new Date(Date.parse(`${officialDate}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)]
        .map((candidate) => hist.find((row) => row && row.date === candidate && Number.isFinite(row.usdkrw)))
        .find(Boolean) || null
      : null;
    const fxCrossCheck = compareUsdKrwCrossCheck({
      provider: alignedRow
        ? { value: alignedRow.usdkrw, date: alignedRow.date, observedAt: alignedRow.fieldMeta?.usdkrw?.observedAt || `${alignedRow.date}T00:00:00.000Z` }
        : null,
      latestProvider: fxObservation,
      official: officialFx,
    });
    return { days: hist.length, today, upsert: idx >= 0 ? 'update' : 'append', backfilled, fxCrossCheck };
  } catch (e) {
    console.warn('[fetch-data] history 갱신 실패(무시):', e && e.message || e);
    return null;
  }
}

/**
 * P1192 (P1095 권위): 한 행의 완료 컷을 넘는 `previous-completed-close` 스탬프를 직전 bar 경계로
 * 되돌린다. Yahoo는 진행 중 bar를 그 bar의 개시 시각으로 스탬프하는데, FX/상품 일봉 경계(00:00Z)가
 * KST-08:00 뉴스 컷(23:00Z)보다 뒤라 그 경계가 컷을 넘는다. 값은 **실제 확정 종가**이므로 버리지
 * 않고 bar 경계로 앉히고, 그마저 컷을 넘으면 값을 싣지 않는다 — 컷을 늘리거나 시각만 바꾸는 위장은
 * 두 게이트(P1095·history-time)가 동시에 금지한다. `bySym`/`bySymQuote`를 제자리에서 고친다.
 */
export function boundPreviousCloseToCut({ bySym, bySymQuote, cycleEnd } = {}) {
  const cutMs = Date.parse(cycleEnd);
  const adjusted = [];
  const dropped = [];
  for (const [sym, quote] of Object.entries(bySymQuote || {})) {
    if (!quote || quote.observationRelation !== 'previous-completed-close') continue;
    const stamp = Date.parse(quote.observedAt || '');
    if (!Number.isFinite(stamp) || !Number.isFinite(cutMs) || stamp <= cutMs) continue;
    const fallback = quote.previousBarOpenedAt || null;
    if (!fallback || !(Date.parse(fallback) <= cutMs)) {
      if (bySym) bySym[sym] = null;
      delete bySymQuote[sym];
      dropped.push(sym);
      continue;
    }
    bySymQuote[sym] = { ...quote, observedAt: fallback, observedAtBoundary: 'previous-bar-open', observedAtCandidate: quote.observedAt };
    adjusted.push({ sym, from: quote.observedAt, to: fallback });
  }
  return { adjusted, dropped };
}

// Expert review #7: the AI saw the screen's close-basis readings only as prompt prose, and the
// one typed VIX/^TNX evidence it had (the live decision bundle) was `stale` after the bell, so every current number
// in an answer was dropped and the reply opened with "최신 수치의 근거를 확인하지 못했습니다". The completed closes the
// screen reads are published here as typed reference evidence: fixed metric ids, the real close date as `asOf`, one
// source ('close-basis'), so a claim can bind to exactly the value the user sees. Live rows stay live; a stale live
// row is pointed at its close-basis substitute instead of being silently relabelled.
import { alignMarketInputs, buildCloseSeries, krSessionThrough, sessionPointBack } from '../../domain/briefing/market-read.js';
import { countOpenSessionsBetween, latestCompletedUsSession } from '../../domain/market/session/market-calendar.js';
import { closeChange } from '../../domain/market/session/market-windows.js';
import { bp } from '../../domain/market/session/session-stats.js';
import { isFiniteNumber as finite } from '../../domain/shared/number.js';

export const CLOSE_BASIS_SOURCE = 'close-basis';
export const CLOSE_BASIS_VERSION = 'close-basis-evidence.v1';

// `change`: 'pct' publishes a one-session % change row, 'bp' a basis-point change row (rates never move in %).
const METRICS = Object.freeze([
  { field: 'spx', metric: 'close.spx', entity: 'SPX', label: 'S&P 500 종가', unit: 'index', digits: 2, change: 'pct', chg20: 'pct', symbols: ['^GSPC', 'SPX'] },
  { field: 'nasdaq', metric: 'close.nasdaq', entity: 'NASDAQ', label: '나스닥 종합 종가', unit: 'index', digits: 2, change: 'pct', chg20: 'pct', symbols: ['^IXIC'] },
  // The leadership read (나스닥 100 · 반도체) and the 차트 page's default QQQ/SPY/IWM set judge on these closes, but the chat
  // had no typed row for them: "QQQ와 SOXX 중 한 달 더 약한 쪽" was answered "검증 evidenceId 없음" after the bell. The
  // ETFs track the index, so the label names the ETF beside the index; SOXX is the ETF's own close.
  { field: 'ndx', metric: 'close.ndx', entity: 'NDX', label: '나스닥 100 종가(QQQ 추종 지수)', unit: 'index', digits: 2, change: 'pct', chg20: 'pct', symbols: ['^NDX', 'NDX'] },
  { field: 'rut', metric: 'close.rut', entity: 'RUT', label: '러셀 2000 종가(IWM 추종 지수)', unit: 'index', digits: 2, change: 'pct', chg20: 'pct', symbols: ['^RUT', 'RUT'] },
  { field: 'soxx', metric: 'close.soxx', entity: 'SOXX', label: 'SOXX 종가', unit: 'usd', digits: 2, change: 'pct', chg20: 'pct', symbols: ['SOXX'] },
  { field: 'vix', metric: 'close.vix', entity: 'VIX', label: 'VIX 종가', unit: 'index', digits: 2, change: 'pct', symbols: ['^VIX', 'VIX'] },
  { field: 'tnx', metric: 'close.us10y', entity: 'US10Y', label: '미 10년물 금리 종가', unit: 'percent', digits: 3, change: 'bp', symbols: ['^TNX', 'US10Y'] },
  { field: 'dxy', metric: 'close.dxy', entity: 'DXY', label: '달러 지수 종가', unit: 'index', digits: 2, change: null, chg20: 'pct', symbols: ['DX-Y.NYB', 'DXY'] },
  { field: 'wti', metric: 'close.wti', entity: 'WTI', label: 'WTI 종가', unit: 'usd_per_barrel', digits: 2, change: null, chg20: 'pct', symbols: ['CL=F', 'WTI'] },
  { field: 'gold', metric: 'close.gold', entity: 'GOLD', label: '금 종가', unit: 'usd_per_ounce', digits: 1, change: null, chg20: 'pct', symbols: ['GC=F'] },
  { field: 'kospi', metric: 'close.kospi', entity: 'KOSPI', label: '코스피 종가', unit: 'index', digits: 2, change: 'pct', symbols: ['^KS11', 'KOSPI'] },
  // KOSDAQ fell 7.65% on 10/15 and the AI had no typed row for it. It is read from its
  // own KRX close series on the same rule as the KOSPI (completed KRX session, at most two sessions behind).
  { field: 'kosdaq', metric: 'close.kosdaq', entity: 'KOSDAQ', label: '코스닥 종가', unit: 'index', digits: 2, change: 'pct', symbols: ['^KQ11', 'KOSDAQ'], kr: true },
  { field: 'usdkrw', metric: 'close.usdkrw', entity: 'USDKRW', label: '원/달러 종가', unit: 'krw_per_usd', digits: 2, change: null, chg20: 'pct', symbols: ['KRW=X', 'USDKRW'] }
]);

const round = (value, digits) => Number(Number(value).toFixed(digits));

function row({ metric, entity, label, value, unit, date, observedAt, basis, alignment, market }) {
  return Object.freeze({
    evidenceId: `ev-close-${metric.replace(/^close\./, '').replace(/[^a-z0-9]+/gi, '-')}-${date}`,
    metric, entity, label, value, unit, scale: 'raw',
    asOf: date, observedAt: observedAt || date, basisDate: basis || null, alignment: alignment || null, market: market || 'US',
    source: CLOSE_BASIS_SOURCE, sourceKind: 'SNAPSHOT', status: 'reference', allowedUse: 'reference', currentSensitive: true,
    version: CLOSE_BASIS_VERSION
  });
}

// A Korean index outside the shared alignment set: its last completed KRX close (at most two KRX sessions behind the
// latest completed one, the KOSPI rule in alignMarketInputs) and the close one KRX session before it.
function krSessionStat(history, field, nowMs) {
  const through = krSessionThrough(Number.isFinite(nowMs) ? nowMs : Date.now());
  if (!through) return null;
  const series = buildCloseSeries(history, field, { through });
  const last = series.at(-1);
  if (!last) return null;
  const lag = countOpenSessionsBetween(last.date, through, 'KR');
  if (lag > 2) return null;
  return { stat: { date: last.date, value: last.value, d1: sessionPointBack(series, 1, 'KR')?.value ?? null }, alignment: lag === 0 ? 'aligned' : 'lagged' };
}

/** Typed reference rows for the completed closes the screen reads (same alignment rules as the regime board). */
export function buildCloseBasisEvidence(input = {}) {
  let aligned;
  try { aligned = alignMarketInputs(input); } catch (_) { return []; }
  const { basis, s, c, alignments } = aligned;
  if (!basis || !s?.spx) return [];
  // M05 parity: the regime board holds its verdict when the basis is more than two sessions behind the
  // latest completed US session; the AI must not publish that same old close as confirmed evidence.
  const nowMs = Number(input.now);
  const latest = Number.isFinite(nowMs) ? latestCompletedUsSession(nowMs, { requirePrevious: false })?.date || null : null;
  if (latest && latest > basis && countOpenSessionsBetween(basis, latest, 'US') > 2) return [];
  const out = [];
  for (const def of METRICS) {
    const krStat = def.kr ? krSessionStat(input.history, def.field, nowMs) : null;
    const stat = def.kr ? krStat?.stat : s[def.field];
    if (!stat || !finite(stat.value)) continue;
    const provenance = buildCloseSeries(input.history, def.field, { through: stat.date, includeProvenance: true }).at(-1);
    const shared = { entity: def.entity, date: stat.date, observedAt: provenance?.date === stat.date ? provenance.observedAt : stat.date, basis, alignment: def.kr ? krStat.alignment : alignments?.[def.field]?.status || null, market: def.kr || def.field === 'kospi' ? 'KR' : 'US' };
    out.push(row({ ...shared, metric: def.metric, label: def.label, value: round(stat.value, def.digits), unit: def.unit }));
    // The moves are the screens' own: a % change is the n-session close change (closeChange, the session-calendar point
    // the regime board and the 매크로 chapters read), a rate move is the domain's bp difference (rounded to 0.01bp first).
    const name = def.label.replace(/ 종가$/, '');
    const since = (date) => (date ? `(${date} 종가 대비)` : '');
    const move = (sessions) => closeChange(input.history, def.field, sessions, { through: stat.date });
    const day = def.change === 'pct' ? move(1) : null;
    if (day) {
      out.push(row({ ...shared, metric: `${def.metric}.chg1d`, label: `${name} 1거래일 변화`, value: round(day.pct, 2), unit: 'percent' }));
    } else if (def.change === 'bp' && finite(stat.d1)) {
      out.push(row({ ...shared, metric: `${def.metric}.chg1d`, label: `${name} 1거래일 변화`, value: round(bp(stat.value, stat.d1), 1), unit: 'bp' }));
    }
    // Review (6b): rate questions were answered with "최신 수치 확인 안 됨" although the screen shows the 20-session
    // move ("20거래일 +22bp"). The same value is published as typed evidence so the answer can cite it.
    // the 매크로 dollar/oil/gold chapters judge on the 20-session % move, and the chat was told to
    // judge the dollar "on the 20-session change" without being given one. The same move is published as evidence.
    const month = def.chg20 === 'pct' ? move(20) : null;
    if (month) {
      out.push(row({ ...shared, metric: `${def.metric}.chg20d`, label: `${name} 20거래일 변화${since(month.from.date)}`, value: round(month.pct, 2), unit: 'percent' }));
    }
    if (def.change === 'bp' && finite(stat.d20)) {
      out.push(row({ ...shared, metric: `${def.metric}.chg20d`, label: `${name} 20거래일 변화${since(stat.d20Date)}`, value: round(bp(stat.value, stat.d20), 1), unit: 'bp' }));
    }
  }
  if (finite(c?.hyBp) && alignments?.hy?.date) {
    out.push(row({ metric: 'close.hy_oas', entity: 'HY_OAS', label: '하이일드 스프레드', value: round(c.hyBp, 0), unit: 'bp', date: alignments.hy.date, observedAt: c.hyObservation?.asOf || alignments.hy.date, basis, alignment: alignments.hy.status, market: 'US' }));
  }
  return Object.freeze(out);
}

/** The close-basis row that stands in for a live symbol (used when the live row is stale). */
export function closeBasisSubstituteFor(symbol, rows = []) {
  const key = String(symbol || '').toUpperCase();
  const def = METRICS.find((item) => item.symbols.some((candidate) => candidate.toUpperCase() === key));
  return def ? (rows || []).find((item) => item.metric === def.metric) || null : null;
}

const UNIT_TEXT = Object.freeze({ index: '', usd: '달러', percent: '%', bp: 'bp', usd_per_barrel: '달러', usd_per_ounce: '달러', krw_per_usd: '원' });

/** One prompt block that names each close value with its date and evidence id. */
export function renderCloseBasisEvidenceContext(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return '';
  return ['Close-basis evidence (completed closes; cite these with their evidenceId, value, unit, asOf and source="close-basis"):',
    ...list.map((item) => `- ${item.label} ${item.value}${UNIT_TEXT[item.unit] ?? ''} · ${item.asOf} 종가 · evidenceId=${item.evidenceId}`)].join('\n');
}

/** A cached reader so streaming partial renders do not rebuild the close series on every chunk. */
export function createCloseBasisEvidenceReader(readInput, { ttlMs = 60000, now = () => Date.now() } = {}) {
  let cache = null;
  return () => {
    let input;
    try { input = readInput(); } catch (_) { return []; }
    const history = input?.history;
    const key = [Array.isArray(history) ? history.length : 0, input?.credit?.hyBp ?? '', input?.credit?.hyAsOf ?? ''].join('|');
    const at = now();
    if (cache && cache.history === history && cache.key === key && at - cache.at < ttlMs) return cache.rows;
    const rows = buildCloseBasisEvidence(input);
    cache = { history, key, at, rows };
    return rows;
  };
}

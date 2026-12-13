// The four cells of a report (consensus, reported, next, reaction) and the ladder of why the price took it the way it did,
// for 브리핑's report cards, 종목 and the chat (ui/components/event-briefs.js, ai/tools/stock-tools.js). Split from
// reaction-read.js: 오늘 and 시장 상태 print only the result and guidance words, which stay there.
import { readNumber, signedText, directionOf, usdScaleWords, usdPerShareText, thresholdText, pctChange } from '../shared/number.js';
import { closeMoveBetween } from '../market/session/close-series.js';
import { shortDate } from '../content/date-labels.js';
import { kstMinute } from '../content/kst-stamp.js';
import { figureSurprise, koreanReleaseText, latestTradeWord, reportReaction } from './brief-read.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { resultVerdict, resultSaid, guidanceTone, guidanceLabel, nextQuarterGuide, expectationSaid, SIDE_WORD, surpriseSide, printsPct } from './reaction-read.js';

const MOVE_MIN = 3; // % — a smaller one-day reaction is not read as a verdict on the quarter
const RUN_UP_MIN = 25; // % over the three months into the report — expectations already in the price
const WITH_MARKET = 2; // %p — a move within this of its benchmark, and mostly matched by it, is the market's or the group's
const REASON_CLASSES = Object.freeze([
  { id: 'spend', label: '투자·비용 부담', re: /(?:설비투자|투자 확대|대규모 투자|지출|비용|현금흐름|마진|총마진|이익률)[^.]{0,30}(?:부담|압박|우려|악화|줄|낮|적자|하락|회수)/ },
  { id: 'execution', label: '실행·공급 차질', re: /(?:생산|공급|정비|가동|출하|지연|차질|중단|제약)[^.]{0,30}(?:차질|지연|중단|줄|감소|제약|우려|부진)|(?:차질|지연|중단)/ },
  { id: 'management', label: '경영진 신뢰', re: /(?:경영진|\bCEO\b|최고경영자|최고재무|\bCFO\b)[^.]{0,40}(?:의문|회의|신뢰|불확실|사임|교체|해명|잠재우지 못|설득)/ },
  { id: 'priced', label: '기대 선반영', re: /(?:높은 기대|기대가 컸|눈높이|선반영|이미 반영|기대치가 높|밸류에이션 부담)/ }
]);

/**
 * 종목 "발표 전 → 발표 → 반응": the four cells of a report — the consensus it was measured
 * against, what was reported (with the same comparison the briefing line prints), what it said about next, and how
 * the price took it. Each cell is null when the brief has nothing for it; the whole read is null without a comparison
 * or a reaction (an FOMC brief, a filing not yet summarised).
 */
export function earningsCells(brief, { afterHours = null, calendar = null } = {}) {
  if (brief?.kind !== 'earnings') return null;
  const figures = brief.figures || [];
  const provisional = brief.status === 'provisional';
  const pick = (metric) => {
    for (const figure of figures) {
      if (figure?.metric !== metric) continue;
      const read = figureSurprise(figure, figures, { provisional });
      if (read) return { figure, read };
    }
    return null;
  };
  const revenue = pick('revenue');
  const eps = pick('eps_diluted');
  const compared = [revenue && { metric: 'revenue', estimate: Number(revenue.figure.estimate.value), value: revenue.figure.value, pct: revenue.read.pct, note: revenue.read.note },
    eps && { metric: 'eps', estimate: Number(eps.figure.estimate.value), value: eps.figure.value, pct: eps.read.pct, note: eps.read.note }].filter(Boolean);
  // before the first regular session after the report closes, the brief's reaction is
  // the latest trade against the last close (earningsReaction basis 'latest-trade'); the cell carries it with its session
  // word instead of reading '없음' beside the line that printed the same move.
  // The one reaction (event-briefs.js reportReaction): the later print of the brief and the after-hours artifact.
  const r = reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: String(brief.eventDate || '').slice(0, 10) || null });
  const market = /\.K[SQ]$/i.test(String(brief.symbol || '')) ? 'KR' : 'US';
  const reaction = r && Number.isFinite(readNumber(r.firstPct))
    ? { basis: 'close', firstPct: readNumber(r.firstPct), firstDate: r.firstDate || null, sessions: r.sessions || 1, latestPct: readNumber(r.latestPct) }
    : r?.firstMissing && Number.isFinite(readNumber(r.latestPct)) ? { basis: 'close', firstPct: null, firstMissing: r.firstMissing, latestDate: r.latestDate || null, sessions: r.sessions || 1, latestPct: readNumber(r.latestPct) }
    : r?.basis === 'latest-trade' && Number.isFinite(readNumber(r.extendedPct))
      ? { basis: 'latest-trade', extendedPct: readNumber(r.extendedPct), extendedAt: r.extendedAt || null, word: latestTradeWord(r, { market }) }
      : null;
  if (!compared.length && !reaction) return null;
  const outlook = guidanceLabel(brief) || ((brief.guidance || []).length ? '전망 제시' : null);
  // The outlook word is the company's own; what the market expected of the next quarter is a second line when there is
  // an estimate to hold the guide against.
  const expectation = expectationSaid(nextQuarterGuide(brief, calendar), `stock:${String(brief.symbol || '').toUpperCase()}`, String(brief.eventDate || '').slice(0, 10) || null).text || null;
  // with no estimate to compare, the reported cell carries the release's own headline
  // figure (the structured figure the headline names, else the first one) rather than '없음'.
  const headline = String(brief.headline || '');
  const listed = figures.filter((figure) => figure?.label && figure.value && !ZERO_AMOUNT.test(String(figure.value).trim()));
  const lead = compared.length ? null : listed.find((figure) => headline.includes(String(figure.value))) || listed[0] || null;
  return { compared, reported: lead ? { label: lead.label, value: lead.value } : null, outlook, expectation, reaction };
}

// A stored "$0.00 billion" is a rounding of a sub-billion amount, not a zero (OKLO 11/6 read "매출 0만 달러").
export const ZERO_AMOUNT = /^-?\$\s*0(?:\.0+)?\s*(?:(?<![A-Za-z])(?:billion|million|bn|mn)\b)?$/i;

/**
 * the text of the four cells — 예상 | 발표 | 다음 전망 | 주가 반응 — decided here so a screen only
 * draws them. An empty cell says what is missing: no estimate is '비교 자료 없음', not a bare '없음' that reads as nothing
 * announced. Per-share amounts use one sign style ("-$0.07").
 */
export function earningsCellLines(cells) {
  if (!cells) return null;
  const signedOne = (value) => signedText(value, 1, '%');
  const estimate = cells.compared.map((row) => (row.metric === 'revenue' ? `매출 ${koreanReleaseText(usdScaleWords(row.estimate, 1))}` : `EPS ${usdPerShareText(row.estimate)}`));
  // The EPS basis travels with the number: after the provider's adjusted actual is stamped, "$2.10 (+1.1%)" alone misreads.
  const reported = cells.compared.length
    ? cells.compared.map((row) => `${row.metric === 'revenue' ? '매출' : 'EPS'}${ZERO_AMOUNT.test(String(row.value || '').trim()) ? '' : ` ${koreanReleaseText(row.value)}`} (${printsPct(row.pct) ? signedOne(row.pct) : `예상 ${SIDE_WORD[surpriseSide(row.pct)]}`}${row.note ? `, ${row.note.replace(/[()]/g, '')}` : ''})`)
    : cells.reported ? [koreanReleaseText(`${cells.reported.label} ${cells.reported.value}`)] : [];
  const r = cells.reaction;
  const moved = r?.basis === 'latest-trade' ? r.extendedPct : r && (r.sessions > 1 || r.firstPct == null) && Number.isFinite(r.latestPct) ? r.latestPct : r?.firstPct;
  // A latest trade names its moment (reactionText does the same): 브리핑's after-hours last print off the same close is another moment.
  const reaction = !r ? [] : r.basis === 'latest-trade' ? [`${r.word} ${signedOne(r.extendedPct)}`, ...(kstMinute(r.extendedAt) ? [`${kstMinute(r.extendedAt)} 체결`] : [])]
    : r.firstPct == null ? ['첫 거래일 종가 없음',`${shortDate(r.latestDate)}까지 ${signedOne(r.latestPct)}`]
    : [`첫 거래일 ${signedOne(r.firstPct)}`, ...(r.sessions > 1 && Number.isFinite(r.latestPct) ? [`${r.sessions}거래일 ${signedOne(r.latestPct)}`] : [])];
  const cell = (term, lines, empty, extra = {}) => ({ term, lines: lines.length ? lines : [empty], empty: !lines.length, ...extra });
  return [
    cell('예상', estimate, '비교 자료 없음'),
    cell('발표', reported, '수치 정리 전'),
    cell('다음 전망', cells.outlook ? [cells.outlook, ...(cells.expectation ? [cells.expectation] : [])] : [], '없음'),
    cell('주가 반응', reaction, '없음', r ? { direction: directionOf(moved, 1) || 'flat', title: r.basis === 'latest-trade' ? '발표 직전 정규장 종가 대비 가장 최근 체결가' : '' } : {})
  ];
}

// The group benchmark is the semiconductor ETF only for the chip layers; power, software, real estate and the rest read
// against the S&P 500, since SOXX holds none of them.
const SEMI_LAYERS = Object.freeze(['chips-compute', 'semicap-foundry', 'memory']);

/**
 * Close-to-close move of an index field from the report's base close to the first reaction session's own close. Both ends
 * are that very session: an index bar missing on the base date would measure a different window than the stock's.
 */
function benchMove(history, field, from, to) {
  const move = closeMoveBetween(history, field, from, to, { exactTo: true });
  return move && move.fromDate === String(from).slice(0, 10) ? move.pct : null;
}

/**
 * The reading for one earnings brief. `row` is the stock's screener row (ret3m at its factor session) and `history` the
 * shared close history (spx, soxx). Returns null for a move too small to read.
 */
export function reactionRead(brief, { row = null, history = [] } = {}) {
  const reaction = brief?.reaction;
  const move = readNumber(reaction?.firstPct);
  if (!reaction || move == null || Math.abs(move) < MOVE_MIN) return null;
  const down = move < 0;
  const result = resultVerdict(brief.figures, { provisional: brief.status === 'provisional' });
  const guide = guidanceTone(brief);
  const reasons = (brief.reasons?.points || []).map((point) => point.text).join(' ');
  // The run-up into the report: the 3-month return at the factor session with the reaction since the report taken out.
  const ret3m = row ? readRowNumber(row, 'ret3m') : null, since = readNumber(reaction.latestPct);
  const sameSession = row?.factorSessionDate === reaction.latestDate && reaction.latestDate && ret3m != null && since != null;
  const runUp = sameSession ? pctChange(100 + ret3m, 100 + since) : null; // exact at RUN_UP_MIN
  // The semiconductor proxy is SOXX; only the three chip layers are read against it (oil, power and
  // software in the AI chain are not semiconductors and read against the S&P 500).
  const semi = SEMI_LAYERS.includes(brief.layer);
  const benchField = semi ? 'soxx' : 'spx';
  const bench = benchMove(history, benchField, reaction.baseDate, reaction.firstDate);
  const benchName = semi ? 'SOXX' : 'S&P 500';

  // Mixed (one beat, one miss) is neither: the conclusion then comes from guidance or the reports, as INTC's +30% EPS
  // beat against a 1.7% revenue miss did (the outlook was what fell short).
  const sides = [result.revenue, result.eps];
  const goodNumbers = sides.includes('beat') && !sides.includes('miss');
  const badNumbers = sides.includes('miss') && !sides.includes('beat');
  const tags = REASON_CLASSES.filter((cls) => cls.re.test(reasons)).map((cls) => cls.id);
  const pctText = (value, digits = 1) => signedText(value, digits, '%');
  // The evidence strip: short facts in the order a reader weighs them; a fact with no data is left out.
  const steps = [
    // The result in the one wording (resultSaid), the same clause 종목 머리 and 브리핑's after-hours line print.
    result.revenue || result.eps ? { id: 'numbers', value: resultSaid(brief).text, hit: down ? badNumbers : goodNumbers } : null,
    guide && guide !== 'given' ? { id: 'guidance', value: guidanceLabel(brief), hit: down ? guide === 'weak' : guide === 'raised' } : null,
    runUp == null ? null : { id: 'run-up', value: `발표 전 3개월 ${pctText(runUp, 0)}`, hit: down && runUp >= RUN_UP_MIN },
    // The index's day on the one sign rule: a move under 0.05% keeps the decimals that show its side (-0.04%, never 0.0%).
    bench == null ? null : { id: 'market', value: `${benchName} ${thresholdText(bench, [0], { sign: true, unit: '%' })}`,
      hit: Math.sign(bench) === Math.sign(move) && Math.abs(move - bench) <= WITH_MARKET && Math.abs(bench) >= 0.6 * Math.abs(move) },
    // The reaction day's turnover against the 20 sessions before the report — weight, not a cause, so it never picks the kind.
    readNumber(reaction.firstVolumeRatio) == null ? null : { id: 'volume', value: `거래량 평소의 ${readNumber(reaction.firstVolumeRatio).toFixed(1)}배`, hit: false }
  ].filter(Boolean);

  const pick = (id) => steps.find((step) => step.id === id && step.hit) || (down && tags.includes(id) ? { id } : null);
  // The report's own cause comes first; a market or group move the same size is the reading only when the report
  // explains nothing (and stays in the strip either way).
  let kind;
  if (down) {
    kind = pick('numbers') ? 'missed' : pick('guidance') ? 'guidance'
      : pick('spend') ? 'spend' : pick('execution') ? 'execution' : pick('management') ? 'management'
        : pick('market') ? 'with-market'
          : (pick('run-up') || (goodNumbers && tags.includes('priced'))) ? 'priced-in'
            : goodNumbers ? 'beat-fell' : 'unexplained';
  } else kind = pick('numbers') ? 'as-reported' : pick('guidance') ? 'guidance-up' : pick('market') ? 'with-market' : badNumbers ? 'relief' : 'unexplained';
  // The line is the report's own words when one names the cause, never a sentence written to explain it.
  const said = (brief.reasons?.points || [])[0]?.text || '';
  // A move the reports explain is not "이유 불명확" just because the numbers were mixed; the chip
  // says the cause is the reports' and the line quotes them.
  if (kind === 'unexplained' && said) kind = 'reported';
  const line = ['missed', 'guidance', 'spend', 'execution', 'management', 'priced-in', 'as-reported', 'guidance-up', 'relief', 'reported'].includes(kind) ? said : '';
  return { move, down, kind, title: KIND_TITLE[kind], line, steps, runUp, bench };
}

const KIND_TITLE = Object.freeze({
  missed: '예상 하회', guidance: '회사 전망 실망', spend: '비용·투자 부담', execution: '실행 차질', management: '경영진 신뢰 약화',
  'with-market': '시장 동반', 'priced-in': '선반영', 'beat-fell': '호실적에도 하락', unexplained: '이유 불명확', reported: '보도된 이유',
  'as-reported': '호실적 반영', 'guidance-up': '회사 전망 상향 반영', relief: '우려 대비 선방'
});

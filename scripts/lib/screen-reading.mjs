// The per-screen AI reading (owner 2026-11-18, text architecture). Facts — figures, state labels, the close date —
// are the code's, in its fixed vocabulary; the reading that connects them is written by the shared model once per change
// of a screen's facts, checked here, and published only when it passes. Pure functions: the producer
// (scripts/producer/screen-readings.mjs) brings the interpretation, the published artifacts and the requester.
//
// The fact packet is built from the same domain functions the screens draw (the shared interpretation of
// scripts/lib/market-interpretation-inputs.mjs interpretationFromArtifacts — the browser builds the same object through
// src/data/selectors/interpretation.js — and, per screen, the model its board renders). A packet carries titles, state
// labels, evidence rows, flip conditions and bases; a sentence the code assembled never enters it. A screen joins the
// readings by adding one builder to SCREEN_READING_SCREENS. The instruction, the prompt shape and the figure check are
// shared with the browser's per-subject readings (src/ai/reading/reading-core.js).
//
// Interpretation is never blocked. The validator blocks a figure or date the packet does not carry, a
// state label that contradicts the packet's, an order, an invented percentage probability, a leaked prompt label,
// non-Korean text and a reading longer than the face allows; thin grounds and possibility words are warnings only.
import { createHash } from 'node:crypto';
import { isIsoDay } from '../../src/domain/shared/session-date.js';
import { ARTIFACT_FRESHNESS, ledgerFileState, unchangedArtifactUsable } from '../../src/data/contracts/artifact-freshness.js';
import { readingLimitsOf } from '../../src/domain/ai/reading-limits.js';
import { BIGTECH_OWN_CLOCK_MAX_AGE_MS } from '../../src/data/bigtech-cashflow.js';
import { readNumber as finite, signedText } from '../../src/domain/shared/number.js';
import { analysisInterpretationWarnings, axisStateClaimIssues, breadthClaimIssues, claimFigureWindows, periodMixIssues, placeholderLeakIssues, PROMPT_SECTION_LABEL, publishedTextIssues, sessionAdvancers, sessionMoveIssues, validateAnalysisAdmission } from './market-analysis-validate.mjs';
import { buildSentimentModel } from '../../src/domain/market/sentiment/sentiment-model.js';
import { buildMarketOpening, openingFactLines, DIAGNOSIS_WORDS } from '../../src/domain/market/story/market-story.js';
import { REBOUND_WORDS } from '../../src/domain/market/story/rebound.js';
import { SCREEN_STORY } from '../../src/domain/market/story/screen-story.js';
import { leaderEarningsFactLines } from '../../src/domain/briefing/leader-earnings.js';
import { indexChartReadings, chartsConclusion, cardHeadCounts, CARD_HEAD_WORDS, indexVolumeRead, confirmationLine } from '../../src/domain/technical/market-charts.js';
import { crossConfirmation } from '../../src/domain/technical/index-read.js';
import { aiFundingChain } from '../../src/domain/themes/ai-funding-chain.js';
import { buildSectorEvidence, sectorEvidenceFactLine, buildThemeEvidence, themeEvidenceFactLine } from '../../src/domain/themes/sector-evidence.js';
import { rallyAttemptRead } from '../../src/domain/market/regime/rally-attempt.js';
import { rallyBaseRateFactLines } from '../../src/domain/market/regime/rally-base-rates.js';
import { breadthMarkers, breadthMarkerFactLines } from '../../src/domain/market/breadth/breadth-markers.js';
import { rallyStages } from '../../src/domain/market/regime/rally-stages.js';
import { rallyStageFactLines } from '../../src/ai/context/record-fact-lines.js';
import { causeBoard, causeBoardFactLines, CAUSE_EVENT_KINDS } from '../../src/domain/market/day/day-cause.js';
import { buildRatesFx } from '../../src/domain/macro/rates-fx.js';
import { buildMacroChapters, macroVerdictLines } from '../../src/domain/macro/macro-chapters.js';
import { buildCrossAssetRelations, relationContextLines, earningsTiltOf } from '../../src/domain/macro/cross-asset-breaks.js';
import { channelClaimLines } from '../../src/domain/news/channel-claims.js';
import { FEED_TOPICS } from '../../src/domain/news/feed-filter.js';
import { say } from '../../src/domain/shared/claim.js';
import { changeClaim } from '../../src/domain/briefing/day-account.js';
import { koreaSessionLink } from '../../src/domain/market/korea/korea-session-link.js';
import { aiChainFlow } from '../../src/domain/briefing/ai-chain-flow.js';
import { aiProfitShareFactLine } from '../../src/domain/themes/ai-profit-share.js';
import { aiDemandRead, aiDemandFactLine, drawdownKind } from '../../src/domain/briefing/ai-demand-read.js';
import { buildTwRevenueView } from '../../src/domain/briefing/tw-monthly-revenue.js';
import { buildKrInvestorFlowView } from '../../src/domain/market/korea/kr-investor-flows.js';
import { investigationCauseIssues, investigationFactLines } from './investigation-conclusion.mjs';
import { countNumbers, LIMITS } from './screen-structure.mjs';
import {
  READING_CONDITIONAL, READING_MAX_CHARS, READING_MIN_CHARS, READING_RULES, READING_SECTIONS, buildReadingPrompt, buildReadingRetryPrompt,
  coreReadingIssues, coreReadingWarnings, normalizeReading, packetFigures, stripReadingPublishers, unsupportedFigures
} from '../../src/ai/reading/reading-core.js';

export { packetFigures, unsupportedFigures };
export const SCREEN_READING_SCHEMA = 'screen-readings.v1';
export const SCREEN_READING_MAX_CHARS = READING_MAX_CHARS; // at most two blocks of 130–230 characters (시장 상태: three, reading-limits.js)
export const SCREEN_READING_MIN_CHARS = READING_MIN_CHARS;

const md = (iso) => { const [, m, d] = String(iso || '').split('-').map(Number); return m && d ? `${m}/${d}` : ''; };
const pct = (value, digits = 1) => `${signedText(value, digits)}%`;
// A row marked (참고) is shown beside an axis but does not judge it (공포·탐욕 on the credit axis). It is left out: it is not
// what the verdict rests on, and the history revises it within the day (F&G 25 → 26 → 27 for the 11/17 close across the
// 11/18 refreshes), which would re-key the packet and call the model again for a figure the verdict ignores.
const evidenceText = (evidence) => (Array.isArray(evidence) ? evidence : []).filter((row) => Array.isArray(row) && row[1] != null && row[1] !== '' && !/\(참고\)/.test(String(row[0])))
  .map(([label, value]) => `${label} ${value}`).join('; ');
const LEADERSHIP_STATE = Object.freeze({ break: '주도 영역(반도체·AI) 이탈 확인', weak: '주도 영역(반도체·AI) 약세, 시장 전체 확산은 미확인', holding: '주도 영역(반도체·AI) 유지' });

/** One axis as a fact line: title, state label, evidence rows, the flip condition and its basis when it is not the screen's. */
function axisLine(axis, asOf) {
  if (!axis?.title || !axis.stateLabel) return null;
  const basis = axis.basis && axis.basis !== md(asOf) ? ` (기준 ${axis.basis})` : axis.asOf && /^\d{4}-\d{2}/.test(axis.asOf) && axis.asOf.slice(0, 10) !== asOf ? ` (기준 ${axis.asOf.slice(0, 7)})` : '';
  const evidence = evidenceText(axis.evidence);
  return `${axis.title}: ${axis.verdictLabel || axis.stateLabel}${basis}${evidence ? ` · 근거: ${evidence}` : ''}${axis.flip ? ` · 판정이 바뀌는 조건: ${axis.flip}` : ''}`;
}
// An axis line that always names its observation day (the junk-bond spread is a FRED series that can lag the close).
function datedAxisLine(axis, asOf) {
  const line = axisLine(axis, asOf);
  const day = String(axis?.asOf || axis?.observedAt || '').slice(0, 10);
  return line && isIsoDay(day) && !line.includes('(기준 ') ? line.replace(/^([^:]+): /, `$1(관측 ${md(day)}): `) : line;
}
const countsLine = (counts, total) => {
  if (!counts) return '';
  const parts = [['양호', counts.favorable], ['중립', counts.neutral], ['부담', counts.burden], ['확인 불가', counts.unknown]].filter(([, n]) => Number(n) > 0 || n === 0).filter(([label, n]) => label !== '확인 불가' || n > 0);
  return `${total}개 지표 중 ${parts.map(([label, n]) => `${label} ${n}`).join(' · ')}`;
};
// A count the face shows (n of total in each state word) as a typed group the validator checks a count sentence against:
// { nouns, total, counts: [[word, n]], words } — `words` is every word the group can use, so a word it does not hold counts 0.
const VERDICT_WORDS = Object.freeze([['양호', 'favorable'], ['중립', 'neutral'], ['부담', 'burden'], ['확인 불가', 'unknown']]);
const verdictCounts = (counts, total) => (counts ? { nouns: ['지표', '축', '요인'], total, counts: VERDICT_WORDS.map(([word, key]) => [word, Number(counts[key]) || 0]), words: VERDICT_WORDS.map(([word]) => word) } : null);
const usAxes = (regime) => (regime?.axes || []).filter((axis) => axis && axis.id !== 'korea'); // the counted six (market-read.js)
const statesOf = (axes) => Object.fromEntries(axes.filter((axis) => axis?.id && axis.state).map((axis) => [axis.id, axis.state]));
const titledStates = (axes) => axes.filter((axis) => axis?.title && axis.stateLabel).map((axis) => ({ id: axis.id, title: axis.title, stateLabel: axis.stateLabel }));
const historyOf = (interpretation) => (Array.isArray(interpretation?.inputs?.history) ? interpretation.inputs.history : []);
// `session`: the latest session's ledger, after-close prints and filing summaries ({ day, afterHours, briefs }), when the producer read them.
// The regime and the release calendar give the cross-market rows their axis states and the next inflation release.
const openingOf = (interpretation, longrun, through, session = {}) => buildMarketOpening({ history: historyOf(interpretation), macroHistory: interpretation?.inputs?.macroHistory || null, longrun, through,
  day: session.day || null, afterHours: session.afterHours || null, briefs: session.briefs || null, regime: interpretation?.regime || null, events: interpretation?.events || [], earnings: interpretation?.indexEarnings || null,
  themes: interpretation?.artifacts?.usThemes || [] });
const leadershipLine = (regime) => (LEADERSHIP_STATE[regime?.leadership?.state] ? `주도주 흐름: ${LEADERSHIP_STATE[regime.leadership.state]}` : '');
// A theme's state label carries its window in parentheses; the head is the state word, the rest the basis.
const stateHead = (theme) => String(theme.stateLabel || theme.state || '').split(/[,(]/)[0].trim();
const themeLine = (theme) => [`${theme.label}: ${theme.stateLabel || theme.state}`,
  finite(theme.ret1m) != null ? `1개월 ${pct(theme.ret1m)}` : '', finite(theme.ret5d) != null ? `5일 ${pct(theme.ret5d)}` : '',
  finite(theme.above50) != null ? `50일선 위 종목 ${Math.round(theme.above50)}%` : '', theme.windText ? `시나리오 바람: ${theme.windText}` : ''].filter(Boolean).join(' · ');
const byRet1m = (list) => [...list].filter((theme) => finite(theme.ret1m) != null).sort((a, b) => b.ret1m - a.ret1m);

// The channels' economic releases against forecast (telegram-digest.json signals) the 매크로 packet carries: the last week's,
// each behind the channel-claim tag (src/domain/news/channel-claims.js), never post text.
const CHANNEL_RELEASE_DAYS = 7;
// 뉴스: the four busiest topic groups, their three highest-scored headlines each, and the eight most material priced moves.
const NEWS_READING = Object.freeze({ minRows: 20, groups: 4, perGroup: 3, moves: 8, moveWindowMs: 30 * 3600000, moveKinds: Object.freeze(['price', 'stock-move', 'group-move']) });
const daysBefore = (isoDay, days) => new Date(Date.parse(`${isoDay}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);

// ---- the market story every screen reads beside its own facts ------------------------------------------------------------
// A screen's own indicators say little alone: the breadth figures need the session they belong to, the policy axis needs
// where the 2-year prices the path, a theme ranking needs where the latest move gathered. Each screen declares which
// lines of the opening (market-story.js openingFactLines) it reads (`story`, screen-story.js — the screen's fixed tie shows the same ones), and one sentence on how to tie them to its
// own question (`storyGuide`). The lines are the same ones 시장 상태 reads, so two screens cannot tell different days.
const STORY_LINE = Object.freeze({
  session: /^최근 세션: /, gathered: /^최근 세션에 /, rotation: /^강약 순위 (?:하루|\d+거래일|저점 뒤)\(/, spread: /^반등 저점 뒤 갈린 곳: /, split: /^최근 세션 S&P 500 업종별 기여: /,
  credit: /^다른 시장 신용/, dollar: /^다른 시장 달러/, volatility: /^다른 시장 변동성/, rates: /^다른 시장 금리/
});
// { lines, opening }: the opening rides along so its typed claims give the packet's figures their windows.
function storyLinesOf(spec, interpretation, context = {}) {
  const asOf = interpretation?.regime?.asOf;
  if (!spec?.story?.length || !isIsoDay(asOf)) return { lines: [], opening: null };
  const opening = openingOf(interpretation, context.longrun || null, asOf, { day: context.day || null, afterHours: context.data?.afterHours || null, briefs: context.briefs || null });
  if (!opening.available) return { lines: [], opening: null };
  return { lines: openingFactLines(opening).filter((line) => spec.story.some((id) => STORY_LINE[id].test(line))).map((line) => `시장 이야기 ${line}`), opening };
}

// ---- the registry: screen id → { name (as the screen is called), guide, facts(interpretation, context) } -----------------
// facts() returns { basis, lines, axes } or null when the screen has nothing to read today. `axes` (id, state, title,
// stateLabel) feed the state-word check; they are not part of the key. `context` carries what the producer reads beside
// the interpretation: { longrun (index-longrun.json), data (data.json), telegram (telegram-digest.json), day (market-day.json), briefs (event-briefs.json) }.
export const SCREEN_READING_SCREENS = Object.freeze({
  signal: Object.freeze({
    name: '시장 상태',
    // The screen opens with the story (주도주 · 시장 전체 · 진단, market-story.js); the reading
    // continues it and says what the price reflects. `guide` is this screen's own instruction, after the shared rules.
    // The chain the owner asked for: the session, where it gathered, whether it spread, whether the other
    // markets confirm it (each with what it means here), what would keep a rebound going. It needs a third block.
    guide: [
      '- 이 화면은 블록을 3개까지 씁니다(블록마다 3~5문장 130~230자). 한 줄기로 잇습니다: 무슨 일이 있었나(최근 세션) → 어디에 몰렸나(테마·큰 종목) → 시장 전체로 번졌나(업종별 기여·시장 폭) → 다른 시장이 확인하나(신용·달러·변동성·금리를 하나씩, 각각 지금 이 움직임에서 무슨 뜻인지 한 마디로) → 무엇이 나와야 반등이 이어지나(금리 경로 가격, 다음 물가 발표, 실적).',
      '- 첫째 블록은 세션과 쏠림·확산, 둘째 블록은 다른 시장의 확인, 셋째 블록은 이어지려면 무엇이 나와야 하고 무엇이 나오면 바뀌는지를 맡습니다.',
      '- 첫 문장은 종합 판정 낱말("시장 상태는 … 부담 우세입니다")로 열지 말고 최근 세션 이야기로 엽니다: 주도주가 얼마나 움직였고, 시장 전체는 얼마나 덜 움직였고, 그 차이가 말하는 진단.',
      '- "다른 시장" 줄의 상태어(양호·중립·부담·확인 불가)와 금리 경로 낱말(인상 반영·동결 부근·인하 반영)은 묶음의 것만 씁니다. 금리 경로는 2년물로 어림한 값이라 인상·인하 횟수나 확률로 쓰지 않습니다. 줄의 "지금 뜻"은 그대로 옮기지 말고 앞뒤 사실과 이어 풀어 씁니다.',
      '- 진단 상태어(쏠림 되돌림·침체형·금융 불안형·판단 보류)는 묶음에 적힌 것만 쓰고, 바뀌는 조건도 묶음의 것을 씁니다.',
      '- 묶음에 반등 상태어(반등 시도·추세 회복·반등 실패)가 있으면 그것만 쓰고, 반등 폭과 남은 낙폭을 함께, 200일선 위치와 반등 실패 기준(저점)을 묶음의 수치로 씁니다. 하루 반등을 추세 전환으로 단정하지 않습니다.',
      '- "원인 판정" 줄이 있으면 귀속된 원인만 원인으로 쓰고, 보류·제외된 것은 원인으로 쓰지 않습니다.',
      '- 지금 가격이 무엇을 반영하는지 묶음의 수치로 한 문장 씁니다. "싸다·매력적"은 조건으로만 씁니다("이익 추정치가 유지되면 …", "꺾이면 …"). 단정하지 않습니다.'
    ].join('\n'),
    facts(interpretation, { longrun = null, day = null, data = null, briefs = null } = {}) {
      const regime = interpretation?.regime;
      if (!regime?.available || !regime.asOf) return null;
      const axes = usAxes(regime);
      const opening = openingOf(interpretation, longrun, regime.asOf, { day, afterHours: data?.afterHours || null, briefs });
      return {
        basis: regime.asOf, axes, claims: opening.available ? opening : null, diagnosis: opening.available && opening.diagnosis?.state !== 'none' ? opening.diagnosis?.word || null : null,
        rebound: opening.available ? opening.rebound?.word || null : null, stateCounts: [verdictCounts(regime.counts, axes.length)],
        lines: [`기준일: ${md(regime.asOf)} 미국 종가`, ...openingFactLines(opening).map((line) => `시장 이야기 ${line}`), `종합 판정: ${regime.overall} (${countsLine(regime.counts, axes.length)})`,
          leadershipLine(regime), ...axes.map((axis) => axisLine(axis, regime.asOf)),
          // The rebound tracker's stage ladder, from the function the face draws (rally-stages.js).
          ...rallyStageFactLines(rallyStages(historyOf(interpretation), { through: regime.asOf })),
          // The face's cause block (releases and headlines; the movers are the story lines above): attributed and set aside.
          ...(day ? causeBoardFactLines(causeBoard(day, regime.asOf, { kinds: CAUSE_EVENT_KINDS })) : []),
          // The investigation's conclusion on this close, so the reading names causes as the 오늘 screen's AI 조사 does.
          ...investigationFactLines(data?.marketInvestigation, { session: regime.asOf })].filter(Boolean)
      };
    }
  }),
  breadth: Object.freeze({
    name: '시장 폭',
    story: SCREEN_STORY.breadth,
    storyGuide: '- "시장 이야기" 줄이 있으면 최근 세션에서 지수와 종목이 왜 다르게 움직였는지를 업종별 기여로 설명합니다: 어느 업종이 지수를 끌었고 나머지는 어느 쪽이었는지.',
    guide: '- 지수와 종목 다수가 같은 방향인지가 이 화면의 질문입니다. 폭이 지수 움직임을 받치는지, 일부 대형주만 끌고 가는지로 판단을 엽니다.',
    facts(interpretation) {
      const regime = interpretation?.regime;
      const axis = (regime?.axes || []).find((row) => row.id === 'breadth');
      if (!regime?.available || !regime.asOf || !axis?.stateLabel) return null;
      return {
        basis: regime.asOf, axes: [axis], stateCounts: [verdictCounts(regime.counts, usAxes(regime).length)],
        lines: [`기준일: ${md(regime.asOf)} 미국 종가`, axisLine(axis, regime.asOf), ...breadthMarkerFactLines(breadthMarkers(historyOf(interpretation), { through: regime.asOf })),
          `시장 상태 종합 판정: ${regime.overall} (${countsLine(regime.counts, usAxes(regime).length)})`, leadershipLine(regime)].filter(Boolean)
      };
    }
  }),
  macro: Object.freeze({
    name: '매크로',
    story: SCREEN_STORY.macro,
    storyGuide: '- "시장 이야기" 줄이 있으면 시장이 금리 경로를 어디에 두고 있는지(인상 반영·동결 부근·인하 반영)와 다음 금리 결정·물가 발표가 그것을 어느 쪽으로 바꿀 수 있는지를 주식과 이어서 씁니다(묶음에 금리 결정이 물가 발표보다 먼저 있으면 그 순서대로).',
    guide: '- 성장·물가 국면이 증시에 어느 쪽으로 작용하는지로 엽니다. 발표 기준월이 종가보다 오래된 지표는 그 시차를 짧게 밝히고, 다음 발표가 무엇을 바꿀 수 있는지로 맺습니다. "주제 판정" 줄이 있으면 그 상태어(둔화 단계, 등급별 번짐, 자금 배관 상태)는 묶음의 것만 쓰고, 요인 판정과 같은 쪽인지 엇갈리는지를 한 문장으로 짚습니다.',
    facts(interpretation, { telegram = null } = {}) {
      const regime = interpretation?.regime;
      const read = interpretation?.macroRead;
      const axes = (read?.axes || []).filter((axis) => axis?.title && axis.stateLabel);
      if (!regime?.asOf || !read || !axes.length) return null;
      const quadrant = read.regime || {};
      const inputs = (Array.isArray(quadrant.inputs) ? quadrant.inputs : []).filter((row) => Array.isArray(row) && row[0])
        .map(([label, value, , verdict]) => `${label} ${value}${verdict ? ` (판정: ${verdict})` : ''}`);
      return {
        basis: regime.asOf, axes, stateCounts: [verdictCounts(read.counts, axes.length)],
        lines: [`기준일: ${md(regime.asOf)} 미국 종가와 그때까지의 공식 발표`, quadrant.label ? `성장 × 물가 국면: ${quadrant.available ? `${quadrant.label} — ` : ''}${quadrant.verdict || quadrant.label}` : '',
          inputs.length ? `국면 입력: ${inputs.join('; ')}` : '', read.counts ? `증시 영향 요인 판정: ${countsLine(read.counts, axes.length)}` : '',
          ...axes.map((axis) => axisLine(axis, regime.asOf)),
          // The chapters' rule judgements (the chips of 주제별로 보기), from the function the screen draws.
          ...macroVerdictLines(buildMacroChapters({ macroHistory: interpretation?.inputs?.macroHistory || null, history: historyOf(interpretation),
            axes: [...read.axes, ...(regime.axes || []).filter((axis) => axis.id === 'volatility')], earnings: earningsTiltOf(interpretation.indexEarnings) })),
          ...channelClaimLines(telegram?.signals, { catalog: telegram?.sourceCatalog, market: true, since: daysBefore(regime.asOf, CHANNEL_RELEASE_DAYS), max: 3 })].filter(Boolean)
      };
    }
  }),
  // 투자 심리: the shared 심리 verdict (a reference row outside the six), the screen's indicator cards as title, value, state
  // word, distance and change (src/domain/market/sentiment/sentiment-model.js, from the interpretation's own market input,
  // AAII included), and the two 시장 상태 axes the screen sets beside them (credit, volatility).
  sentiment: Object.freeze({
    name: '투자 심리',
    story: SCREEN_STORY.sentiment,
    storyGuide: '- "시장 이야기" 줄이 있으면 심리 지표가 최근 세션의 움직임과 같은 말을 하는지(공포가 그날 하락과 같은 곳을 가리키는지) 한 문장으로 잇습니다.',
    guide: '- 심리가 가격보다 앞서 있는지 뒤처져 있는지로 엽니다. 공포나 탐욕 쪽 쏠림은 그 자체로 방향이 아니라 이미 가격에 들어간 정도로 읽고, 신용·변동성이 그 읽기를 받치는지 짚습니다.',
    facts(interpretation) {
      const regime = interpretation?.regime;
      const sentiment = (regime?.watchAxes || []).find((row) => row.id === 'sentiment');
      if (!regime?.available || !regime.asOf || !interpretation?.inputs || !sentiment?.stateLabel) return null;
      const model = buildSentimentModel(interpretation.inputs);
      const context = usAxes(regime).filter((axis) => axis.id === 'credit' || axis.id === 'volatility');
      // AAII is a weekly survey: its line always carries the survey day, not only when it lags the close.
      const surveyed = (card) => (card.id === 'aaii' && isIsoDay(card.surveyDate) ? ` · 설문일 ${md(card.surveyDate)}` : '');
      const cards = model.cards.filter((card) => card.value !== '—').map((card) => `${card.title}: ${card.value}${card.state ? ` (${card.state.label})` : ''}${card.distance ? ` · ${card.distance}` : ''}${card.change ? ` · ${card.change}` : ''}${surveyed(card)}${card.basisStatus === 'aligned' ? '' : ` · 관측: ${card.basis}`}`);
      // The session-range state word rides on the term card's change above; the low retest is its own line.
      const retest = model.cards.find((card) => card.id === 'term')?.retest || null;
      const retestLine = retest ? `S&P 500 저점 재시험: ${retest.word} (${md(retest.date)} 종가가 ${md(retest.priorLow.date)} 저점 아래, VIX ${retest.vix.toFixed(2)} · ${md(retest.spikeHigh.date)} 고점 ${retest.spikeHigh.value.toFixed(2)})${retest.refuted ? ` · ${retest.refuted.word} ${md(retest.refuted.date)} VIX ${retest.refuted.value.toFixed(2)}` : ''}` : '';
      return {
        basis: regime.asOf, axes: [sentiment, ...context],
        lines: [`기준일: ${md(regime.asOf)} 미국 종가`, `${axisLine(sentiment, regime.asOf)} (시장 상태 6개 지표 합계 밖의 참고 지표)`, ...cards, retestLine, ...context.map((axis) => datedAxisLine(axis, regime.asOf))].filter(Boolean)
      };
    }
  }),
  // 금리와 환율: the board's own model (src/domain/macro/rates-fx.js buildRatesFx — the treasury curve and its move, the
  // 10-year close series the rates axis reads, TIPS and breakeven, the high-yield spread, the dollar, won and yen with the
  // carry rule) and the two 시장 상태 axes the tab sets beside them (rates, and the won/yen axis).
  fxbond: Object.freeze({
    name: '금리와 환율',
    story: SCREEN_STORY.fxbond,
    storyGuide: '- "시장 이야기" 줄이 있으면 금리 경로 줄의 뜻(인상 반영·동결 부근·인하 반영)을 밸류에이션 판단에 이어 씁니다.',
    guide: '- 금리와 환율이 지금 주식의 밸류에이션과 한국 투자자에게 어느 쪽으로 작용하는지로 엽니다. 곡선의 움직임(어느 쪽 금리가 움직였나)이 성장 기대인지 물가·재정 부담인지를 묶음의 상태어로만 말하고, 원·엔의 움직임은 달러와 함께 짚습니다.',
    facts(interpretation, { data = null } = {}) {
      const regime = interpretation?.regime;
      if (!regime?.asOf) return null;
      const model = buildRatesFx({ macro: data?.macro || null, history: historyOf(interpretation), macroHistory: interpretation?.inputs?.macroHistory || null });
      const t = model?.treasury;
      if (!(t?.yields || []).some((row) => finite(row.value) != null)) return null;
      const yields = t.yields.filter((row) => finite(row.value) != null).map((row) => `${row.label} ${Number(row.value).toFixed(2)}%${finite(row.week) != null ? ` (1주 ${signedText(row.week * 100, 0)}bp)` : ''}`);
      const curve = (t.curve || []).filter((row) => finite(row.value) != null).map((row) => `${row.label} ${signedText(row.value, 2)}%p`);
      const tnx = model.tnxChange || {};
      const fx = (model.fx || []).filter((card) => card.available).map((card) => `${card.label} ${card.valueText}${finite(card.day) != null ? ` (1일 ${pct(card.day, 2)}` : ' ('}${finite(card.change20) != null ? `, 20거래일 ${pct(card.change20)})` : ')'}`.replace(' ()', ''));
      const levels = [...(model.real || []), model.credit].filter((row) => row && row.value != null).map((row) => `${row.label} ${row.valueText}${row.weekText ? ` (${row.weekText})` : ''}${row.asOf && row.asOf !== regime.asOf ? ` (기준 ${md(row.asOf)})` : ''}`);
      const axes = (regime.axes || []).filter((axis) => axis.id === 'rates' || axis.id === 'korea');
      return {
        basis: regime.asOf, axes,
        lines: [`기준일: ${md(regime.asOf)} 미국 종가${t.asOf && t.asOf !== regime.asOf ? `, 국채 수익률 곡선 ${md(t.asOf)} 고시` : ''}`,
          `국채 금리: ${yields.join('; ')}`, curve.length ? `금리차: ${curve.join('; ')}` : '', t.dynamics?.label ? `곡선 움직임(규칙으로 정함): ${t.dynamics.label}` : '',
          finite(tnx.d5Bp) != null || finite(tnx.d20Bp) != null ? `10년물 종가 변화: 5거래일 ${signedText(tnx.d5Bp, 0)}bp · 20거래일 ${signedText(tnx.d20Bp, 0)}bp` : '',
          levels.length ? `실질금리·기대물가·신용: ${levels.join('; ')}` : '', fx.length ? `환율: ${fx.join('; ')}` : '',
          model.carry?.available ? `엔 캐리 규칙: 엔/달러 20거래일 ${pct(-model.carry.yenStrength)} — ${model.carry.burden ? '엔 급강세 기준 넘음(부담)' : '엔 급강세 기준 아래'}` : '',
          model.carry?.decomposition?.label ? `엔/달러 하락의 출처(규칙으로 정함): ${model.carry.decomposition.label}${model.carry.decomposition.asOf ? ` (${md(model.carry.decomposition.asOf)} 종가)` : ''}` : '',
          ...relationContextLines(buildCrossAssetRelations(historyOf(interpretation), { through: regime.asOf, macroHistory: interpretation.inputs?.macroHistory || null, earnings: earningsTiltOf(interpretation.indexEarnings) })),
          ...axes.map((axis) => axisLine(axis, regime.asOf))].filter(Boolean)
      };
    }
  }),
  // 기술적 분석 (시장 지수 view): each index's trend word and position from its published closes (market-charts.js
  // indexChartReadings, the cards' fallback reading), the S&P 500's distribution days, the Nasdaq Composite's rally attempt
  // and follow-through, and the Nasdaq 100 / S&P 500 rebound with its cross-market checks (market-story.js).
  charts: Object.freeze({
    name: '기술적 분석',
    story: SCREEN_STORY.charts,
    storyGuide: '- "시장 이야기" 줄이 있으면 최근 세션이 반등 저점 뒤 오른 폭을 얼마나 되돌렸는지와 반등 뒤 갈린 곳을 차트의 자리(저점 종가, 이동평균)와 이어 씁니다.',
    guide: '- 차트가 지금 어떤 자리인지로 엽니다: 지수들이 같은 추세 낱말에 모여 있는지 갈라져 있는지, 가장 약한 지수가 무엇을 말하는지. "카드 판정" 줄은 자리 → 확인 → 무효 순서이고, 경계선·과열·30주 단계 낱말은 묶음의 것만 씁니다. 거래량(분배일), 반등 확인 신호, 반등의 다른 시장 확인을 이어서 지금 반등을 믿을 근거가 쌓였는지 판단합니다. 추세 낱말과 반등 상태어는 묶음의 것만 씁니다. 나스닥 100과 나스닥 종합은 서로 다른 지수이므로, 나스닥 종합 반등 확인 신호의 저점·종가 수치를 나스닥 100의 가격·지지선으로 옮겨 쓰지 않습니다. "기저율" 줄은 과거 집계이지 판정이 아닙니다: 쓰려면 표본 수와 기간을 함께 한 번만 인용합니다.',
    facts(interpretation, { longrun = null } = {}) {
      const regime = interpretation?.regime;
      const history = historyOf(interpretation);
      if (!regime?.asOf || !history.length) return null;
      const readings = indexChartReadings(history).filter((reading) => reading?.trendWord);
      if (!readings.length) return null;
      const opening = openingOf(interpretation, longrun, regime.asOf);
      const rally = rallyAttemptRead(history, { through: regime.asOf });
      const distribution = indexVolumeRead(history, 'spx');
      const rebound = openingFactLines(opening).filter((line) => line.startsWith('반등'));
      // The cards' head words (market-charts.js cardHead) — the state each card shows — are what the count and each index line say.
      const confirmation = crossConfirmation(history);
      const heads = cardHeadCounts(readings, confirmation);
      return {
        basis: regime.asOf, axes: [], claims: opening.available ? opening : null, rebound: opening.available ? opening.rebound?.word || null : null,
        stateCounts: [{ nouns: ['지수'], total: heads.total, counts: heads.counts, words: CARD_HEAD_WORDS }],
        lines: [`기준일: ${md(regime.asOf)} 미국 종가`, `지수 추세 집계: ${chartsConclusion(readings, confirmation)}`, confirmationLine(confirmation),
          ...readings.map((reading, i) => `${reading.label}: ${heads.heads[i].word}${reading.facts ? ` · ${reading.facts}` : ''}${finite(reading.rsi) != null ? ` · RSI ${Math.round(reading.rsi)}` : ''}${reading.asOf && reading.asOf !== regime.asOf ? ` (기준 ${md(reading.asOf)})` : ''}`),
          // Each card's three lines (market-charts.js cardVerdict) in the card's order, 자리 → 확인 → 무효, as the card prints them.
          ...readings.filter((reading) => reading.lines?.length).map((reading) => `${reading.label} 카드 판정(규칙으로 정함): ${reading.lines.map((line) => `${line.label} ${[line.head, ...line.rows.map(([label, value]) => `${label} ${value}`)].filter(Boolean).join(', ')}`).join(' / ')}`),
          distribution ? `S&P 500 ${distribution.text.replace(/^거래량:\s*/, '')}` : '',
          rally ? `나스닥 종합 반등 확인 신호: ${rally.state} · 규칙: ${rally.rule}` : '', ...rallyBaseRateFactLines(rally), ...rebound, leadershipLine(regime)].filter(Boolean)
      };
    }
  }),
  // 테마와 섹터: the theme stages the screen's stage map and lists draw (interpretation.playbook — theme-playbook.js, the
  // same object themePlaybookForRoot returns), the leading and weak US themes by one-month return, the macro sensitivities
  // ranked, and the leadership state.
  themes: Object.freeze({
    name: '테마와 섹터',
    story: SCREEN_STORY.themes,
    storyGuide: '- "시장 이야기" 줄이 있으면 최근 세션에 움직임이 몰린 테마와, 같은 테마 안에서도 반등 뒤 갈린 곳(되찾은 쪽과 뒤처진 쪽)을 짚습니다. 한 테마를 한 덩어리로 말하지 않습니다.',
    guide: '- 기간별 수익률로 강한 테마와 약한 테마를 비교합니다. 가격 차이로 실제 자금 이동을 단정하지 않습니다. 강한 테마와 약한 테마가 같은 바람(금리·경기·AI 투자)을 공유하는지, 단계 낱말이 1개월 수익률과 같은 쪽인지 짚고, 단계가 바뀌는 조건으로 맺습니다. 단계 낱말은 묶음의 것만 씁니다. "섹터 근거"·"테마 근거" 줄이 있으면 가격과 이익 추정이 같은 쪽인 곳과 엇갈리는 곳을 그 상태어로만 구분합니다.',
    facts(interpretation) {
      const playbook = interpretation?.playbook;
      const us = (playbook?.themes || []).filter((theme) => theme.market === 'US');
      const basis = playbook?.asOfByMarket?.US || playbook?.asOf || null;
      if (!playbook?.available || !us.length || !isIsoDay(basis)) return null;
      const leading = byRet1m(us.filter((theme) => theme.state === 'leading')).slice(0, 3);
      const weak = byRet1m(us.filter((theme) => theme.state === 'weak')).reverse().slice(0, 3);
      const stageCounts = Object.entries(us.reduce((acc, theme) => { const word = stateHead(theme); return { ...acc, [word]: (acc[word] || 0) + 1 }; }, {}));
      const counts = stageCounts.map(([word, n]) => `${word} ${n}개`).join(' · ');
      const tags = (playbook.rotation?.tags || []).filter((tag) => finite(tag.ret1m) != null);
      const sensitivity = tags.length > 3 ? [...tags.slice(0, 2), ...tags.slice(-2)] : tags;
      const names = (list) => (Array.isArray(list) ? list : []).map((item) => item?.label || item).filter((item) => typeof item === 'string').slice(0, 3);
      const source = interpretation?.artifacts || {};
      const highlights = [['구조적 눌림', names(playbook.highlights?.structuralPullbacks)], ['역풍 속 주도', names(playbook.highlights?.headwindLeaders)], ['순풍 속 부진', names(playbook.highlights?.tailwindLaggards)]].filter(([, list]) => list.length);
      return {
        basis, axes: [], stateCounts: [{ nouns: ['테마'], total: us.length, counts: stageCounts, words: stageCounts.map(([word]) => word) }],
        lines: [`기준일: ${md(basis)} 미국 종가`, `미국 테마 ${us.length}개의 단계: ${counts}`,
          ...leading.map((theme) => `강한 테마 ${themeLine(theme)}`), ...weak.map((theme) => `약한 테마 ${themeLine(theme)}`),
          sensitivity.length ? `민감도 묶음 1개월(높은 순·낮은 순): ${sensitivity.map((tag) => `${tag.label} ${pct(tag.ret1m)}`).join('; ')}` : '',
          ...highlights.map(([label, list]) => `${label}: ${list.join(', ')}`),
          // The sector table's price × estimates cells (sector-evidence.js), from the rows and weights the screen reads.
          source.weights ? sectorEvidenceFactLine(buildSectorEvidence({ weights: source.weights, rows: source.screenerRows || [], session: source.session,
            revisions: interpretation.indexEarnings?.available ? interpretation.indexEarnings.sectors : null })) : '',
          // The theme table's cells, from the same function on each theme's US members.
          source.usThemes?.length ? themeEvidenceFactLine(buildThemeEvidence({ themes: source.usThemes, rows: source.screenerRows || [], session: source.session, consensus: source.consensus || null, now: Date.parse(`${basis}T23:59:59Z`) })) : '',
          leadershipLine(interpretation?.regime)].filter(Boolean)
      };
    }
  }),
  // 한국 (테마와 섹터의 한국 탭): the Korean theme stages (the playbook's KR rows, kr-themes.js krThemeArtifactRead through
  // buildMarketInterpretation) on the Korean close, and the won/yen axis of 시장 상태.
  korea: Object.freeze({
    name: '한국',
    story: SCREEN_STORY.korea,
    storyGuide: '- "시장 이야기" 줄이 있으면 미국 주도 영역의 최근 세션과 반등 뒤 한국 메모리 종목의 움직임을 나란히 놓고, 한국이 미국 반등을 따라갔는지 못 따라갔는지 말합니다.',
    guide: '- 한국 테마 중 어디가 버티고 어디가 밀리는지로 엽니다. 미국 주도 영역과 같은 방향인지, 원화 움직임이 그 흐름에 보태는지 덜어내는지 짚습니다. "미국장과 한국장"·"외국인 수급" 줄이 있으면 미국 반도체, 그 뒤 코스피, 외국인 누적 순매수를 한 흐름으로 잇고 각 숫자는 그 줄의 날짜로 씁니다. 한국 자료가 얇으면 얇다고 말합니다.',
    facts(interpretation, context = {}) {
      const playbook = interpretation?.playbook;
      const kr = (playbook?.themes || []).filter((theme) => theme.market === 'KR' && finite(theme.ret1m) != null);
      // The tab's tie: the US semiconductor session, the KOSPI session after it, foreign net buying (same lines as the face).
      const link = koreaSessionLink({ history: historyOf(interpretation), flows: context.krFlows ? buildKrInvestorFlowView(context.krFlows) : null });
      const basis = playbook?.asOfByMarket?.KR || null;
      if (!playbook?.available || !kr.length || !isIsoDay(basis)) return null;
      const ranked = byRet1m(kr);
      const shown = ranked.length > 6 ? [...ranked.slice(0, 3), ...ranked.slice(-3)] : ranked;
      const axis = (interpretation?.regime?.axes || []).find((row) => row.id === 'korea');
      return {
        basis, axes: axis ? [axis] : [],
        lines: [`기준일: ${md(basis)} 한국 종가`, `한국 테마 ${kr.length}개 (1개월 수익률 높은 순과 낮은 순)`, ...shown.map((theme) => `한국 테마 ${themeLine(theme)}`),
          leadershipLine(interpretation?.regime) ? `미국 ${leadershipLine(interpretation.regime)}` : '', axis ? axisLine(axis, interpretation.regime.asOf) : '', ...(link?.factLines || [])].filter(Boolean)
      };
    }
  }),
  // 뉴스: what the closed 24-hour bundle reported, by the screen's own topic groups, beside the moves the market-day ledger
  // priced. The facts are headlines (no article body is collected), so the reading says what was reported and whether the
  // priced move agrees; it does not say a report moved a price. A closed bundle is read once (`once`): later runs of the
  // same cycle reorder a few rows, which is not a new day to read.
  news: Object.freeze({
    name: '뉴스',
    once: true,
    guide: '- 지난 24시간 보도가 어느 주제에 몰렸는지로 엽니다. "보도" 줄이 많은 주제 두세 개를 골라 주제마다 무엇이 보도됐는지 한 문장으로 묶고, 주제끼리 이어지는 지점이 있으면 잇습니다. "가격" 줄에 같은 대상의 움직임이 있으면 보도와 가격이 같은 방향인지 날짜와 함께 짚습니다. 보도가 가격을 움직였다고 단정하지 않습니다. 제목에 없는 내용은 보태지 않고, 매체 이름과 건수는 쓰지 않습니다.',
    facts(_interpretation, context = {}) {
      const rows = (Array.isArray(context.data?.news) ? context.data.news : []).filter((row) => row?.title && row.newsCycleEnd);
      const cycleEnd = Date.parse(rows[0]?.newsCycleEnd || '');
      if (rows.length < NEWS_READING.minRows || !Number.isFinite(cycleEnd)) return null;
      const basis = new Date(cycleEnd + 9 * 3600000).toISOString().slice(0, 10); // the cut's date in Korea
      const groups = FEED_TOPICS.map((group) => ({ label: group.label, rows: rows.filter((row) => group.topics.includes(row.topic)).sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0)) }))
        .filter((group) => group.rows.length).sort((a, b) => b.rows.length - a.rows.length).slice(0, NEWS_READING.groups);
      const said = (row) => `${row.titleKo || row.title}${row.also?.length ? ` (다른 매체 ${row.also.length}곳도 보도)` : ''}`;
      const moves = (Array.isArray(context.day?.facts) ? context.day.facts : [])
        .filter((fact) => NEWS_READING.moveKinds.includes(fact?.kind) && fact.label && isIsoDay(fact.date) && finite(fact.change) != null)
        // Prices of a session that closed inside the bundle's window only. The run that first sees a bundle can still hold
        // the previous ledger: on 12/8 the reading of the 12/7 reports quoted 12/4 prices as "앞선 날짜".
        .filter((fact) => { const close = Date.parse(`${fact.date}T21:00:00Z`); return close <= cycleEnd && close > cycleEnd - NEWS_READING.moveWindowMs; })
        .sort((a, b) => (Number(b.materiality) || 0) - (Number(a.materiality) || 0)).slice(0, NEWS_READING.moves);
      const priced = moves.map((fact) => ({ fact, said: say('{label} {change}', { label: fact.label, change: changeClaim(fact) }) }));
      return {
        basis, axes: [], session: moves.map((fact) => fact.date).sort().at(-1) || null, claims: priced.map((row) => row.said.claims),
        lines: [`기준: ${md(basis)} 08:00(한국시간)까지 24시간 보도`, `보도가 많은 주제 순: ${groups.map((group) => group.label).join(', ')}`,
          ...groups.flatMap((group) => group.rows.slice(0, NEWS_READING.perGroup).map((row) => `보도 [${group.label}] ${said(row)}`)),
          ...priced.map(({ fact, said: line }) => `가격 ${md(fact.date)} ${line.text}`)]
      };
    }
  })
});
export const SCREEN_READING_IDS = Object.freeze(Object.keys(SCREEN_READING_SCREENS));

/** { screen, basis, lines, key, axisStates, axes } — `key` is the first 16 hex of the lines' sha1 (same lines, same key). */
const CATALYST_SCREENS = Object.freeze(['signal', 'charts', 'themes']);
// 테마: the AI chain's orders (Taiwan revenue, hyperscaler spending) beside its one-month prices, as the screen prints it.
// The drawdown kind crosses the order side with the funding chain's credit and rates links (both macro-history rules).
// The big-tech cash-flow total under the client's own gate (src/data/bigtech-cashflow.js bigtechGroupFor): the ledger's grade
// when the producer hands its ledgers in (context.freshnessLedgers by workflow), else the file's own clock within its limit.
function bigtechGroupOf(context, nowMs) {
  const payload = context?.bigtech;
  if (!payload?.hyperscalers) return null;
  const workflow = ARTIFACT_FRESHNESS['bigtech-cashflow.json']?.workflow;
  const ledger = workflow ? context?.freshnessLedgers?.[workflow] || null : null;
  const state = ledger ? ledgerFileState('bigtech-cashflow.json', ledger, nowMs) : 'unknown';
  return unchangedArtifactUsable(state, payload.generatedAt, nowMs, BIGTECH_OWN_CLOCK_MAX_AGE_MS) ? payload.hyperscalers : null;
}
function demandLines(interpretation, context, basis) {
  const source = interpretation?.artifacts || {};
  const nowMs = Date.parse(`${basis}T21:00:00Z`);
  const flow = aiChainFlow({ themes: source.usThemes || [], rows: source.screenerRows || [], session: basis });
  const tw = context.twRevenue ? buildTwRevenueView(context.twRevenue, { nowMs, loadState: 'failed' }) : null;
  const demand = aiDemandRead({ flow, tw, capex: bigtechGroupOf(context, nowMs), session: basis });
  const kind = drawdownKind({ demand, chain: aiFundingChain({ macroHistory: interpretation?.inputs?.macroHistory || null, nowMs, researchLoadState: 'failed' }) });
  return [aiDemandFactLine(demand), kind ? `AI 공급망 하락 유형(규칙 판정): ${kind.word}` : '', aiProfitShareFactLine()];
}
import { sessionContext } from '../../src/domain/briefing/session-context.js';

export function buildScreenPacket(screen, interpretation, context = {}) {
  const spec = SCREEN_READING_SCREENS[screen];
  if (!spec) return null;
  let facts = null;
  try { facts = spec.facts(interpretation, context); } catch (_) { facts = null; }
  if (!facts?.lines?.length || !isIsoDay(facts.basis)) return null;
  // The leaders' next reports (a catalyst a rebound can turn on) join the screens that judge the rebound.
  const catalysts = CATALYST_SCREENS.includes(screen) && context.calendar ? leaderEarningsFactLines(context.calendar, { nowMs: Date.parse(`${facts.basis}T21:00:00Z`) }) : [];
  const demand = screen === 'themes' ? demandLines(interpretation, context, facts.basis) : [];
  const story = storyLinesOf(spec, interpretation, context);
  const events = (screen === 'fxbond' ? ['fx','rates','assets'] : [screen]).flatMap(view => sessionContext(view, context));
  const updates = [...new Set(events.map(row => [row.title, row.fact, row.note, row.outlook].filter((text,i,a) => text && a.indexOf(text) === i).join(' · ')))];
  const eventKey = updates.length ? createHash('sha1').update(JSON.stringify(updates)).digest('hex').slice(0,16) : '';
  const validUntil = events.length ? Math.min(...events.map(row => row.until)) : null;
  const lines = [...facts.lines, ...story.lines, ...demand, ...catalysts, ...updates.map(text => '별도 시점 자료(종가 원인으로 소급 금지, 보도는 인용만) ' + text)].map((line) => String(line).replace(/\s+/g, ' ').trim()).filter(Boolean);
  // The opening story is secondary context shared by several screens. A change
  // there alone may be coalesced only if the text validates against the new packet.
  const coreKey = createHash('sha256').update(JSON.stringify([screen, facts.basis, facts.session,
    facts.lines.filter(line => !String(line).startsWith('시장 이야기 ')), demand, catalysts,
    eventKey, validUntil, statesOf(facts.axes || []), facts.diagnosis, facts.rebound])).digest('hex').slice(0, 32);
  const key = createHash('sha1').update(lines.join('\n')).digest('hex').slice(0, 16);
  // Not part of the key (the lines are): the windows of the packet's typed figures (period-mix check) and the S&P 500
  // advancers share of the US session the reading is about (breadth check; 한국 reads the Korean close, so none there).
  const figureWindows = claimFigureWindows(facts.claims, story.opening);
  const breadthSession = screen === 'korea' ? null : facts.session || facts.basis;
  const advancers = sessionAdvancers(historyOf(interpretation), breadthSession);
  return { screen, basis: facts.basis, session: facts.session || null, lines, key, coreKey, eventKey, validUntil, axisStates: statesOf(facts.axes || []), axes: titledStates(facts.axes || []), diagnosis: facts.diagnosis || null, rebound: facts.rebound || null,
    stateCounts: (facts.stateCounts || []).filter((group) => group?.total > 0),
    figureWindows, breadth: advancers == null ? null : { session: breadthSession, advancers } };
}

// ---- prompt ----------------------------------------------------------------------------------------------------------------
// The rules are the same text for every screen, subject and day, so they lead (a cacheable prefix); the guide and facts follow.
export const SCREEN_READING_SECTIONS = READING_SECTIONS;
export const SCREEN_READING_RULES = READING_RULES;

export function buildScreenReadingPrompt(packet) {
  const spec = SCREEN_READING_SCREENS[packet?.screen];
  const tied = spec?.storyGuide && (packet?.lines || []).some((line) => line.startsWith('시장 이야기 ')) ? spec.storyGuide : '';
  const { blocks } = readingLimitsOf(packet?.screen);
  const format = `최종 원고는 공백 포함 총 ${blocks * 180}자 이내로 씁니다. 문단은 최대 ${blocks}개입니다. 첫 문단은 결론과 핵심 근거, 마지막 문단은 결론이 바뀔 조건을 담습니다. 항목별로 문단을 나누지 마세요.`;
  const states = (packet?.axes || []).map(axis => axis.title + ' ' + axis.stateLabel).join(', ');
  const share = packet?.breadth?.advancers;
  const pct = Number.isFinite(share) ? (share <= 1 ? share * 100 : share) : null;
  // Send the validator's own constraints after the long evidence packet. They are
  // instructions, not extra numeric evidence or an invitation to quote new figures.
  const checks = [
    states && '지표별 판정은 다음 표현을 그대로 유지합니다. ' + states + '. 방향이 변해도 현재 판정과 바뀔 조건은 구별합니다.',
    pct !== null && pct < 50 && '미국 상승 종목은 절반 미만입니다. 지수가 올라도 시장 전반이 상승했다고 쓰지 마세요.',
    pct !== null && pct > 50 && '미국 상승 종목은 절반 초과입니다. 일부 약세를 시장 전반의 하락이라고 쓰지 마세요.',
    packet?.screen === 'fxbond' && '두 문단으로 한정합니다. 첫 문단은 금리 변화와 주식 평가의 연결, 둘째는 달러와 원화의 영향 및 해석이 뒤집힐 조건입니다. 만기별 숫자를 나열하지 마세요.',
    format,
  ].filter(Boolean);
  return buildReadingPrompt({ name: spec?.name || '', guide: [spec?.guide, tied].filter(Boolean).join('\n'), lines: packet?.lines || [] })
    + '\n\n' + checks.join('\n');
}
export function buildScreenReadingRetryPrompt(prompt, verdict) {
  const hints = [];
  if (verdict?.issues?.some(code => /^too-long|^too-many-blocks/.test(code))) {
    // Replace the longer initial target instead of giving the retry two conflicting lengths.
    prompt = prompt.replace(/두 문단으로 한정합니다\.[^\n]*/, '').replace(/최종 원고는 공백 포함 총 \d+자 이내로 씁니다\.[^\n]*/, '');
    hints.push('이번에는 한 문단만 씁니다. 결론 한 문장, 그 결론을 뒷받침하는 원인 한 문장, 반증 조건 한 문장으로 끝냅니다. 공백 포함 총 230자 이내입니다. 제목과 목록은 생략하세요.');
  }
  if (verdict?.issues?.some(code => /^state-contradiction|^breadth-contradiction/.test(code))) {
    hints.push('서로 다른 지표를 한 상태로 묶지 마세요. 한 문장에 지표 하나만 설명하고 시장 전체에 대한 단정은 생략하세요.');
  }
  return [buildReadingRetryPrompt(prompt, verdict), ...hints].join('\n');
}

// ---- state words -----------------------------------------------------------------------------------------------------------
// The market-reading check (axisStateClaimIssues) reads "id: state" lines; the packet's axis states are handed to it in
// that form. It knows the market axes' own words (추세, 시장 폭, 변동성, 금리, 신용); every packet axis is also read by its
// title: the title (or its head, "환율 (원, 엔)" → 환율) followed directly by another state label.
const STATE_WORD = '(양호|중립|부담|확인\\s?불가)';
const escape = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function titleForms(title) {
  const full = String(title || '').trim();
  const head = full.replace(/\s*\([^)]*\)\s*$/, '').split(/,\s*/)[0].trim();
  return [...new Set([full, head])].filter((form) => form.length >= 2);
}
function titledStateIssues(text, axes = []) {
  const issues = [];
  const sentences = String(text || '').replace(/「[^」]*」|'[^']*'|"[^"]*"/g, '').split(/(?<=[.?!。])\s+|\n+/);
  for (const sentence of sentences) {
    for (const clause of sentence.split(/[,，;；]|(?<=지만|으나|는데|반면|면서)\s/)) {
      if (READING_CONDITIONAL.test(clause)) continue;
      for (const axis of axes) {
        for (const form of titleForms(axis.title)) {
          const match = clause.match(new RegExp(`${escape(form)}(?:\\s?(?:축|지표|요인|판정))?(?:은|는|이|가|도)?\\s?(?:지금\\s?|여전히\\s?|아직\\s?)?['‘"“]?${STATE_WORD}(?![가-힣]*\\s?(?:으로|로)\\s?바뀌)`));
          if (match && match[1].replace(/\s/g, ' ') !== axis.stateLabel.replace(/\s/g, ' ')) issues.push(`state-contradiction:${axis.title} ${match[1]}`);
        }
      }
    }
  }
  return [...new Set(issues)];
}

// ---- state counts ----------------------------------------------------------------------------------------------------------
// A count sentence ("지수 6개 중 4개는 하락 추세") is a fact: each count of a state word must be the packet's. A sentence is read
// for a group when it names the group's noun; a sentence counting out of another total ("미국 지수 4개 중") is a subset and is
// left alone, and so is a conditional clause. Native numerals (두 개, 네 곳) count as digits do.
const NATIVE_COUNT = Object.freeze({ 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 });
const COUNT = `(?<![가-힣\\d])(\\d+|${Object.keys(NATIVE_COUNT).join('|')})\\s?(?:개|곳)`;
const countValue = (token) => (/^\d+$/.test(token) ? Number(token) : NATIVE_COUNT[token]);
export function stateCountIssues(text, groups = []) {
  const issues = [];
  const sentences = String(text || '').split(/(?<=[.?!。])\s+|\n+/);
  for (const sentence of sentences) {
    if (READING_CONDITIONAL.test(sentence)) continue;
    for (const group of groups) {
      if (!group?.total || !(group.nouns || []).some((noun) => sentence.includes(noun))) continue;
      const of = sentence.match(new RegExp(`${COUNT}\\s?중`));
      // Only a full tally ("6개 중 …") is checked: "지표 2개가 부담으로 바뀌었습니다" counts a subset, not the tally.
      if (!of || countValue(of[1]) !== group.total) continue;
      const expected = new Map(group.counts || []);
      const words = [...new Set([...(group.words || []), ...expected.keys()])].sort((a, b) => b.length - a.length);
      for (const word of words) {
        const form = escape(word).replace(/\s+/g, '\\s?');
        const before = new RegExp(`${COUNT}(?:는|은|가|이|만|도)?\\s?(?:모두\\s?)?['‘"“]?${form}`, 'g');
        const after = new RegExp(`(?<![가-힣])${form}['’"”]?\\s?(?:이|가|은|는)?\\s?${COUNT}(?!\\s?중)`, 'g');
        for (const match of [...sentence.matchAll(before), ...sentence.matchAll(after)]) {
          const said = countValue(match[1]);
          const want = expected.get(word) || 0;
          if (said !== want) issues.push(`state-count:${word} ${said}≠${want}`);
        }
      }
    }
  }
  return [...new Set(issues)];
}

// ---- the validator ---------------------------------------------------------------------------------------------------------
const NEWLINES = String.fromCharCode(10);
const SENTENCES = (body) => body.split(/(?<=[.?!。])\s+/);

/**
 * { issues, warnings, text } for one reading against its packet. Issues block publication; warnings are recorded with it.
 * `text` is the reading to publish: a publisher named in an attribution is taken out first (publisher-attribution.js), so
 * the checks read what the face will show; that repair is a warning, never an issue.
 */
export function validateScreenReading(text, packet) {
  const repaired = stripReadingPublishers(String(text || '').trim());
  const body = repaired.text.trim();
  const issues = coreReadingIssues(body, packet);
  const warnings = repaired.named ? ['publisher-named'] : [];
  if (issues[0] === 'empty') return { issues, warnings, text: body };
  if (PROMPT_SECTION_LABEL.test(body)) issues.push('prompt-label-leak');
  const context = Object.entries(packet?.axisStates || {}).map(([id, state]) => `${id}: ${state}`).join('\n');
  for (const issue of axisStateClaimIssues(body, { context })) issues.push(`state-contradiction:${issue.split(':')[1] || ''}`);
  issues.push(...titledStateIssues(body, packet?.axes || []));
  issues.push(...stateCountIssues(body, packet?.stateCounts || []));
  issues.push(...validateAnalysisAdmission(body.replace(/\n\s*\n/g, ' '), { context: (packet?.lines || []).join('\n') }).filter((issue) => issue.startsWith('condition-count')));
  issues.push(...publishedTextIssues(body.replace(/\n\s*\n/g, ' ')));
  // An index move under the session's date is that session's own (market-analysis-validate.mjs sessionMoveIssues).
  issues.push(...sessionMoveIssues(body, { context: (packet?.lines || []).join('\n') }));
  // Fact checks shared with the market reading: two compared percentages of one window (the packet's typed figures), a
  // market-wide fall or rise against the session's advancers share, and no prompt placeholder (M/D, HH:MM …) in the face.
  issues.push(...periodMixIssues(body, packet?.figureWindows || []), ...placeholderLeakIssues(body));
  const breadth = breadthClaimIssues(body, { advancers: packet?.breadth?.advancers ?? null });
  issues.push(...breadth.issues);
  warnings.push(...breadth.warnings);
  // A cause stated past the investigation's conclusion, when the packet carries it (investigation-conclusion.mjs).
  warnings.push(...investigationCauseIssues(body, { context: (packet?.lines || []).join('\n') }));
  warnings.push(...analysisInterpretationWarnings(body), ...coreReadingWarnings(body));
  // Interpretation warns. A diagnosis word other than the packet's outside a conditional clause and an opening on the
  // tally word are recorded, never blocking.
  if (packet?.diagnosis) {
    const other = Object.values(DIAGNOSIS_WORDS).filter((word) => word !== packet.diagnosis);
    if (SENTENCES(body).some((sentence) => !READING_CONDITIONAL.test(sentence) && other.some((word) => sentence.includes(word)))) warnings.push('diagnosis-word');
  }
  // The rebound word the same way: another state word outside a conditional clause warns ("…로 마감하면 반등 실패" is a condition).
  const reboundOthers = Object.values(REBOUND_WORDS).filter((word) => word !== packet?.rebound);
  if ((packet?.screen === 'signal' || packet?.screen === 'charts') && SENTENCES(body).some((sentence) => !READING_CONDITIONAL.test(sentence) && reboundOthers.some((word) => sentence.includes(word)))) warnings.push('rebound-word');
  if (/^[^.。]*(?:판정|시장 상태)[^.。]*(?:부담 우세|양호 우세|혼조|판정 보류)/.test(body)) warnings.push('tally-opening');
  // The face's limit of three figures a sentence (the counter the screen gate uses): a warning after local cleanup.
  const dense = SENTENCES(body.split(NEWLINES).join(' ')).map((sentence) => countNumbers(sentence)).filter((count) => count > LIMITS.sentenceNumbers);
  const style = dense.length ? [`sentence-numbers:${Math.max(...dense)}`] : [];
  // The face never prints a sentence over the limit (the screen gate's hard limit): the published text leaves such a
  // sentence out, block by block; a reading that is too short without them is not published.
  let published = body;
  if (dense.length) {
    published = body.split(/\n\s*\n/).map((block) => SENTENCES(block.trim()).filter((sentence) => countNumbers(sentence) <= LIMITS.sentenceNumbers).join(' ').trim())
      .filter(Boolean).join(`${NEWLINES}${NEWLINES}`);
    if (published.length < SCREEN_READING_MIN_CHARS) { issues.push('sentence-numbers'); published = body; } else warnings.push('dense-sentence-dropped');
  }
  return { issues: [...new Set(issues)], warnings: [...new Set([...warnings, ...style.map((code) => code.split(':')[0])])], style, text: published };
}

/** The model's answer as at most two blocks (reading-core.js normalizeReading). */
export const normalizeScreenReading = normalizeReading;

// Repair paragraph breaks only. Never drop a sentence or truncate a condition.
// The caller still validates the complete result with the original packet.
export function reflowScreenReading(text, packet) {
  const limits = readingLimitsOf(packet.screen);
  const blocks = text.split('\n\n');
  if (blocks.length <= limits.blocks || blocks.join(' ').length > limits.chars) return text;
  while (blocks.length > limits.blocks) {
    let best = -1, size = Infinity;
    for (let i = 1; i < blocks.length; i++) {
      const length = blocks[i - 1].length + 1 + blocks[i].length;
      if (length <= 230 && length < size) { best = i; size = length; }
    }
    if (best < 0) return text;
    blocks.splice(best - 1, 2, blocks[best - 1] + ' ' + blocks[best]);
  }
  return blocks.join('\n\n');
}

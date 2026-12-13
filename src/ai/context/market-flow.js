// The chat's 흐름 block: the market as 오늘 and 시장 상태 tell it, grouped the way an answer about the market should run —
// what happened by leg with each market's own date, the cause chain the screens state, what confirms and what diverges,
// the rebound stage, Korea's links to the US session, and what is not confirmed yet. Every line comes from the screens'
// owners (market-story.js buildMarketOpening / buildMarketStory, session-bridge.js buildSessionBridge) in their own words;
// this module only orders and labels them, so the model explains a chain it was given instead of inventing one. One
// block for the prompt every turn and for the macro tool's readings topic. Loaded with the chat, never at boot.
import { buildMarketOpening, buildMarketStory, STORY_SESSIONS } from '../../domain/market/story/market-story.js';
import { buildSessionBridge } from '../../domain/market/session/session-bridge.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { headlineMovesBlock, openingContextFacts } from './opening-context.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, INDEX_LONGRUN, MARKET_DAY } from '../../data/artifact-registry.js';
import { afterHoursRegularMoves, latestMarketInterpretation, marketInterpretation } from '../../data/selectors/interpretation.js';
import { krInvestorFlowView } from '../../data/kr-investor-flows.js';
import { marketStoryInput } from '../../data/selectors/schedule-inputs.js';
import { leaderEventRows } from '../../domain/market/day/company-events.js';

export const FLOW_TITLE = '【시장 흐름 — 오늘·시장 상태 화면과 같은 사실과 판정. 원인은 후보, 상태어는 규칙으로 정함(바꾸지 말 것)】';
// The groups in answer order, by the kind the owner gives each fact (market-story.js OPENING_FACT_KINDS): no wording is read.
export const FLOW_GROUPS = Object.freeze([
  ['what', '무슨 일이 있었나(시장마다 자기 종가일)'],
  // Price medians, not money: the group is read as relative price strength, never as funds moving.
  ['rotation', '강약 순위(어느 묶음의 주가가 앞서고 어느 묶음이 뒤처졌나, 기간별 가격 기준이며 자금 흐름이 아님)'],
  ['cause', '원인 사슬(화면이 말한 것, 후보)'],
  ['leaders', '주도 기업 이벤트(날짜, 회사·상대, 사건, 그날 주가, 확인 출처: 기사·공시 건수와 전언 채널 수; 미확인 보도는 그렇게 적힘)'],
  ['confirm', '확인과 엇갈림(다른 시장)'],
  ['rebound', '반등 단계'],
  ['korea', '한국 연결(직전 미국장과 같은 날 아시아·환율)'],
  ['open', '아직 확인되지 않은 것']
]);

// The week story's confirmations (시장 상태 "같은 주의 다른 시장"), one line per asset with its window. The credit row carries
// two windows — the story's sessions on the value, the judgement's own (20 sessions) inside the read — so they are two lines.
function storyLines(story) {
  if (!story?.available) return { cause: [], confirm: [] };
  const span = `최근 ${story.sessions ?? STORY_SESSIONS}거래일, ${shortDate(story.asOf)}까지`;
  const cause = story.lead ? [`이번 주 이야기(${span}): ${story.lead}`] : [];
  const confirm = [];
  for (const row of Array.isArray(story.checks) ? story.checks : []) {
    if (row.id === 'credit') {
      // The value names its own window ("하이일드 이야기 구간(11/20 → 11/27) …", lag-window.js); "N거래일" is kept for the
      // series' own N observations, which the judgement sentence names with their dates.
      confirm.push(`${row.label}: ${row.value}`);
      if (row.read) confirm.push(`${row.label} 판정(문장 안에 적힌 관측 구간 기준, 위 이야기 구간과 다른 기간): ${row.read}`);
    } else confirm.push(`${row.label}(${span}): ${row.value} — ${row.read}`);
  }
  return { cause, confirm };
}

function bridgeLines(bridge) {
  if (!bridge?.available) return [];
  const word = { supports: '근거 맞음', partial: '일부 맞음', against: '근거 약함', unknown: '판단 보류' };
  return [bridge.koreaHead ? `${bridge.koreaHead}. ${bridge.koreaRead || ''}`.trim() : '',
    ...(bridge.links || []).map((link) => `${link.label}(${word[link.verdict] || '판단 보류'}): ${link.evidence}. ${link.text}`),
    bridge.next || ''].filter(Boolean);
}

/**
 * The block as grouped lines. `opening`: buildMarketOpening's read; `story`: buildMarketStory's week; `bridge`:
 * buildSessionBridge's Korea links. Any of them may be missing; '' when the opening is.
 * @returns {{ available: boolean, groups: Record<string, string[]>, text: string }}
 */
export function buildMarketFlow({ opening = null, story = null, bridge = null, leaders = [] } = {}) {
  const facts = openingContextFacts(opening);
  if (!facts.length) return { available: false, groups: {}, text: '' };
  const groups = Object.fromEntries(FLOW_GROUPS.map(([id]) => [id, []]));
  // A kind outside FLOW_GROUPS is a new kind the owner added: it is left out here and fails chat-answer-shapes.mjs.
  for (const fact of facts) groups[fact.kind]?.push(fact.text);
  const week = storyLines(story);
  groups.cause.push(...week.cause);
  groups.confirm.push(...week.confirm);
  groups.korea.push(...bridgeLines(bridge));
  // The leaders' own events (market-day company-event facts, company-events.js leaderEventRows), the 오늘·브리핑 rows.
  groups.leaders.push(...(Array.isArray(leaders) ? leaders : []).map((row) => `[${row.group}] ${row.said.text}`));
  // A cross-market row that has not confirmed the rebound from its low is open, said where it stands.
  for (const row of opening?.cross || []) if (row.since && row.since.met === false) groups.open.push(`${row.label}: 반등 저점 뒤 아직 ${row.since.mark}`);
  const head = headlineMovesBlock(opening);
  const body = FLOW_GROUPS.filter(([id]) => groups[id].length).map(([id, title]) => `${title}:\n${groups[id].map((line) => `- ${line}`).join('\n')}`);
  return { available: true, groups, text: [FLOW_TITLE, head, ...body].filter(Boolean).join('\n') };
}

/** The inputs the 오늘 and 시장 상태 faces read (src/ui/components/market-story.js readMarketOpening), from what the page holds. */
export function marketOpeningFor(root) {
  const shared = latestMarketInterpretation(root);
  const afterHours = root?._aioAfterHours || null;
  return buildMarketOpening({ history: root?._aioHistory || [], macroHistory: root?._aioMacroHistory || null, longrun: root?.[INDEX_LONGRUN.key] || null,
    day: root?.[MARKET_DAY.key] || null, briefs: root?.[EVENT_BRIEFS.key] || null, afterHours, regularMoves: afterHoursRegularMoves(root, afterHours), flows: krInvestorFlowView(root),
    regime: shared?.regime || null, events: shared?.events || [], earnings: shared?.indexEarnings || null, themes: Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : [],
    // The session's 5-minute path exists only where the page fetched the bars (home-index-strip.js); never rebuilt here.
    path: root?._aioSessionPath || null });
}

/** The block from the page's own records (each part left out when it cannot be read); '' without an opening. */
export function marketFlowFor(root, { now = Date.now() } = {}) {
  let opening = null, story = null, bridge = null;
  try { opening = marketOpeningFor(root); } catch (_) { opening = null; }
  if (!opening?.available) return buildMarketFlow({});
  try {
    const interpretation = marketInterpretation(root, { nowMs: now });
    story = buildMarketStory({ ...marketStoryInput(root, interpretation, { briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null, day: root?.[MARKET_DAY.key] || null }), nowMs: now });
  } catch (_) { story = null; }
  try { bridge = buildSessionBridge({ nowMs: now, snapshot: root?.AIO_ARCH?.getMarketSnapshot?.() || null }); } catch (_) { bridge = null; }
  let leaders = [];
  try { leaders = leaderEventRows(root?.[MARKET_DAY.key] || null, { limit: 12 }); } catch (_) { leaders = []; }
  return buildMarketFlow({ opening, story, bridge, leaders });
}

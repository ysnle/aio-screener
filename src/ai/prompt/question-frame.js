// What the app read in a question, handed to the model as one short block: who or what it is about (companies and
// funds, market instruments, a sector or theme, the whole market), the stretch of time as dates, what is being asked,
// and which data answers each part. The block is built from the question's structure, not from a list of known
// questions, so the same reading applies to any listed symbol, any registered instrument and any period. The question
// itself stays the authority: the block says so, and a wrong reading costs one line.
import { continuesSubject, resolveChatTickers } from '../entity/chat-tickers.js';
import { questionSpan } from '../time/question-span.js';
import { INSTRUMENT_KINDS, marketInstrument } from '../../domain/instruments/market-instruments.js';

// What each kind of question needs, in the order an analyst would look. Tool names are for the request, never for the answer.
const NEEDS = Object.freeze({
  MARKET_STATUS: ['시장이 지금 어떤 상태인가', '아래 화면 판정과 오늘의 시장 판독을 먼저 쓰고, 축별 판독(macro의 readings)과 빠진 축(금리·환율·수급·섹터)은 macro와 money_flow로 채운다'],
  MARKET_CAUSAL: ['왜 그렇게 움직였는가', '움직인 날과 폭을 price_history로 확인하고, 같은 날 헤드라인(news)과 지수·금리·환율의 같은 날 움직임을 나란히 본다. 원인은 후보로 말하고 시장 전체 요인과 대상 고유 요인을 나눈다'],
  OUTLOOK: ['앞으로 어떻게 될 수 있는가', '현재 수준과 추세(technicals), 다가오는 일정(macro의 week), 같은 상태의 과거 기록(scenario_record)으로 시나리오를 세운다'],
  SECTOR_ANALYSIS: ['섹터·테마가 어떤가', 'money_flow의 overview로 단계와 강약을, theme으로 구성 종목을 읽고 대표 종목은 screen에 symbols로 확인한다'],
  ENTITY_ANALYSIS: ['이 기업·펀드가 어떤가', 'screen에 symbols로 지정한 행(가격·수익률·밸류에이션), fundamentals, company_story, consensus, news를 함께 요청한다'],
  ENTITY_FACT: ['특정 수치가 얼마인가', 'screen에 symbols로 지정한 행을 먼저 쓰고, 재무는 fundamentals, 추정치와 발표일은 consensus로 읽는다'],
  COMPARISON: ['둘 이상을 견주면 어떤가', '대상마다 같은 도구를 한 번에 호출해 같은 기준일·같은 항목으로 견준다. 한쪽에만 있는 항목은 없다고 밝힌다'],
  TECHNICAL_ANALYSIS: ['가격 수준과 추세가 어떤가', 'technicals의 레벨과 전환 조건 가격을 쓰고, 과거 구간은 price_history에 from·to를 준다'],
  OPTIONS_ANALYSIS: ['변동성·옵션 여건이 어떤가', '앱이 가진 것은 VIX와 가격 변동폭이다. 옵션 체인 수치는 수집하지 않는다고 밝히고 필요한 것만 검색한다'],
  MACRO_ANALYSIS: ['매크로 여건이 어떤가', 'macro의 macro·kr-macro·fxbond로 확정 수치를, week로 다음 발표를 읽고 시장 가격에 어떻게 이어지는지 연결한다'],
  FX_ANALYSIS: ['환율이 어떤가', 'macro의 fxbond와 해당 환율의 price_history·technicals를 읽고 금리 차·달러·수급 순으로 연결한다'],
  SCREENING: ['조건에 맞는 종목이 무엇인가', 'screen에 조건을 구조화해 요청하고, 돌려받은 목록 밖 종목은 더하지 않는다'],
  NEWS_SUMMARY: ['무슨 일이 있었는가', 'news로 헤드라인을 읽고 가격 반응(price_history)과 맞춰 본다'],
  PORTFOLIO_ACTION: ['어떻게 대응할 것인가', '대상의 레벨(technicals), 다가오는 일정, 시장 상태를 모아 조건부 시나리오로 답한다. 보유 자료는 독자가 동의해 아래에 들어온 것만 쓴다'],
  EDUCATION: ['개념이 무엇인가', 'reference의 프레임 자료로 설명하고, 지금 값으로 예를 들 때만 도구를 쓴다']
});
// Needs read from the question's shape rather than its classified kind.
const INSTRUMENT_NEED = ['이 지수·금리·환율·원자재·코인이 어떤가', 'technicals로 수준과 추세를, price_history로 구간 움직임을, macro와 news로 배경을 읽는다. 기업 자료(재무·컨센서스)는 없다'];
const PERIOD_NEED = ['그 기간에 어떻게 움직였는가', 'price_history에 위 from·to를 주어 구간 첫·끝 종가, 변화율, 고가·저가와 날짜를 읽고, 크게 움직인 날은 news로 맞춰 본다'];
const AHEAD_NEED = ['앞으로 무엇이 예정돼 있는가', 'macro의 week로 그 기간의 발표·청문회·실적 일정과 각 일정이 왜 중요한지를 읽는다. 일정을 추정하지 않는다'];
const COMPANY_ONLY =new Set(['ENTITY_ANALYSIS', 'ENTITY_FACT']);

const MARKET_WIDE_INTENTS = new Set(['MARKET_STATUS', 'MACRO_ANALYSIS', 'FX_ANALYSIS']);
const SUBJECT_LIMIT = 5;
const NEED_LIMIT = 5;

/** The market instruments a question names (index, rate, currency, commodity, coin), through the one question resolver. */
export function questionInstruments(query, plan = null) {
  return [...resolveChatTickers({ query, questionPlan: plan })].map((symbol) => marketInstrument(symbol)).filter(Boolean).slice(0, SUBJECT_LIMIT);
}

const spanLine = (span) => {
  if (span.kind === 'none') return '기간: 질문에 없음 — 지금 기준으로 답하고, 기준일을 밝힌다.';
  if (span.kind === 'future') return `기간: 앞으로(${span.label}, ${span.from}~${span.to}) — 아직 오지 않은 날의 가격은 없다. 일정(macro의 week)과 조건부 시나리오로 답한다.`;
  if (span.kind === 'current') return `기간: 지금(${span.from}) — 직전 확정 종가와 장중 값을 구분해 쓴다.`;
  if (span.kind === 'running') return `기간: ${span.label}(${span.from}~${span.ahead}), 오늘은 ${span.to} — 지난 날의 가격은 price_history에 from="${span.from}", to="${span.to}"로, 남은 날은 일정(macro의 week)으로 읽는다.`;
  return `기간: 과거 구간 ${span.label}(${span.from}~${span.to}) — 이 구간의 가격은 price_history에 from="${span.from}", to="${span.to}"로 읽는다. 지금 값과 섞지 않는다.`;
};

/**
 * @param {{ query: string, plan?: object|null, tickers?: string[], prior?: string[], label?: (symbol: string) => string, now?: number }} input
 * `tickers` are the companies and funds the chat resolved (its `source` says whether they were carried from the
 * previous turn), `prior` the previous turn's subjects of every kind.
 * @returns {{ companies: string[], instruments: object[], carried: string[], context: string[], subjects: string[], span: object, needs: string[][], marketWide: boolean, sector: boolean, text: string }}
 */
export function questionFrame({ query = '', plan = null, tickers = [], prior = [], label = (symbol) => symbol, now = Date.now() } = {}) {
  const text = String(query ?? '');
  const intent = plan?.intent || null;
  const intents = (intent?.intents || []).filter((name) => NEEDS[name]);
  const span = questionSpan(text, now);
  const instruments = questionInstruments(text, plan);
  // The resolver marks companies it took from the previous turn (source 'followup'): they are carried, not named here.
  const followup = tickers?.source === 'followup';
  const resolved = (Array.isArray(tickers) ? [...tickers] : []).filter((symbol) => !marketInstrument(symbol)).slice(0, SUBJECT_LIMIT);
  const companies = followup ? [] : resolved;
  const sector = intents.includes('SECTOR_ANALYSIS');
  const subjects = [...companies, ...instruments.map((item) => item.symbol)];
  const before = (Array.isArray(prior) ? prior : []).filter((symbol) => !subjects.includes(symbol)).slice(0, SUBJECT_LIMIT);
  // A question with no subject of its own continues the previous turn's (companies and instruments alike) under the
  // resolver's own rule; a market-wide, sector, screening or concept question starts a subject of its own.
  const continues = !subjects.length && (followup || continuesSubject(text, intent, { hasPeriod: span.kind !== 'none' }));
  const carried = continues ? (before.length ? before : resolved) : [];
  const marketWide = !subjects.length && !carried.length && !sector && intents.some((name) => MARKET_WIDE_INTENTS.has(name));
  // A market-wide or sector question after a named subject may be asking what it means for that subject.
  const context = !subjects.length && !carried.length && (sector || marketWide) ? before : [];
  const named = (symbol) => { const item = marketInstrument(symbol); const name = item ? item.label : label(symbol); return name && name !== symbol ? `${name}(${symbol})` : symbol; };

  const about = [...subjects, ...carried];
  const hasCompany = about.some((symbol) => !marketInstrument(symbol));
  const hasInstrument = about.some((symbol) => marketInstrument(symbol));
  const needs = [];
  const add = (need) => { if (need && !needs.includes(need) && needs.length < NEED_LIMIT) needs.push(need); };
  // A company-only need on a question with no company is the instrument's need, or none ("오늘 시장 어때?").
  for (const name of intents) add(COMPANY_ONLY.has(name) && !hasCompany ? (hasInstrument ? INSTRUMENT_NEED : null) : NEEDS[name]);
  if (hasInstrument) add(INSTRUMENT_NEED);
  if (intent?.actionRequested) add(NEEDS.PORTFOLIO_ACTION);
  if (span.kind === 'past' || span.kind === 'running') add(PERIOD_NEED);
  if (span.kind === 'future' || span.kind === 'running') add(AHEAD_NEED);
  if (!needs.length && hasCompany) add(NEEDS.ENTITY_ANALYSIS);

  const lines = ['【질문 읽기 — 앱이 질문의 구조에서 읽은 것. 질문 원문과 다르면 원문을 따른다】'];
  const parts = [];
  if (companies.length) parts.push(`기업·펀드 ${companies.map(named).join(', ')}`);
  if (instruments.length) parts.push(instruments.map((item) => `${INSTRUMENT_KINDS[item.kind]} ${item.label}(${item.symbol})`).join(', '));
  if (sector) parts.push('섹터·테마(이름은 질문 원문)');
  if (marketWide) parts.push('시장 전체');
  if (carried.length) lines.push(`대상: 이번 질문에는 없다. 앞 질문의 대상 ${carried.map(named).join(', ')}을(를) 이어서 묻는 것으로 읽는다. 질문이 다른 대상을 묻는 것이 분명하면 잇지 않는다.`);
  else lines.push(`대상: ${parts.length ? parts.join(' · ') : '특정되지 않음 — 대화 흐름에서 대상을 찾고, 없으면 시장 전체나 개념 질문으로 읽는다'}`);
  if (context.length) lines.push(`앞 질문의 대상: ${context.map(named).join(', ')} — 이번 질문이 그 대상에 미치는 영향을 묻는 흐름이면 그 대상과 연결해 답한다.`);
  if (hasInstrument) lines.push('지수·금리·환율·원자재·코인은 괄호 안 기호로 요청한다.');
  lines.push(spanLine(span));
  if (needs.length) {
    lines.push(needs.length > 1 ? '묻는 것과 필요한 자료(여러 가지가 겹친 질문이니 모두 답한다):' : '묻는 것과 필요한 자료:');
    for (const [ask, how] of needs) lines.push(`- ${ask} → ${how}`);
  }
  lines.push('답하기 전에 독자가 이 답으로 무엇을 알거나 결정하려는지 한 문장으로 정하고, 그 결정에 필요한 사실이 아래 자료와 도구 결과로 모두 채워졌는지 확인한다. 대상이 여럿이면 대상마다, 축이 여럿이면(가격·실적·수급·매크로) 축마다 따로 확인한 뒤 서로 어떻게 이어지는지를 답의 중심에 둔다.');
  return { companies, instruments, carried, context, subjects, span, needs, marketWide, sector, text: `\n${lines.join('\n')}\n` };
}

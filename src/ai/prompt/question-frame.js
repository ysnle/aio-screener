// What the app read in a question, handed to the model as one short block: who or what it is about (companies and
// funds, market instruments, a sector or theme, the whole market), the stretch of time as dates, what is being asked,
// and which data answers each part. The block is built from the question's structure, not from a list of known
// questions, so the same reading applies to any listed symbol, any registered instrument and any period. The question
// itself stays the authority: the block says so, and a wrong reading costs one line.
import { continuesSubject, resolveChatTickers } from '../entity/chat-tickers.js';
import { questionSpan } from '../time/question-span.js';
import { personalQuestion } from '../context/personal-turn.js';
import { INSTRUMENT_KINDS, marketInstrument } from '../../domain/instruments/market-instruments.js';
import { answerShapeOf, compositionBlock } from '../../domain/ai/answer-shapes.js';

// What each kind of question needs, in the order an analyst would look. Tool names are for the request, never for the answer.
const NEEDS = Object.freeze({
  MARKET_STATUS: ['시장이 지금 어떤 상태인가', '아래 화면 판정과 오늘의 시장 판독을 먼저 쓰고, 축별 판독(macro의 readings)과 빠진 축(금리·환율·수급·섹터)은 macro와 money_flow로 채운다'],
  MARKET_CAUSAL: ['왜 그렇게 움직였는가', '움직인 날과 폭을 price_history로 확인하고, 같은 날 헤드라인(news)과 지수·금리·환율의 같은 날 움직임을 나란히 본다. 원인은 후보로 말하고 시장 전체 요인과 대상 고유 요인을 나눈다'],
  OUTLOOK: ['앞으로 어떻게 될 수 있는가', '현재 수준과 추세(technicals), 다가오는 일정(macro의 week), 같은 상태의 과거 기록(scenario_record)으로 시나리오를 세운다'],
  SECTOR_ANALYSIS: ['섹터·테마가 어떤가', 'money_flow의 overview로 단계와 강약을, theme으로 구성 종목을 읽고 대표 종목은 screen에 symbols로 확인한다'],
  ENTITY_ANALYSIS: ['이 기업·펀드가 어떤가', 'trend의 연결 블록(움직임·원인 후보·실적·테마 단계)을 뼈대로, screen에 symbols로 지정한 행(가격·수익률·밸류에이션), fundamentals, company_story, consensus를 함께 요청한다'],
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
// time=now × a level ("지금 몇", "지금 가격"): the latest quote the screens show, not a close called "지금".
const NOW_NEED = ['지금 얼마인가', '종목은 trend, 지수·금리·환율·원자재·코인은 price_history(최근 거래일)가 돌려주는 "지금 시세" 줄(프리마켓·장중·시간외·서울 장중·24시간 거래와 관측 시각)을 완료된 종가 옆에 쓴다. 지금 시세가 없다고 나오면 직전 종가와 날짜를 말하고 웹에서 가격을 찾지 않는다'];
// intent=earnings reaction × a company: the report the 재무 공시 and 브리핑 screens print.
const EARNINGS_NEED = ['실적 발표가 어땠고 주가가 어떻게 반응했나', 'consensus로 최근 실적 발표(매출·EPS 실제와 발표 전 예상, 가이던스, 발표 후 주가 반응과 그 시각)를 먼저 읽는다. 웹 검색은 그 자료에 없는 원인 기사에만 쓴다'];
// subject=sector or theme × no market named: both markets, the US first.
const THEME_MARKET_NEED = ['어느 시장의 섹터·테마인가', '질문이 시장을 말하지 않았다. money_flow를 market ALL로 읽어 미국 테마를 먼저, 한국 테마는 "한국"이라고 밝혀 뒤에 쓰고, 날짜는 각 시장 줄의 종가일을 쓴다'];
// subject=a market's day ("어제 미국장", "오늘 한국장") × no instrument named: the screens' headline indexes.
const MARKET_DAY_NEED = ['각 시장의 그날이 어땠는가', '아래 "화면 머리 지수" 줄의 지수·값(미국은 반도체(SOX)·나스닥 100·S&P 500, 한국은 코스피)으로 시장마다 자기 종가 날짜를 붙여 답하고, 원인은 시장 흐름 블록과 news로, 다음에 볼 일정은 macro의 week로 읽는다. 다른 지수는 덧붙일 때만 이름을 밝힌다'];
// intent=cause × a company × one day: the stock's own last-session move first.
const STOCK_DAY_NEED = ['그 종목이 그날 얼마나 움직였는가', 'trend의 연결 블록(직전 거래일 움직임과 날짜, 같은 날 테마·지수 대비, 연결된 헤드라인)을 먼저 쓰고, 헤드라인이 없으면 원인 후보를 news로 찾는다'];
const MARKET_DAY_WORDS = /미국장|한국장|미장|국장|뉴욕장|증시|장\s*마감|시황/;
const MARKET_WORDS = /시장|지수/;
// intent=earnings × the whole market: the index earnings line and the week's reports, then a company by consensus.
const MARKET_EARNINGS_NEED = ['시장 전체의 실적이 어땠는가', '아래 시장 이야기의 이익(지수 이익) 줄과 macro의 week(주요 실적 일정)를 읽고, 종목 하나는 consensus로 내려간다'];
const NOW_LEVEL = /몇|얼마|가격|시세|호가|레벨|수준|환율|금리/;
// A named subject asked by its price levels ("SPY 200일선 위야?") is a technical question whatever its classified kind; a
// condition on stocks with no subject ("RSI 30 이하인 종목 보여줘") is a screen.
const LEVEL_WORDS = /이동\s*평균|\d+\s*일\s*(?:선|이동)|지지선|저항선|지지·저항|\bRSI\b|\bMACD\b|골든\s*크로스|데드\s*크로스|볼린저/i;
const SCREEN_ASK = /(?:이하|이상|미만|초과|넘는|이내)인?\s*(?:[가-힣A-Za-z0-9&]+\s*){0,2}(?:종목|주식|주|회사|기업|거|것)|(?:종목|주식)\s*(?:을|를|좀|몇\s*개)?\s*(?:찾|골라|추려|뽑)|[가-힣]+인\s*(?:종목|주식)\s*(?:있|뭐|알려|보여)/;
const CONCEPT_ASK = /(?:가|이)\s*뭐(?:야|고|예요|에요)|(?:이|란)\s*무엇|뜻이?\s*뭐|무슨\s*뜻|뭘\s*뜻|개념/;
const UNIVERSE_WORDS = /(?:S&P\s*500|나스닥\s*100|코스피|코스닥|다우)\s*(?:종목|구성|편입)/i;
const EARNINGS_WORDS = /실적|어닝|발표|가이던스|\bEPS\b|매출|\bearnings\b/i;
const KOREA_WORDS = /한국|국내|코스피|코스닥|\bkospi\b|\bkosdaq\b/i;
const US_WORDS = /미국|미장|나스닥|s&p|에스앤피|다우|뉴욕/i;
// The market's earnings need a report word proper: "CPI 발표 언제야?" and "다음 주 발표 일정" ask a schedule, not index earnings.
const FIGURE_ASK = /얼마|몇\s*(?:배|%|퍼센트|억|조|달러|원)?|규모|수치/;
const MARKET_EARNINGS_WORDS =/실적|어닝|가이던스|\bEPS\b|\bearnings\b/i;
// Where the money goes between groups ("소프트웨어 왜 빠져", "SaaS", "돈이 어디로 가"): the flow block's rotation lines first.
const ROTATION_WORDS = /\bSaaS\b|아포칼립스|순환매|로테이션|(?:소프트웨어|사이버\s*보안|보안주)\S{0,4}\s*(?:왜|빠|하락|약세|떨어|급락|강세|버티)|(?:돈|자금|수급)\S{0,3}\s*(?:어디|어느|몰|빠져|쏠|이동)|어디로\s*(?:돈|자금)/i;
const ROTATION_NEED = ['어느 묶음의 주가가 앞서고 어느 묶음이 뒤처졌나', '아래 시장 흐름 블록의 "강약 순위" 묶음 줄(가격 중앙값이며 자금 흐름이 아니다. 반도체·AI 인프라·사이버보안·엔터프라이즈 SaaS·그 밖 소프트웨어 묶음의 기간별 중앙값, 기준 대비, 종목 수, 상태어)을 먼저 쓰고, 묶음 구성 종목은 money_flow의 theme으로 확인한다. 원인은 그 블록이 근거를 댄 것만 후보로 쓰고, 근거가 없으면 원인 없이 엇갈림만 말한다'];
const COMPANY_ONLY = new Set(['ENTITY_ANALYSIS', 'ENTITY_FACT']);
// A judgement asked of the reader's own holdings ("어때", "팔아야", "점검"): 대응 판단; otherwise the holdings' facts.
const HOLDINGS_JUDGE = /어때|어떤가|괜찮|점검|진단|팔아|팔까|살까|사도|더\s*살|정리|줄일|늘릴|대응|위험|리스크|비중|쏠림|들고\s*가|버틸|손절|익절|매도|매수|추가\s*매수|교체/;
const HOLDINGS_NEED = ['보유·관심 종목이 각각 어떤 상태인가', '동의된 보유 종목 블록의 종목마다 trend(종가와 날짜, 등락, 실적, 다음 일정)와 consensus(발표일)를 읽어 한 줄씩 답하고, 목록에 없는 종목은 사용자의 것으로 말하지 않는다'];

const MARKET_WIDE_INTENTS = new Set(['MARKET_STATUS', 'MACRO_ANALYSIS', 'FX_ANALYSIS']);
const SUBJECT_LIMIT = 5;
const NEED_LIMIT = 5;

/** The market instruments a question names (index, rate, currency, commodity, coin), through the one question resolver. */
export function questionInstruments(query, plan = null) {
  return [...resolveChatTickers({ query, questionPlan: plan })].map((symbol) => marketInstrument(symbol)).filter(Boolean).slice(0, SUBJECT_LIMIT);
}

const spanLine = (span) => {
  if (span.kind === 'none') return '기간: 질문에 없음 — 지금 기준으로 답하고, 기준일을 밝힌다.';
  if (span.kind === 'invalid') return `기간: 질문의 날짜 ${span.label}는 달력에 없는 날이다 — 그 날의 가격을 지어내지 말고, 없는 날짜라고 짧게 말한 뒤 가까운 날을 물을지 확인한다.`;
  if (span.kind === 'future') return `기간: 앞으로(${span.label}, ${span.from}~${span.to}) — 아직 오지 않은 날의 가격은 없다. 일정(macro의 week, from="${span.from}", to="${span.to}")과 조건부 시나리오로 답한다.`;
  if (span.kind === 'current') return `기간: 지금(${span.from}) — 직전 확정 종가와 장중 값을 구분해 쓴다.`;
  if (span.kind === 'running') return `기간: ${span.label}(${span.from}~${span.ahead}), 오늘은 ${span.to} — 지난 날의 가격은 price_history에 from="${span.from}", to="${span.to}"로, 남은 날은 일정(macro의 week, from="${span.to}", to="${span.ahead}")으로 읽는다.`;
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
  // Structural needs first: they are what the question's own shape asks, whatever its classified kind.
  const structural = new Set();
  const addStructural = (id, need) => { structural.add(id); add(need); };
  if (span.kind === 'current' && NOW_LEVEL.test(text) && (hasCompany || hasInstrument)) addStructural('now', NOW_NEED);
  if (hasCompany && EARNINGS_WORDS.test(text)) addStructural('earnings', EARNINGS_NEED);
  // A figure asked ("매출 얼마야?") rather than how a report went: the answer shape stays a figure (answer-shapes.js).
  if (hasCompany && FIGURE_ASK.test(text)) structural.add('figure');
  if (sector && !hasCompany && !KOREA_WORDS.test(text) && !US_WORDS.test(text)) addStructural('themeMarket', THEME_MARKET_NEED);
  const oneDay = span.kind === 'current' || (span.kind === 'past' && span.from === span.to);
  // Round 8: the reader's own holdings or watchlist with no subject named (personal-turn.js personalQuestion, the chat's
  // consent gate) is a portfolio question, not a market day: a judgement asked is 대응 판단, else each holding's facts.
  // Without consent or holdings the gate asks or says so; the frame only decides the layout.
  const holdings = !about.length && personalQuestion(text);
  if (holdings) {
    const judge = !!intent?.actionRequested || HOLDINGS_JUDGE.test(text);
    addStructural('holdings', judge ? NEEDS.PORTFOLIO_ACTION : HOLDINGS_NEED);
    if (judge) structural.add('holdingsJudge');
  }
  if (!holdings && !hasCompany && ROTATION_WORDS.test(text)) addStructural('rotation', ROTATION_NEED);
  // "오늘 시장 어땠어?" and "어제 시장 왜 빠졌어?" are a market's day too: the market named on one day.
  if (!holdings && !about.length && !sector && (MARKET_DAY_WORDS.test(text) || (MARKET_WORDS.test(text) && (NOW_LEVEL.test(text) || oneDay)))) addStructural('marketDay', MARKET_DAY_NEED);
  if (!holdings && !about.length && !sector && MARKET_EARNINGS_WORDS.test(text)) addStructural('marketEarnings', MARKET_EARNINGS_NEED);
  if (hasCompany && oneDay && intents.includes('MARKET_CAUSAL')) addStructural('stockDay', STOCK_DAY_NEED);
  if (about.length && LEVEL_WORDS.test(text) && !intents.includes('TECHNICAL_ANALYSIS')) addStructural('technical', NEEDS.TECHNICAL_ANALYSIS);
  if (!about.length && CONCEPT_ASK.test(text)) { structural.add('concept'); if (!intents.includes('EDUCATION')) add(NEEDS.EDUCATION); }
  // An index named as the universe ("S&P 500 종목", "코스피 종목") does not make the question about that index.
  if (!hasCompany && !sector && (!hasInstrument || UNIVERSE_WORDS.test(text)) && SCREEN_ASK.test(text)) {
    structural.add('screening');
    if (!intents.includes('SCREENING')) add(NEEDS.SCREENING);
  }
  // A company-only need on a question with no company is the instrument's need, or none ("오늘 시장 어때?").
  // "알려줘" is a request verb: on a question that names a period it asks for those dated facts, not a concept ("다음 주
  // 발표 일정 알려줘" carried 개념이 무엇인가). A concept ask (CONCEPT_ASK) or an undated question keeps the need.
  const requestOnly = span.kind !== 'none' && !structural.has('concept') && !CONCEPT_ASK.test(text);
  // A holdings question's ask is the holdings one above; the classifier's PORTFOLIO_ACTION is not a judgement by itself.
  for (const name of intents) {
    if ((name === 'EDUCATION' && requestOnly) || (holdings && name === 'PORTFOLIO_ACTION')) continue;
    add(COMPANY_ONLY.has(name) && !hasCompany ? (hasInstrument ? INSTRUMENT_NEED : null) : NEEDS[name]);
  }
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
  // The answer's layout (answer-shapes.js): one shape from the same structural reading, its sections in order.
  const shapeIntents = [...intents, ...(structural.has('technical') ? ['TECHNICAL_ANALYSIS'] : []), ...(structural.has('screening') ? ['SCREENING'] : [])];
  const shape = answerShapeOf({ intents: shapeIntents, companies: about.filter((symbol) => !marketInstrument(symbol)).length, instruments: about.filter((symbol) => marketInstrument(symbol)).length,
    instrumentKinds: about.map((symbol) => marketInstrument(symbol)?.kind).filter(Boolean), sector, marketWide, span, actionRequested: !!intent?.actionRequested, structural });
  const composition = compositionBlock(shape, { subjects: about.length });
  if (composition) lines.push(composition);
  return { companies, instruments, carried, context, subjects, span, needs, marketWide, sector, shape, structural, text: `\n${lines.join('\n')}\n` };
}

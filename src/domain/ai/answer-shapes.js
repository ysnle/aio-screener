// The chat answer's layouts, one per question shape, as a screen has one layout per question it answers. The question
// frame (src/ai/prompt/question-frame.js) picks exactly one shape from the question's structure; the shape gives the
// prompt its "답의 구성" block (the ordered sections and what each must carry), the depth rules that apply, the length
// range, which app-drawn figure fits, which screens show the same facts, and the follow-up questions. The model writes
// the text; everything else here is deterministic and rendered by the app around it (src/ui/chat/answer-chrome.js).
// Loaded with the chat, never at boot.

/** The kinds of fact a section is made of, and the plain words the prompt uses for them. */
export const FACT_KINDS = Object.freeze({
  move: '움직인 폭과 날짜',
  cause: '원인 후보(같은 날 헤드라인·촉매)',
  context: '같은 날 지수·테마의 움직임',
  flow: '시장 흐름(주도주·시장 전체·금리·신용·한국)',
  earnings: '실적 발표와 주가 반응',
  revisions: '이익 추정치의 방향',
  valuation: '밸류에이션',
  filings: '공시 재무',
  business: '사업 구조',
  level: '가격 수준(이동평균·고점·저점)',
  schedule: '날짜가 붙은 일정',
  stage: '테마 단계와 그 기간',
  members: '테마 구성 종목',
  macro: '매크로 발표 수치',
  record: '과거 빈도 기록',
  quote: '지금 시세',
  rows: '조건 검색 결과',
  concept: '개념 자료'
});

/** Which fact kinds each data tool returns (src/ai/tools/*): the check that every section can be filled reads this. */
export const TOOL_FACTS = Object.freeze({
  price_history: ['move', 'quote', 'level'],
  technicals: ['level', 'move'],
  // trend carries the 연결 block (src/ai/context/stock-connections.js): the session move against its theme and index,
  // the headline on it, the report line, the earnings outlook, the next report and the themes with their stage.
  trend: ['move', 'quote', 'level', 'context', 'cause', 'earnings', 'revisions', 'schedule', 'stage'],
  fundamentals: ['filings'],
  company_story: ['business'],
  consensus: ['earnings', 'revisions', 'valuation', 'schedule'],
  screen: ['rows', 'valuation', 'move'],
  money_flow: ['stage', 'members', 'move', 'revisions', 'earnings'],
  macro: ['macro', 'schedule', 'flow', 'cause', 'context'],
  scenario_record: ['record'],
  news: ['cause'],
  reference: ['concept']
});
export const TOOL_NAMES = Object.freeze(Object.keys(TOOL_FACTS));

/** What the prompt itself carries every turn: the 흐름 block (src/ai/context/market-flow.js) and the named stocks' rows. */
export function promptFacts({ companies = 0 } = {}) {
  return ['flow', 'cause', 'context', ...(companies ? ['move', 'valuation'] : [])];
}

// The common spine; each shape keeps the sections that apply, in this order.
const S = Object.freeze({
  lead: { id: 'lead', title: '결론', carries: '질문에 대한 답 2문장', facts: [] },
  what: { id: 'what', title: '무슨 일이 있었나', carries: '사실과 날짜, 시장마다 자기 종가일', facts: ['move', 'flow', 'earnings'] },
  why: { id: 'why', title: '왜', carries: '원인 후보와 그 근거의 연결', facts: ['cause', 'context', 'flow'] },
  priced: { id: 'priced', title: '가격에 반영된 것', carries: '이미 반영된 것과 아직 열려 있는 것', facts: ['revisions', 'flow', 'valuation', 'stage', 'record'] },
  watch: { id: 'watch', title: '앞으로 볼 것', carries: '일정은 한국 시간과 날짜, 수준은 값', facts: ['schedule', 'level'] },
  change: { id: 'change', title: '판단이 바뀌는 조건', carries: '가격 수준이나 날짜가 붙은 사건', facts: ['level', 'schedule', 'flow'] }
});
const sec = (base, over = {}) => Object.freeze({ ...base, ...over });

const SPINE = ['lead', 'what', 'why', 'priced', 'watch', 'change'];
const spine = (ids = SPINE, over = {}) => ids.map((id) => sec(S[id], over[id] || {}));

/** Depth rules (D4): one line each, chosen per shape. */
export const DEPTH_RULES = Object.freeze({
  connect: '수치를 늘어놓지 말고 수치마다 그것이 질문에 무슨 뜻인지 바로 잇는다.',
  priced: '자료가 받쳐 주면 가격에 이미 반영된 것과 아직 열려 있는 것을 나눠 말한다.',
  chain: '원인은 연결·흐름 블록의 사슬을 따라 쓰고 "후보"라고 부른다.',
  picks: '종목을 고른 이유는 가격 외에 실적·추정치·테마 단계 중 다른 근거 하나 이상과 함께 대고, 없으면 어떤 근거가 빠졌는지 밝힌다.',
  change: '판단이 바뀌는 조건은 가격 수준이나 날짜가 붙은 사건으로 쓴다.',
  close: '일반적인 면책 문장으로 끝내지 않는다.',
  jargon: '전문 용어는 처음 쓸 때 짧은 구절로 뜻을 풀어 쓴다.'
});

/**
 * The shapes. `visuals`: the app figures that fit (answer-visual-choice.js kinds), at most one drawn; `links`: screen
 * targets by subject kind (SCREEN_TARGETS); `followUps`: templates, {name} is the first subject's name.
 */
export const ANSWER_SHAPES = Object.freeze({
  'market-day': { label: '시장의 하루', sections: spine(SPINE, { what: { carries: '지수별 움직임, 미국·한국 각자 종가일' }, why: { carries: '흐름 블록의 원인 사슬(주도주 → 시장 전체 → 금리·신용·환율 → 한국)' } }),
    length: [600, 1400], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: [], links: { market: ['signal', 'briefing', 'schedule'] },
    followUps: ['이번 주에 판단을 바꿀 일정은?', '주도주와 시장 전체가 갈린 이유는?', '한국장은 미국과 어떻게 이어졌어?'] },
  rotation: { label: '자금 쏠림', sections: [sec(S.lead, { carries: '어느 묶음이 앞서고 어느 묶음이 뒤처졌는지 2문장, 상태어는 흐름 블록 그대로' }),
    sec(S.what, { title: '기간별 강약', carries: '흐름 블록의 자금 쏠림 줄: 하루·5거래일·20거래일·저점 뒤 묶음 중앙값과 기준 대비, 묶음 종목 수와 날짜', facts: ['flow'] }),
    sec(S.why, { title: '왜(후보)', carries: '흐름 블록이 근거를 댄 원인만 후보로, 근거가 없으면 원인 없이 엇갈림만', facts: ['cause', 'flow'] }),
    sec(S.change, { carries: '엇갈림이 풀리거나 굳어지는 조건: 묶음 간 격차, 다가오는 실적 일정', facts: ['schedule', 'flow', 'level'] })],
    length: [500, 1300], depth: ['connect', 'chain', 'change', 'close', 'jargon'], visuals: ['themes'], links: { market: ['signal', 'themes'], sector: ['theme', 'themes'] },
    followUps: ['사이버보안은 왜 다른 소프트웨어와 다르게 움직여?', '반도체 쏠림이 꺾이는 신호는?', '엔터프라이즈 SaaS 중 덜 빠진 종목은?'] },
  'market-causal': { label: '시장이 움직인 이유', sections: spine(['lead', 'what', 'why', 'priced', 'change'], { why: { carries: '흐름 블록의 원인 사슬, 시장 전체 요인과 개별 요인을 나눠서' } }),
    length: [600, 1400], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: [], links: { market: ['signal', 'briefing'], instrument: ['instrument'] },
    followUps: ['이 흐름이 이어질 조건은?', '이번 주에 볼 일정은?', '어느 테마가 이 흐름을 이끌었어?'] },
  outlook: { label: '앞으로의 시나리오', sections: [sec(S.lead), sec(S.what, { title: '지금 위치', carries: '한 줄, 근거 수치와 날짜' }), sec(S.why, { title: '시나리오', carries: '2~3개, 각자 인과 사슬과 가능성의 근거(과거 빈도·시장 가격)' }), sec(S.priced), sec(S.watch), sec(S.change)],
    length: [800, 2000], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: ['crossroads', 'themes', 'price'], links: { market: ['signal', 'schedule'], company: ['stock', 'chart'], instrument: ['instrument'], sector: ['theme'] },
    followUps: ['가장 무게가 실린 시나리오의 근거는?', '그 시나리오가 틀렸다는 신호는?', '다음 발표 일정은 언제야?'] },
  'company-analysis': { label: '종목 분석', sections: spine(SPINE, { what: { carries: '직전 거래일 움직임과 날짜, 같은 날 지수·테마와 비교' }, why: { carries: '연결 블록의 원인 후보(헤드라인·실적·테마)' }, priced: { carries: '추정치 방향과 밸류에이션으로 본 반영 정도' } }),
    length: [700, 1600], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: ['price', 'fundamentals'], links: { company: ['stock', 'filings', 'chart', 'theme'] },
    followUps: ['{name} 다음 실적에서 볼 것은?', '{name} 차트에서 지지·저항은?', '{name} 동종 기업과 비교하면?'] },
  'company-fact': { label: '수치 확인', sections: [sec(S.lead, { carries: '수치와 기준일로 바로 답(2~3문장)' }), sec(S.what, { title: '뜻', carries: '그 수치가 무엇을 말하는지 한 문장', facts: ['move', 'valuation', 'filings', 'earnings'] })],
    length: [150, 500], depth: ['connect', 'jargon'], visuals: ['fundamentals'], links: { company: ['stock', 'filings'] },
    followUps: ['{name} 동종 기업과 비교하면?', '{name} 최근 실적은 어땠어?', '{name} 지금 주가 흐름은?'] },
  'earnings-reaction': { label: '실적 발표와 주가 반응', sections: spine(SPINE, { what: { carries: '발표일, 매출·EPS 실제와 예상, 가이던스, 발표 후 주가 반응과 그 시각', facts: ['earnings'] }, why: { carries: '반응의 원인 후보(가이던스·부문 수치·같은 날 시장)' }, priced: { carries: '추정치 방향과 반응 폭으로 본 반영 정도' }, watch: { carries: '다음 실적일과 가격 수준' } }),
    length: [600, 1400], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: ['fundamentals'], links: { company: ['filings', 'stock', 'chart'] },
    followUps: ['{name} 동종 기업과 비교하면?', '{name} 다음 분기 가이던스는 어땠어?', '{name} 지금 가격대에서 볼 지지·저항은?'] },
  comparison: { label: '비교', sections: [sec(S.lead, { carries: '무엇을 기준으로 견줬고 어느 쪽이 어떤지 2문장' }), sec(S.what, { title: '비교 표', carries: '같은 기준일·같은 항목의 markdown 표(열 5개 이하), 한쪽에만 있는 항목은 없다고', facts: ['move', 'valuation', 'earnings', 'revisions'] }), sec(S.why, { title: '차이의 이유', facts: ['earnings', 'revisions', 'stage', 'cause'] }), sec(S.change, { title: '상황별로 맞는 쪽과 틀릴 조건' })],
    length: [700, 1800], depth: ['connect', 'picks', 'change', 'close', 'jargon'], visuals: ['relative'], links: { company: ['stock'] },
    followUps: ['둘 중 실적 전망이 더 좋은 쪽은?', '각자 다음 실적일은 언제야?', '같은 테마의 다른 종목은?'] },
  theme: { label: '테마·섹터', sections: [sec(S.lead), sec(S.what, { title: '단계와 기간', carries: '테마마다 단계와 언제부터인지, 미국 먼저 한국 뒤, 각자 종가일', facts: ['stage'] }), sec(S.why, { title: '이끄는 종목과 이유', carries: '구성 종목을 수익률 하나가 아니라 추정치·실적·단계로 골라 이유와 함께', facts: ['members', 'revisions', 'earnings'] }), sec(S.priced), sec(S.change, { title: '단계가 바뀌는 조건', facts: ['stage', 'level', 'schedule'] })],
    length: [700, 1600], depth: ['connect', 'picks', 'priced', 'change', 'close', 'jargon'], visuals: ['themes'], links: { sector: ['theme', 'themes'] },
    followUps: ['이 테마에서 실적이 받쳐 주는 종목은?', '한국에서 같은 흐름의 테마는?', '이 테마의 단계가 꺾이는 신호는?'] },
  screening: { label: '조건 검색', sections: [sec(S.lead, { carries: '조건과 결과 수' }), sec(S.what, { title: '후보', carries: '돌려받은 목록 안에서만, 후보마다 뽑힌 이유와 약점', facts: ['rows'] }), sec(S.change, { title: '조건을 바꾸면', carries: '결과가 적거나 많을 때 바꿀 조건', facts: ['rows'] })],
    length: [500, 1500], depth: ['connect', 'picks', 'close', 'jargon'], visuals: [], links: { any: ['screener'] },
    followUps: ['이 후보들의 실적 전망은?', '조건을 조금 넓히면?', '이 중 차트가 좋은 종목은?'] },
  technical: { label: '가격 수준과 추세', sections: [sec(S.lead), sec(S.what, { title: '지금 위치', carries: '종가와 날짜, 이동평균·고점·저점 대비', facts: ['level'] }), sec(S.why, { title: '추세의 뜻', facts: ['level', 'move', 'context'] }), sec(S.change, { title: '전환 조건', carries: '돌파·이탈 가격', facts: ['level'] })],
    length: [500, 1200], depth: ['connect', 'change', 'close', 'jargon'], visuals: ['price'], links: { company: ['chart', 'stock'], instrument: ['instrument'] },
    followUps: ['{name} 이 수준이 깨지면 다음 지지는?', '{name} 실적 일정이 차트에 영향 줄까?', '{name} 같은 테마 종목과 비교하면?'] },
  instrument: { label: '지수·자산 흐름', sections: spine(SPINE, { what: { title: '지금 위치', carries: '수준과 기간 변화, 기준일', facts: ['move', 'level'] }, why: { carries: '같은 기간 주도주·금리·달러·헤드라인에서 찾은 원인 후보', facts: ['cause', 'context', 'flow', 'macro'] } }),
    length: [600, 1400], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: ['price'], links: { instrument: ['instrument'], any: ['signal'] },
    followUps: ['{name} 이 흐름이 바뀌는 조건은?', '{name} 다음에 볼 일정은?', '{name} 과거 비슷한 구간에서는 어땠어?'] },
  'macro-fx': { label: '매크로·환율', sections: spine(['lead', 'what', 'why', 'priced', 'watch', 'change'], { what: { carries: '수준과 기간 변화, 기준일', facts: ['macro', 'move', 'flow'] }, why: { carries: '금리 차·달러·수급 등 전달 경로', facts: ['macro', 'flow', 'cause'] }, watch: { carries: '다음 발표일(한국 시간)과 수준' } }),
    length: [600, 1400], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: [], links: { instrument: ['instrument'], market: ['macro', 'fxbond'] },
    followUps: ['다음 발표에서 무엇이 바뀌면 흐름이 달라져?', '이게 주식시장에는 어떻게 이어져?', '한국 시장에는 어떤 영향이야?'] },
  schedule: { label: '다가오는 일정', sections: [sec(S.lead), sec(S.watch, { title: '일정', carries: '날짜와 한국 시간 순서로, 각 일정이 왜 중요한지', facts: ['schedule'] }), sec(S.change, { title: '결과별로 달라지는 것', facts: ['schedule', 'flow'] })],
    length: [400, 1200], depth: ['connect', 'change', 'close', 'jargon'], visuals: [], links: { any: ['schedule', 'briefing'], company: ['stock'] },
    followUps: ['가장 중요한 일정 하나만 고르면?', '그 발표 결과에 따라 무엇이 달라져?', '이번 주 실적 발표 종목은?'] },
  // Round 8: the reader's own holdings or watchlist asked for facts ("보유 종목 실적 언제야", "내 종목 오늘 어땠어"): each
  // holding's facts from the consented portfolio block, no judgement section.
  holdings: { label: '보유 종목 현황', sections: [sec(S.lead, { carries: '물은 것에 대한 답을 보유·관심 종목 전체로 2문장' }), sec(S.what, { title: '종목별', carries: '종목마다 종가와 날짜, 등락, 다음 일정을 한 줄씩', facts: ['move', 'earnings', 'schedule'] }), sec(S.watch, { title: '앞으로 볼 것', facts: ['schedule'] })],
    length: [300, 1200], depth: ['connect', 'close', 'jargon'], visuals: [], links: { any: ['portfolio'] },
    followUps: ['보유 종목 중 이번 주 실적 발표가 있는 건?', '보유 종목 비중이 한쪽에 쏠려 있어?', '보유 종목 중 가장 약한 건?'] },
  'portfolio-action': { label: '대응 판단', sections: [sec(S.lead, { carries: '지금이 어떤 구간인지 판단 2문장(지시 아님)' }), sec(S.what, { title: '지금 위치', facts: ['move', 'level', 'flow'] }), sec(S.why, { title: '근거와 시나리오', carries: '근거가 기우는 쪽과 그 근거의 종류, 시나리오별 이익·손실 폭', facts: ['cause', 'earnings', 'revisions', 'record', 'flow'] }), sec(S.priced), sec(S.watch), sec(S.change, { title: '판단을 버릴 신호' })],
    length: [800, 2000], depth: ['connect', 'chain', 'priced', 'change', 'close', 'jargon'], visuals: ['price'], links: { company: ['stock', 'chart'], any: ['portfolio'] },
    followUps: ['{name} 분할로 접근한다면 어떤 조건을 볼까?', '{name} 틀렸을 때 과거 하락 폭은?', '{name} 다음 일정은?'] },
  education: { label: '개념', sections: [sec(S.lead, { title: '한 줄 정의', carries: '쉬운 말로' }), sec(S.why, { title: '작동 원리', carries: '왜 그렇게 움직이는지', facts: ['concept'] }), sec(S.what, { title: '지금 값으로 본 예', carries: '앱 자료가 있으면 그 값과 날짜, 없으면 가상의 예라고 밝힘', facts: ['concept', 'flow', 'macro'] }), sec({ id: 'limits', title: '오해와 한계', carries: '자주 하는 오해', facts: [] })],
    length: [400, 1200], depth: ['connect', 'jargon', 'close'], visuals: [], links: { any: ['principles'] },
    followUps: ['이 지표가 지금 시장에서는 어떤 값이야?', '비슷한 다른 지표는?', '이걸 종목 고를 때 어떻게 써?'] },
  'now-quote': { label: '지금 시세', sections: [sec(S.lead, { carries: '지금 시세와 관측 시각, 직전 종가와 날짜를 나란히', facts: ['quote'] })],
    length: [100, 400], depth: ['jargon'], visuals: [], links: { company: ['stock', 'chart'], instrument: ['instrument'] },
    followUps: ['{name} 오늘 왜 움직였어?', '{name} 차트 지지·저항은?', '{name} 다음 일정은?'] }
});
export const SHAPE_IDS = Object.freeze(Object.keys(ANSWER_SHAPES));
// The instrument kinds (market-instruments.js) whose questions are macro questions.
const MACRO_KINDS = new Set(['rate', 'fx']);

/**
 * The one shape of a question, from the frame's structural reading. Order matters: the most specific reading first.
 * @param {{ intents?: string[], needs?: string[][], companies?: number, instruments?: number, sector?: boolean, marketWide?: boolean,
 *   span?: {kind:string}, actionRequested?: boolean, structural?: Set<string> }} input
 *   `structural`: the structural needs the frame added ('now', 'earnings', 'figure', 'themeMarket', 'marketDay', 'marketEarnings', 'stockDay', 'technical', 'screening', 'concept', 'rotation').
 */
export function answerShapeOf({ intents = [], companies = 0, instruments = 0, instrumentKinds = [], sector = false, marketWide = false, span = { kind: 'none' }, actionRequested = false, structural = new Set() } = {}) {
  const has = (name) => intents.includes(name);
  const subject = companies + instruments;
  // "지금 얼마야" alone is a quote; with another ask ("지금 얼마야, 사도 돼?") that ask decides and the quote leads it (the
  // frame keeps the now need).
  const asksMore = actionRequested || ['PORTFOLIO_ACTION', 'OUTLOOK', 'MARKET_CAUSAL', 'COMPARISON', 'TECHNICAL_ANALYSIS'].some(has);
  if (structural.has('now') && !asksMore) return 'now-quote';
  if (has('COMPARISON') && subject >= 2) return 'comparison';
  // A figure asked of a company ("매출 얼마야?") stays a figure even when its words are a report's; the frame's earnings
  // need sends it to the report.
  // ("실적 어땠어?" stays a report question: the frame marks only a figure asked as 'figure'.)
  const factOnly = intents.length > 0 && intents.every((name) => name === 'ENTITY_FACT') && structural.has('figure');
  if (structural.has('earnings') && !factOnly) return 'earnings-reaction';
  // Two companies are a comparison unless the question asks why they moved or how their charts stand; then each section
  // covers them in turn (compositionBlock's subjects line).
  if (companies >= 2 && !has('MARKET_CAUSAL') && !has('TECHNICAL_ANALYSIS')) return 'comparison';
  // The reader's own holdings with no subject named (question-frame.js 'holdings'): a judgement asked is 대응 판단, else
  // the holdings' facts.
  if (structural.has('holdings')) return actionRequested || structural.has('holdingsJudge') ? 'portfolio-action' : 'holdings';
  if (actionRequested || has('PORTFOLIO_ACTION')) return 'portfolio-action';
  // A condition on stocks is a screen (the frame's 'screening' also covers an index named as the universe, "S&P 500 종목");
  // a theme asked for its members stays a theme.
  if ((has('SCREENING') && !subject && !sector) || structural.has('screening')) return 'screening';
  // Where the money goes between groups ("소프트웨어 왜 빠져", "SaaS", "돈이 어디로 가"), with no company named.
  if (structural.has('rotation') && !companies) return 'rotation';
  if (has('TECHNICAL_ANALYSIS') && subject) return 'technical';
  // A named index ("필라델피아반도체", "반도체지수") is the instrument, not the sector its name shares.
  if (sector && !instruments) return 'theme';
  // A concept question names no period; "다음 주 일정 알려줘" is read as EDUCATION by its "알려줘" but asks a schedule.
  // "RSI가 뭐고 …" asks a concept even when the planner reads only its subject matter (the frame's 'concept').
  if (!subject && ((has('EDUCATION') && intents.length === 1 && span.kind === 'none') || structural.has('concept'))) return 'education';
  if (has('OUTLOOK')) return 'outlook';
  if (companies) return has('ENTITY_FACT') && !has('ENTITY_ANALYSIS') && !has('MARKET_CAUSAL') ? 'company-fact' : 'company-analysis';
  // A rate or a currency is read through the macro chain; an index, commodity, coin or volatility gauge by its own flow.
  if (instruments) return has('MARKET_CAUSAL') ? 'market-causal' : instrumentKinds.length && instrumentKinds.every((kind) => MACRO_KINDS.has(kind)) ? 'macro-fx' : 'instrument';
  if (has('MACRO_ANALYSIS') || has('FX_ANALYSIS')) return 'macro-fx';
  if ((span.kind === 'future' || span.kind === 'running') && !structural.has('marketDay')) return 'schedule';
  if (has('MARKET_CAUSAL') && !structural.has('marketDay')) return 'market-causal';
  if (structural.has('marketDay')) return 'market-day';
  // "시장 관련 뉴스 알려줘" is read as EDUCATION by its "알려줘"; a news ask is the market's day.
  if (has('EDUCATION') && !subject && !has('NEWS_SUMMARY')) return 'education';
  if (has('SCREENING')) return 'screening';
  return 'market-day';
}

/** The "답의 구성" block for the prompt: the shape's sections in order, its length, and its depth rules (one line each). */
export function compositionBlock(shapeId, { subjects = 1 } = {}) {
  const shape = ANSWER_SHAPES[shapeId];
  if (!shape) return '';
  const [min, max] = shape.length;
  const lines = [`답의 구성(${shape.label}, 본문 ${min}~${max}자, 소제목 없이 문단으로 써도 이 순서를 지킨다):`];
  shape.sections.forEach((section, index) => lines.push(`${index + 1}. ${section.title}${section.carries ? ` — ${section.carries}` : ''}`));
  // Several subjects outside a comparison: each section takes them in turn, so none is left out of the cause or the conditions.
  if (subjects >= 2 && shapeId !== 'comparison') lines.push('- 대상이 둘 이상이다. 각 절에서 대상마다 차례로 쓰고, 공통 요인과 대상별 요인을 나눈다.');
  for (const id of shape.depth) lines.push(`- ${DEPTH_RULES[id]}`);
  return lines.join('\n');
}

/**
 * The sections a shape cannot fill from the given tools (and the prompt's own blocks): [{ section, facts }]. Empty when
 * every section that needs a fact has at least one fact kind some tool or the prompt returns.
 */
export function unfilledSections(shapeId, tools = [], { companies = 0 } = {}) {
  const shape = ANSWER_SHAPES[shapeId];
  if (!shape) return [{ section: '(없는 모양)', facts: [] }];
  const have = new Set([...promptFacts({ companies }), ...tools.flatMap((name) => TOOL_FACTS[name] || [])]);
  return shape.sections.filter((section) => section.facts.length && !section.facts.some((kind) => have.has(kind))).map((section) => ({ section: section.id, facts: section.facts }));
}

/** The tool names a need's text sends the model to. */
export function toolsNamedIn(text) {
  return TOOL_NAMES.filter((name) => new RegExp(`(?<![A-Za-z_])${name}(?![A-Za-z_])`).test(String(text || '')));
}

/** The app figures this shape allows, at most one (the first the existing choice made that fits the shape). */
export function shapeVisuals(picks, shapeId) {
  const allowed = ANSWER_SHAPES[shapeId]?.visuals;
  if (!allowed) return (Array.isArray(picks) ? picks : []).slice(0, 1);
  return (Array.isArray(picks) ? picks : []).filter((pick) => allowed.includes(pick.kind)).slice(0, 1);
}

// ---- The screens that show the same facts (화면 연결) -------------------------------------------------------------
// Each target is a route hash the router reads (src/app/router.js parseRouteDeepLink): the 종목 tabs with ?sym=, 기술적
// 분석 with ?sym=, a US theme with #themes?theme=. An instrument opens the screen that owns its kind.
const INSTRUMENT_ROUTE = Object.freeze({ index: ['signal', '시장 상태'], rate: ['fxbond', '금리와 환율'], fx: ['fxbond', '금리와 환율'], commodity: ['macro', '매크로'], crypto: ['macro', '매크로'], volatility: ['sentiment', '투자 심리'] });
export const SCREEN_TARGETS = Object.freeze({
  stock: (s) => (s.company ? { label: `${s.name} 종목 화면`, hash: `#ticker?sym=${encodeURIComponent(s.symbol)}` } : null),
  filings: (s) => (s.company && !/\.K[SQ]$/.test(s.symbol) ? { label: `${s.name} 재무 공시`, hash: `#fundamental?sym=${encodeURIComponent(s.symbol)}` } : null),
  chart: (s) => (s.company ? { label: `${s.name} 차트`, hash: `#charts?sym=${encodeURIComponent(s.symbol)}` } : null),
  theme: (s) => (s.theme ? (s.theme.market === 'US' ? { label: `테마: ${s.theme.label}`, hash: `#themes?theme=${encodeURIComponent(s.theme.id)}` } : { label: `한국 테마: ${s.theme.label}`, hash: '#themes' }) : null),
  themes: () => ({ label: '테마와 섹터', hash: '#themes' }),
  instrument: (s) => (s.instrument && INSTRUMENT_ROUTE[s.instrument.kind] ? { label: INSTRUMENT_ROUTE[s.instrument.kind][1], hash: `#${INSTRUMENT_ROUTE[s.instrument.kind][0]}` } : null),
  signal: () => ({ label: '시장 상태', hash: '#signal' }),
  briefing: () => ({ label: '브리핑', hash: '#briefing' }),
  schedule: () => ({ label: '오늘의 다음 일정', hash: '#home' }),
  macro: () => ({ label: '매크로', hash: '#macro' }),
  fxbond: () => ({ label: '금리와 환율', hash: '#fxbond' }),
  screener: () => ({ label: '스크리너', hash: '#screener' }),
  portfolio: () => ({ label: '포트폴리오', hash: '#portfolio' }),
  principles: () => ({ label: '개념·분석', hash: '#principles' })
});
export const SCREEN_LINK_LIMIT = 4;

/**
 * The 화면 연결 targets of an answer: by the shape's subject kinds, subject by subject, at most SCREEN_LINK_LIMIT, no repeat.
 * @param {string} shapeId
 * @param {{ subjects?: Array<{ symbol: string, name: string, company?: boolean, instrument?: object|null }>, theme?: {id:string,label:string,market:string}|null, marketWide?: boolean }} read
 */
export function screenLinks(shapeId, { subjects = [], theme = null, marketWide = false } = {}) {
  const shape = ANSWER_SHAPES[shapeId];
  if (!shape) return [];
  const out = [];
  const push = (target) => { if (target && !out.some((item) => item.hash === target.hash) && out.length < SCREEN_LINK_LIMIT) out.push(target); };
  const kinds = shape.links;
  for (const subject of subjects) {
    const kind = subject.company ? 'company' : subject.instrument ? 'instrument' : null;
    for (const id of (kind && kinds[kind]) || []) push(SCREEN_TARGETS[id]({ ...subject, theme: subject.theme || null }));
  }
  if (theme) for (const id of kinds.sector || ['theme']) push(SCREEN_TARGETS[id]({ theme }));
  if (marketWide || (!subjects.length && !theme)) for (const id of kinds.market || []) push(SCREEN_TARGETS[id]({}));
  for (const id of kinds.any || []) push(SCREEN_TARGETS[id]({}));
  return out;
}

/** 이어서 물을 것: the shape's three follow-ups, filled with the first subject's name (dropped where no name is held). */
export function followUpQuestions(shapeId, { name = '' } = {}) {
  const shape = ANSWER_SHAPES[shapeId];
  if (!shape) return [];
  return shape.followUps.map((text) => (text.includes('{name}') ? (name ? text.replace('{name}', name) : text.replace('{name} ', '')) : text)).slice(0, 3);
}

/** 읽기 줄: what the app read — subjects, period, shape — in plain words; '' for a question too small to need it. */
export function readingLine(shapeId, { subjects = [], theme = null, span = null, marketWide = false } = {}) {
  const shape = ANSWER_SHAPES[shapeId];
  if (!shape || shapeId === 'now-quote' || shapeId === 'company-fact') return '';
  const who = [...subjects.map((s) => (s.name && s.name !== s.symbol ? `${s.name}(${s.symbol})` : s.symbol)), theme ? theme.label : '', !subjects.length && !theme && marketWide ? '시장 전체' : ''].filter(Boolean);
  const when = span && span.kind !== 'none' && span.from ? (span.from === span.to ? shortDay(span.from) : `${span.label || ''}(${shortDay(span.from)}~${shortDay(span.to)})`.trim()) : '';
  return [who.join(', '), when, shape.label].filter(Boolean).join(' · ');
}
const shortDay = (iso) => { const [, m, d] = String(iso || '').split('-').map(Number); return m && d ? `${m}/${d}` : String(iso || ''); };

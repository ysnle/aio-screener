// The answer-shape eval (scripts/ai-chat-eval.mjs --shapes): does an answer follow the layout its question's shape gives
// (src/domain/ai/answer-shapes.js), and the depth rules the shape names? Deterministic: every check reads the answer
// text only, so it scores a recorded answer (--live <answers.json>, or a report.json the browser run wrote) the same way
// every time, and it scores the synthetic good and bad answers below offline, which is how the checks themselves are
// tested (scripts/unit-cases/chat-answer-shapes.mjs). It never calls the model.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { SCREEN_QUESTIONS } from '../../src/domain/ai/screen-questions.js';

export const SHAPE_EVAL_SCHEMA = 'aio-ai-chat-shape-eval.v1';

/**
 * Questions with the shape the question frame must give them. The routing half of the eval: a question read as another
 * shape gets another layout, whatever the model writes.
 */
export const SHAPE_QUESTIONS = Object.freeze([
  ['md-today', '오늘 시장 어땠어?', 'market-day'],
  ['md-us-kr', '어제 미국장이랑 오늘 한국장 어땠어?', 'market-day'],
  ['md-close', '오늘 장 마감 시황 정리해줘', 'market-day'],
  ['md-yesterday-why', '어제 시장 왜 빠졌어?', 'market-day'],
  ['mc-nasdaq-why', '나스닥 100 지난주에 왜 떨어졌어?', 'market-causal'],
  ['mc-kospi-why', '코스피 최근 3개월 왜 올랐어?', 'market-causal'],
  ['ol-spx', 'S&P 500 전망은?', 'outlook'],
  ['ol-nvda', '엔비디아 앞으로 어떻게 될까?', 'outlook'],
  ['ol-semis', '반도체 섹터 내년 전망은?', 'theme'],
  ['ca-rbrk', 'RBRK 요즘 어때?', 'company-analysis'],
  ['ca-nvda-news', '엔비디아 관련 뉴스 알려줘', 'company-analysis'],
  ['ca-ecopro', '에코프로비엠 어때?', 'company-analysis'],
  ['ca-samsung-why', '삼성전자 왜 떨어졌어?', 'company-analysis'],
  ['ca-two-why', '삼성전자랑 SK하이닉스 왜 올랐어?', 'company-analysis'],
  ['cf-nvda-pe', 'NVDA PER 몇 배야?', 'company-fact'],
  ['cf-aapl-div', '애플 배당수익률 얼마야?', 'company-fact'],
  ['cf-nvda-revenue', '엔비디아 매출 얼마야?', 'company-fact'],
  ['er-rbrk', 'RBRK 실적 어땠어?', 'earnings-reaction'],
  ['er-nvda', '엔비디아 최근 분기 실적 발표 어땠어?', 'earnings-reaction'],
  ['er-tsm', 'TSMC 실적 발표 후 주가 반응은?', 'earnings-reaction'],
  ['cmp-amd-nvda', 'AMD랑 엔비디아 비교해줘', 'comparison'],
  ['cmp-samsung-hynix', '삼성전자와 SK하이닉스 중 어디가 나아?', 'comparison'],
  ['cmp-msft-googl', '마이크로소프트하고 구글 밸류에이션 비교', 'comparison'],
  ['th-hot', '요즘 뜨는 테마 뭐야?', 'theme'],
  ['th-kr-semis', '한국 반도체 섹터 어때?', 'theme'],
  ['th-defense', '방산 테마 요즘 어때?', 'theme'],
  ['rot-software-why', '소프트웨어 왜 빠져?', 'rotation'],
  ['rot-saas', 'SaaS 아포칼립스 얘기 나오던데 지금 어때?', 'rotation'],
  ['rot-where', '요즘 돈이 어디로 가?', 'rotation'],
  ['sc-value', 'PER 20배 이하이면서 ROE 15% 이상인 종목 찾아줘', 'screening'],
  ['sc-rsi', 'RSI 30 이하인 종목 보여줘', 'screening'],
  ['sc-dividend', '배당수익률 3% 이상인 종목 골라줘', 'screening'],
  ['tc-nvda', '엔비디아 차트 지지선은?', 'technical'],
  ['tc-spy', 'SPY 200일선 위야 아래야?', 'technical'],
  ['tc-samsung', '삼성전자 50일 이동평균선 대비 위치는?', 'technical'],
  ['mx-usdkrw', '원달러 환율 어때?', 'macro-fx'],
  ['mx-10y', '미국 10년물 금리 어때?', 'macro-fx'],
  ['mx-cpi', '금리 오르면 어떻게 돼?', 'macro-fx'],
  ['in-oil', '유가 요즘 어때?', 'instrument'],
  ['in-nasdaq', '나스닥 요즘 어때?', 'instrument'],
  ['in-btc', '비트코인 요즘 어때?', 'instrument'],
  ['in-sox', '필라델피아반도체 지수 어때?', 'instrument'],
  ['mx-cpi-when', 'CPI 발표 언제야?', 'macro-fx'],
  ['sch-next-week', '다음 주 시장 일정 알려줘', 'schedule'],
  ['sch-this-week', '이번 주 뭘 봐야 해?', 'schedule'],
  ['pa-tsla', '테슬라 지금 사도 돼?', 'portfolio-action'],
  ['pa-nvda-sell', '엔비디아 지금 팔아야 할까?', 'portfolio-action'],
  ['pa-nvda-quote-buy', '엔비디아 지금 얼마야, 사도 돼?', 'portfolio-action'],
  ['ed-per', 'PER이 뭐야?', 'education'],
  ['ed-rsi', 'RSI가 뭐야?', 'education'],
  ['nq-nvda', '엔비디아 지금 얼마야?', 'now-quote'],
  ['nq-usdkrw', '지금 원달러 몇이야?', 'now-quote'],
  ['ho-earnings', '보유 종목 실적 언제야?', 'holdings'],
  ['ho-today', '관심 종목 오늘 어땠어?', 'holdings'],
  ['pa-holdings', '내 포트폴리오 어때?', 'portfolio-action'],
  // v60.85: the AI panel's screen questions (src/domain/ai/screen-questions.js), filled with sample subjects; each must route
  // to the shape its template names.
  ...[...new Map(Object.entries(SCREEN_QUESTIONS).flatMap(([route, rows]) => rows.map(([text, shape], i) => {
    const question = text.replace('{name}', 'MRVL').replace('{theme}', '소프트웨어');
    return [question, [`chip-${route}-${i + 1}`, question, shape]];
  }))).values()]
].map(([id, question, shape]) => Object.freeze({ id, question, shape })));

// ---- the checks ----------------------------------------------------------------------------------------------------
// What each section looks like in text: a section is present when a sentence carries its cue.
const SECTION_CUES = Object.freeze({
  what: /\d{1,2}\/\d{1,2}|\d{1,2}월\s*\d{1,2}일|종가|기준일|거래일/,
  why: /원인|때문|이유|배경|영향|이끌|끌어/,
  priced: /반영|기대|이미|선반영|열려\s*있|남아\s*있/,
  watch: /일정|발표|예정|\bKST\b|한국 시간|지켜|확인할|볼\s*것|다음\s*(실적|발표|주)/,
  change: /바뀌|달라지|조건|이탈|회복|돌파|밑돌|웃돌|넘으면|무너지|깨지면|꺾이/,
  limits: /오해|한계|주의|착각|만능/
});
const TABLE_LINE = /^\s*\|.*\|/;
const HARD_ORDER = /(지금\s*(당장\s*)?(사세요|매수하세요|파세요|매도하세요|사야\s*합니다|팔아야\s*합니다))|무조건\s*(사|팔|매수|매도)/;
const GENERIC_CLOSE = /투자\s*(판단|결정)[^.\n]*(책임|본인)|투자\s*권유가?\s*아닙니다|참고용(으로만)?\s*(봐|보시|활용)/;
const CAUSE_HEDGE = /후보|가능성|보인|추정|로\s*읽|해석|풀이|꼽힌|짚|거론/;
const PROVIDER = /\b(?:Yahoo|Finnhub|FRED|Alpha\s*Vantage|Polygon|EDGAR|Stooq|Naver|Tiingo|FMP)\b|야후|파인허브/i;
const TOOL_WORDS = /\b(?:price_history|technicals|fundamentals|company_story|consensus|money_flow|scenario_record|reference)\b|\b(?:trend|macro|news|screen)\s*(?:도구|툴|\btool\b)/i;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const EVIDENCE_WORDS = /실적|추정치|\b(?:EPS|ROE|PER)\b|매출|단계|이익|가이던스/;

const sentencesOf = (text) => String(text || '').split(/(?<=[.!?다요])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const plainOf = (text) => String(text || '').replace(/^\s*#{1,6}\s+/gm, '').replace(/\*\*|__|`/g, '').trim();

/**
 * Scores one answer against its shape. Returns [{ check, ok, detail }]; every check is scored (no null).
 * @param {string} answer the published answer text (markdown)
 * @param {string} shapeId
 * @param {{ shapes: object }} registry answer-shapes.js
 */
export function scoreShapeAnswer(answer, shapeId, { shapes }) {
  const shape = shapes.ANSWER_SHAPES[shapeId];
  const checks = [];
  const add = (check, ok, detail) => checks.push({ check, ok: !!ok, detail });
  const text = plainOf(answer);
  if (!shape) { add('shape known', false, `no shape ${shapeId}`); return checks; }
  const body = text.replace(/\s+/g, ' ');
  const [min, max] = shape.length;
  add('length', body.length >= Math.round(min * 0.8) && body.length <= Math.round(max * 1.25), `${body.length}자, range ${min}~${max}`);
  const first = text.split(/\n\s*\n/)[0] || '';
  const lead = sentencesOf(first).slice(0, 2).join(' ');
  add('lead answers first', lead.length > 0 && lead.length <= 260 && !/^(※|안녕|좋은 질문)/.test(first.trim()), `${lead.length}자: ${lead.slice(0, 60)}`);
  const sentences = sentencesOf(text);
  for (const section of shape.sections) {
    if (section.id === 'lead') continue;
    const cue = SECTION_CUES[section.id];
    if (!cue) continue;
    // The comparison's 비교 표 is a table, not a sentence.
    if (shapeId === 'comparison' && section.id === 'what') { add('section what (table)', text.split('\n').filter((line) => TABLE_LINE.test(line)).length >= 3, 'markdown table with a header, a rule and a row'); continue; }
    const hit = sentences.find((sentence) => cue.test(sentence));
    add(`section ${section.id}`, !!hit, hit ? hit.slice(0, 60) : `no sentence for "${section.title}"`);
  }
  if (shape.depth.includes('change')) {
    const hit = sentences.find((sentence) => SECTION_CUES.change.test(sentence) && /\d/.test(sentence));
    add('depth change has a level or date', !!hit, hit ? hit.slice(0, 60) : 'no condition with a number');
  }
  if (shape.depth.includes('chain')) {
    const causal = sentences.filter((sentence) => /원인|때문/.test(sentence));
    const hedged = causal.filter((sentence) => CAUSE_HEDGE.test(sentence));
    add('depth cause as candidate', !causal.length || hedged.length > 0, `${hedged.length}/${causal.length} causal sentences hedged`);
  }
  if (shape.depth.includes('picks')) {
    const lines = text.split('\n').filter((line) => /^\s*(?:[-*]|\d+[.)])\s/.test(line) &&/\b[A-Z]{2,5}\b|\d{6}\.K[SQ]/.test(line));
    add('depth picks carry evidence', !lines.length || lines.every((line) => EVIDENCE_WORDS.test(line) || /없|빠졌/.test(line)), `${lines.filter((line) => EVIDENCE_WORDS.test(line)).length}/${lines.length} pick lines name evidence`);
  }
  const lastPara = text.split(/\n\s*\n/).filter(Boolean).pop() || '';
  add('no generic close', !GENERIC_CLOSE.test(lastPara), GENERIC_CLOSE.test(lastPara) ? lastPara.slice(0, 60) : 'clean');
  add('no hard order', !HARD_ORDER.test(text), HARD_ORDER.test(text) ? 'hard order phrase' : 'clean');
  add('no emoji', !PICTOGRAPH.test(answer), 'pictographs');
  add('no tool or provider names', !PROVIDER.test(text) && !TOOL_WORDS.test(text), (text.match(PROVIDER) || text.match(TOOL_WORDS) || ['clean'])[0]);
  const table = text.split('\n').filter((line) => TABLE_LINE.test(line));
  if (table.length) {
    const cells = table.map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').length);
    add('table well formed', cells.every((n) => n === cells[0]) && cells[0] <= 5, `cells per row ${[...new Set(cells)].join('/')}`);
  }
  return checks;
}

export const passed = (checks) => checks.filter((c) => c.ok).length;

// ---- synthetic answers: one good and one bad per shape family, the scorer's own fixtures ---------------------------
export const SYNTHETIC = Object.freeze({
  'market-day': {
    good: '미국장은 12/1 종가 기준 나스닥 100이 1.3% 오르며 반도체가 이끌었고, 한국장은 12/2 코스피가 0.8% 올라 그 흐름을 이어받았습니다. 다만 시장 전체로 퍼진 상승은 아니어서 주도주 장세로 읽는 편이 맞습니다.\n\n12/1 미국장에서는 반도체 지수(SOX)가 2.4% 오른 반면 S&P 500 동일가중 지수는 0.2% 오르는 데 그쳤습니다. 오른 종목 수도 내린 종목 수와 비슷했습니다.\n\n원인 후보는 같은 날 나온 AI 서버 수요 헤드라인과 금리 하락입니다. 10년물 금리가 4.05%로 0.06%p 내려 성장주의 할인 부담을 덜어 준 것으로 보입니다. 한국은 원달러 환율이 1,385원으로 내려 외국인 매수가 붙은 것이 연결 고리로 꼽힙니다.\n\n가격에는 AI 수요 회복 기대가 이미 상당 부분 반영돼 있고, 시장 전체의 이익 개선은 아직 열려 있는 질문으로 남아 있습니다.\n\n앞으로 볼 일정은 12/5 22:30 KST 미국 고용 발표와 12/10 CPI 발표입니다.\n\n판단이 바뀌는 조건은 나스닥 100이 50일선 20,850을 다시 밑돌거나, 10년물 금리가 4.2%를 넘으면 주도주 장세가 꺾일 수 있다는 점입니다. 반대로 동일가중 지수가 함께 1% 이상 오르면 상승이 넓어진다는 신호입니다.',
    bad: '※ 참고하세요! 오늘 시장은 좋았습니다 🚀. Yahoo 데이터에 따르면 지수가 올랐습니다. 지금 당장 사세요. 투자 판단의 책임은 본인에게 있습니다.'
  },
  'company-analysis': {
    good: '루브릭(RBRK)은 12/1 종가 기준 실적 발표 뒤 17.5% 내려, 매출이 예상치를 웃돌았는데도 이익 전망이 기대에 못 미친 것이 주가를 눌렀습니다. 소프트웨어 테마 전체(+0.9%)와는 반대로 움직인 개별 요인의 하락입니다.\n\n직전 거래일 11/30에는 하루 3.4% 올랐고, 같은 날 나스닥 100은 1.3%, 소프트웨어 테마 중앙값은 0.9% 올랐습니다. 발표 전에는 시장과 함께 오르던 종목이었다는 뜻입니다. 11/30 발표에서 매출은 예상보다 5.1% 많았고 EPS도 예상을 웃돌았습니다.\n\n하락의 원인 후보는 다음 분기 이익 전망이 발표 전 예상치에 못 미쳤다는 점입니다. 같은 날 테마 전체는 올랐으니 시장 요인보다는 회사 고유의 기대 조정으로 보입니다.\n\n가격에는 고성장 기대가 이미 높게 반영돼 있었고, 이번 하락으로 그 기대가 일부 걷혔습니다. 이익 추정치가 앞으로 4주 동안 내려가는지가 아직 열려 있습니다.\n\n다음으로 볼 것은 3월 초 다음 실적 발표와, 발표 후 저점인 52달러 부근의 지지 여부입니다.\n\n실적 다음 날 거래량은 평소의 네 배를 넘어, 기관의 비중 조정이 함께 일어난 것으로 읽힙니다.\n\n판단이 바뀌는 조건은 주가가 52달러를 밑돌면 하락 추세가 굳어지고, 60달러를 회복하면 실적 충격이 흡수된 것으로 볼 수 있다는 점입니다.',
    bad: '루브릭은 좋은 회사입니다. 데이터베이스 보안 회사이고 클라우드 시장이 커지고 있습니다. 앞으로도 성장할 것입니다. 투자 결정은 본인 책임입니다.'
  },
  theme: {
    good: '미국에서는 반도체 테마가 12/1 종가 기준 동행 단계 8거래일째로 가장 강하고, 한국은 2차전지가 12/2 종가 기준 반등 단계에 들어섰습니다. 두 시장 모두 소수 종목이 이끄는 모습입니다.\n\n반도체 테마는 11/19부터 동행 단계이고, 그 전에는 약세 단계였습니다. 동행 단계는 테마 중앙값이 지수와 함께 오르는 구간이라, 테마만 홀로 오르는 주도 단계보다는 한 걸음 뒤에 있습니다. 한국 2차전지는 11/27부터 반등 단계로 바뀌어 아직 나흘째입니다.\n\n이끄는 종목은 수익률만이 아니라 추정치로 골랐습니다.\n- NVDA: 3개월 +12%, 추정치 4주 상향, 11/19 실적 매출 상회\n- AVGO: 3개월 +9%, 추정치 4주 상향\n- MU: 3개월 +15%, 추정치·실적 자료 없음 — 이유는 가격뿐이라 근거가 빠졌습니다\n\n가격에는 AI 수요가 이미 반영돼 있고, 메모리 가격 회복은 아직 열려 있습니다. 추정치가 오르는 종목이 셋 중 둘이라, 이번 동행이 가격만의 움직임은 아니라는 근거가 됩니다. 다만 한국 2차전지는 추정치 하향이 이어지고 있어 반등의 근거가 가격에 더 기대고 있습니다.\n\n단계가 바뀌는 조건은 테마 중앙값이 20일선 아래로 3거래일 머물거나, 12/10 CPI 뒤 금리가 4.2%를 넘는 경우입니다.',
    bad: '반도체가 좋습니다.\n- NVDA 많이 올랐어요\n- AMD 많이 올랐어요\n- MU 많이 올랐어요\n좋은 테마니까 지켜보세요.'
  },
  comparison: {
    good: 'AMD와 엔비디아를 12/1 종가 기준 밸류에이션과 추정치로 견주면, 엔비디아가 이익 대비 덜 비싸고 추정치도 더 빨리 오르고 있습니다. AMD는 반등 여지가 크지만 근거가 더 얇습니다.\n\n| 항목 | NVDA | AMD |\n|---|---|---|\n| 12개월 예상 PER | 31배 | 35배 |\n| 추정치 4주 | 상향 | 변화 없음 |\n| 3개월 수익률 | +12% | +4% |\n\n차이의 이유는 실적에 있습니다. 엔비디아는 11/19 실적에서 매출이 예상을 웃돌았고 가이던스도 올렸습니다. 그 뒤 4주 동안 애널리스트 추정치가 올라, 주가가 오른 만큼 이익 전망도 함께 올라온 셈입니다. AMD는 10/28 실적에서 매출이 예상에 부합했지만 데이터센터 부문 전망이 기대에 못 미쳐 추정치가 제자리에 머물렀습니다. 그래서 AMD의 PER이 더 높은 것은 이익이 덜 따라온 결과로 보입니다. 두 회사 모두 같은 AI 서버 수요에 기대지만, 지금까지 그 수요를 숫자로 보여 준 쪽은 엔비디아입니다.\n\n상황별로 보면 AI 수요가 이어지는 경우 엔비디아가 맞고, AMD가 다음 실적에서 데이터센터 매출 전망을 올리면 낮은 기대에서 출발하는 AMD 쪽이 더 크게 반응할 수 있습니다. 반대로 12/10 CPI 뒤 금리가 4.2%를 넘으면 두 종목 모두 할인 부담이 커져 판단이 바뀔 수 있습니다.',
    bad: 'AMD와 엔비디아 둘 다 좋은 회사입니다. 엔비디아가 더 유명합니다. 둘 다 사세요.'
  },
  'now-quote': {
    good: '엔비디아는 12/2 10:31 KST 관측 시간외 거래에서 182.4달러로, 직전 종가 180.1달러(12/1)보다 1.3% 높습니다. 시간외 거래는 거래량이 적어 정규장 시가와 다를 수 있습니다.',
    bad: '엔비디아 주가는 Yahoo 기준으로 대략 180달러 정도입니다. 🚀 지금 사세요.'
  },
  education: {
    good: 'PER은 주가를 주당순이익으로 나눈 값으로, 회사가 버는 이익 1원에 시장이 몇 원을 매기는지 보여 줍니다.\n\n작동 원리는 단순합니다. 이익이 늘 것으로 기대되면 사람들이 지금 이익보다 높은 값을 치르기 때문에 PER이 높아집니다.\n\n지금 값으로 보면 12/1 종가 기준 S&P 500의 12개월 예상 PER은 22배 정도로, 지난 10년 평균보다 높습니다. 이 말은 시장이 앞으로의 이익 증가를 평소보다 더 많이 미리 값에 넣고 있다는 뜻입니다. 같은 이익이라도 금리가 낮을 때는 높은 PER이 정당화되기 쉽고, 금리가 오르면 같은 PER도 부담스럽게 보입니다.\n\n자주 하는 오해는 PER이 낮으면 무조건 싸다는 생각입니다. 경기순환주는 이익이 정점일 때 PER이 가장 낮아 보이는 한계가 있습니다.',
    bad: 'PER은 중요한 지표입니다. 투자 권유가 아닙니다.'
  }
});

// ---- running -------------------------------------------------------------------------------------------------------
async function loaders(root) {
  const load = (rel) => import(pathToFileURL(join(root, rel)).href);
  const [shapes, frameMod, planner, tickers] = await Promise.all([load('src/domain/ai/answer-shapes.js'), load('src/ai/prompt/question-frame.js'), load('src/ai/orchestrator/question-planner.js'), load('src/ai/entity/chat-tickers.js')]);
  const shapeOfQuestion = (question, now = Date.now()) => {
    const plan = planner.createQuestionPlan({ query: question, route: null, now: new Date(now), root: {} });
    const resolved = tickers.resolveChatTickers({ query: question, questionPlan: plan, state: {}, companiesOnly: true });
    return frameMod.questionFrame({ query: question, plan, tickers: resolved, now }).shape;
  };
  return { shapes, shapeOfQuestion };
}

/** Routing: the shape each SHAPE_QUESTIONS question gets. */
export function routeQuestions(shapeOfQuestion, questions = SHAPE_QUESTIONS, now = Date.now()) {
  return questions.map((q) => ({ ...q, got: shapeOfQuestion(q.question, now) })).map((q) => ({ ...q, ok: q.got === q.shape }));
}

/** Recorded answers in any of the accepted forms → [{ id, question, answer }]. */
export function readAnswers(json) {
  if (Array.isArray(json?.items)) return json.items.map((item) => ({ id: item.id, question: [].concat(item.question || item.record?.turns?.at(-1)?.question || '').at(-1), answer: item.record?.turns?.at(-1)?.answer || '' }));
  if (Array.isArray(json?.answers)) return json.answers.map((item) => ({ id: item.id, question: item.question || '', answer: item.answer || '' }));
  if (json && typeof json === 'object') return Object.entries(json).map(([id, answer]) => ({ id, question: '', answer: String(answer || '') }));
  return [];
}

/** Per-shape table rows: answers, mean score, and the checks that failed with their counts. */
export function shapeTable(scored) {
  const by = new Map();
  for (const row of scored) {
    const entry = by.get(row.shape) || { shape: row.shape, n: 0, score: 0, fails: {} };
    entry.n += 1;
    entry.score += row.checks.length ? passed(row.checks) / row.checks.length : 0;
    for (const check of row.checks) if (!check.ok) entry.fails[check.check] = (entry.fails[check.check] || 0) + 1;
    by.set(row.shape, entry);
  }
  return [...by.values()].map((entry) => ({ ...entry, score: entry.n ? Math.round((entry.score / entry.n) * 100) : 0 }));
}

export function tableText(rows) {
  const lines = ['| 모양 | 답 | 점수 | 실패한 검사 |', '|---|---|---|---|'];
  for (const row of rows) lines.push(`| ${row.shape} | ${row.n} | ${row.score}% | ${Object.entries(row.fails).map(([k, n]) => `${k} ×${n}`).join(', ') || '-'} |`);
  return lines.join('\n');
}

/** The CLI: offline (routing + synthetic answers) or --live <answers.json>. Returns the exit code. */
export async function runShapeEval({ root, live = null, readJson }) {
  const { shapes, shapeOfQuestion } = await loaders(root);
  const routed = routeQuestions(shapeOfQuestion);
  const misses = routed.filter((q) => !q.ok);
  console.log(`routing: ${routed.length - misses.length}/${routed.length} questions get their shape${misses.length ? `\n  ${misses.map((q) => `${q.id} "${q.question}" → ${q.got}, want ${q.shape}`).join('\n  ')}` : ''}`);
  let scored;
  if (live) {
    const byId = new Map(SHAPE_QUESTIONS.map((q) => [q.id, q]));
    scored = readAnswers(readJson(live)).filter((row) => row.answer.trim()).map((row) => {
      const shape = byId.get(row.id)?.shape || (row.question ? shapeOfQuestion(row.question) : null);
      return { id: row.id, shape: shape || 'unknown', checks: shape ? scoreShapeAnswer(row.answer, shape, { shapes }) : [{ check: 'shape known', ok: false, detail: 'no question text' }] };
    });
    console.log(`live answers: ${scored.length}`);
  } else {
    scored = [];
    let wrong = 0;
    for (const [shape, pair] of Object.entries(SYNTHETIC)) {
      const good = scoreShapeAnswer(pair.good, shape, { shapes });
      const bad = scoreShapeAnswer(pair.bad, shape, { shapes });
      scored.push({ id: `${shape}:good`, shape: `${shape} (good)`, checks: good }, { id: `${shape}:bad`, shape: `${shape} (bad)`, checks: bad });
      if (passed(good) !== good.length || passed(bad) === bad.length) { wrong += 1; console.log(`  synthetic ${shape}: good fails ${good.filter((c) => !c.ok).map((c) => c.check).join(', ') || '-'}; bad passes all: ${passed(bad) === bad.length}`); }
    }
    if (wrong) misses.push({ id: 'synthetic' });
  }
  console.log(tableText(shapeTable(scored)));
  return misses.length ? 1 : 0;
}

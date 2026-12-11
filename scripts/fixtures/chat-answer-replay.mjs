// QA-CHAT-EVAL-CLAUDE-01 replay cases. The 2026-12-06 evaluation (_artifacts/ai-chat-eval-claude-20261206/) recorded only
// the published answers; the model's raw answers and the material it was given were not recorded (the __aioEvalTrace
// flag came with v60.90, after that run). Each case therefore rebuilds one hole a judged answer shows, as a class:
//   material — printed in the format the app's tool or context block prints it (the formatter is named per case);
//   answer   — the published sentences around the hole, with the withheld sentence restored in the shape the hole implies.
// `sourced`: text whose figures the material states (must be published); `invented`: text whose figure the material does
// not state (must be withheld); `orphans`: text that may not be published once its head was withheld; `notice`: 0 when the
// reader sees everything the model wrote, else the count the header must name.
const NVDA_REPORT = '【NVDA 최근 실적 발표 2026-11-19 — 재무 공시·브리핑과 같은 자료】\n'
  + '발표 수치: 희석 EPS, 비GAAP $2.68\n'
  + '부문·세부: 데이터센터(Data Center) $107.6 billion · 엣지 컴퓨팅(Edge Computing) $8.2 billion\n'
  + '주가 반응: 첫 거래일 -2.9%, 5거래일 -0.1%';
const NVDA = { entities: ['NVDA'], nameEntries: { NVDA: { en: 'NVIDIA', kr: '엔비디아' } } };
// src/ai/context/screener-query.js formatScreenResult: the 정렬 line and the 조건별 통과 line.
const SCREEN = '정렬: PER 낮은 순 · 일치 11종목 중 11종목 표시 (범위 미국 종목 503 → S&P 500 503)\n'
  + '조건별 통과(범위 503종목 중 자료 있는 종목 기준): PER 25배 이하 271/489 · 매출 성장률 10% 이상 198/497 · 순이익률 10% 이상 301/497 · RSI 40 이하 61/503';
// src/ai/tools/market-tools.js theme members: "N. SYM name · 1개월 · 3개월 · 52주 장중 고점 대비 · 시총 $X.XB · evidence".
const THEME = '1. CRWD CrowdStrike · 1개월 +10.9% · 3개월 +20.1% · 52주 장중 고점 대비 -6.9% · 시총 $121.4B · 4주 추정치 상향 6건, 하향 1건\n'
  + '2. NET Cloudflare · 1개월 +44.0% · 3개월 +51.2% · 52주 장중 고점 대비 -1.3% · 시총 $71.2B · 추정치·실적 자료 없음';
const THEME_NAMES = { entities: ['CRWD', 'NET'], nameEntries: { CRWD: { en: 'CrowdStrike', kr: '크라우드스트라이크' }, NET: { en: 'Cloudflare', kr: '클라우드플레어' } } };
// src/ai/tools/stock-tools.js nextEarningsLine.
const WEEK = 'AVGO 다음 실적 발표 12/11(목) 새벽(미국 12/10 장 마감 후), 예상 EPS $1.87 (일정은 바뀔 수 있음)\n'
  + 'COST 다음 실적 발표 12/12(금) 새벽(미국 12/11 장 마감 후) (일정은 바뀔 수 있음)';
const WEEK_NAMES = { entities: ['AVGO', 'COST', 'ADBE'], nameEntries: { AVGO: { en: 'Broadcom', kr: '브로드컴' }, COST: { en: 'Costco', kr: '코스트코' }, ADBE: { en: 'Adobe', kr: '어도비' } } };
// Korean listings' period closes as the price-history tool prints them.
const KR_CLOSES = '005930.KS 삼성전자 구간 종가: 9/7 ₩270,000 → 12/4 ₩188,800 (-30.1%) · 구간 고점 ₩285,500(9/23) · 구간 저점 ₩169,000(11/27)\n'
  + '000660.KS SK하이닉스 구간 종가: 9/7 ₩1,783,000 → 12/4 ₩1,253,000 (-29.7%) · 구간 고점 ₩1,935,000(9/22) · 구간 저점 ₩1,022,000(11/27)';
const KR_NAMES = { entities: [{ id: '005930.KS', names: ['삼성전자'] }, { id: '000660.KS', names: ['SK하이닉스'] }] };
const RATES = '미국 10년물 5.02% (12/4 종가) · 하루 -6bp · 20거래일 +18bp';
const SPX = 'S&P 500 7,297.07 (12/4 종가, 하루 -1.47%)';
const FG = '공포·탐욕 지수 40 (12/4 종가, 5거래일 전 29)';

const meta = (claims) => `\n\n[AI_ANSWER_META]${JSON.stringify({ claims, citations: [], followUps: [] })}[/AI_ANSWER_META]`;

export const REPLAY_CASES = [
  { id: 'scale-restated', eval: 'co-nvda-quarter', class: 'amount restated in another magnitude ($107.6 billion → 1,076억 달러)', reference: NVDA_REPORT, ...NVDA,
    answer: '엔비디아의 최근 분기 데이터센터 매출은 1,076억 달러였습니다. 그런데 발표 뒤 첫 거래일 주가는 2.9% 내렸습니다.\n\n### 부문별로 본 매출\n엣지 컴퓨팅 매출은 $8.2B입니다. 데이터센터 매출은 1,176억 달러로 늘었습니다.',
    sourced: ['1,076억 달러였습니다', '그런데 발표 뒤 첫 거래일', '$8.2B'], invented: ['1,176억'], notice: 1 },
  { id: 'lead-withheld-connective', eval: 'co-nvda-quarter', class: 'withheld lead leaves the answer opening with 그런데', reference: NVDA_REPORT, ...NVDA,
    answer: '엔비디아의 3분기 매출은 1,234억 달러로 전년 대비 99% 늘었습니다. 그런데 발표 뒤 첫 거래일 주가는 2.9% 내렸습니다.',
    sourced: ['발표 뒤 첫 거래일 주가는 2.9% 내렸습니다'], invented: ['1,234억'], notice: 1 },
  { id: 'count-screen', eval: 'sc-long-request', class: 'a count (61개, 503종목) the screen prints bare', reference: SCREEN, entities: [],
    answer: '### 조건별로 얼마나 걸러졌는지\nS&P 500 503종목 가운데 RSI 40 이하를 통과한 종목은 61개입니다. 이번 조건 가운데 가장 좁은 필터입니다. PER 25배 이하는 489종목 중 271개가 통과했습니다.\n\n네 조건을 모두 통과한 종목은 74개입니다.',
    sourced: ['61개입니다', '271개가 통과'], invented: ['74개'], notice: 1 },
  { id: 'list-head-scale-count', eval: 'mf-theme-to-stocks', class: 'list head with a $B cap and a count; its continuation has no subject', reference: THEME, ...THEME_NAMES,
    answer: '### 대표 종목\n- **CrowdStrike(CRWD)**: 시가총액 약 1,214억 달러로 4주 동안 추정치 상향이 6건입니다. 1개월 +10.9%이고 52주 고점과는 -6.9% 거리입니다.\n- **Cloudflare(NET)**: 시가총액 약 2,000억 달러로 가장 큽니다. 1개월 +44.0%이고 52주 고점과는 -1.3% 거리입니다. 둘 다 사이버보안 묶음입니다.',
    sourced: ['1,214억 달러', '상향이 6건', '1개월 +10.9%'], invented: ['2,000억'], orphans: ['1개월 +44.0%', '둘 다 사이버보안'], notice: 3 },
  { id: 'list-head-invented', eval: 'co-earnings-week', class: 'list head withheld leaves "둘 다 …" outside the list', reference: WEEK, ...WEEK_NAMES,
    answer: '### 다음 주 실적 일정\n- **12/11(목) 새벽**: 브로드컴(AVGO) 예상 EPS 1.87달러. 미국 장 마감 후 발표입니다.\n- **12/12(금) 새벽**: 코스트코(COST) 예상 EPS 4.95달러, 어도비(ADBE) 예상 EPS 5.40달러. 둘 다 미국 장 마감 후 발표입니다.',
    sourced: ['예상 EPS 1.87달러', '미국 장 마감 후 발표입니다'], invented: ['4.95달러'], orphans: ['둘 다 미국 장 마감 후'], notice: 2 },
  { id: 'ordinal-orphan', eval: 'ms-fg-onscreen', class: '"둘째," published after a withheld "첫째,"', reference: FG, entities: [],
    answer: '공포탐욕지수 40은 공포 구간의 위쪽입니다. 시나리오는 두 갈래입니다. 첫째, 지금 반등이 이어지면 지수는 62까지 오를 수 있습니다. 둘째, 주도주가 다시 흔들리면 VIX가 오르며 지수가 30대로 돌아갈 수 있습니다.',
    sourced: ['공포탐욕지수 40은', '주도주가 다시 흔들리면'], invented: ['62까지'], notice: 1 },
  { id: 'table-derived', eval: 'co-samsung-vs-hynix', class: 'a change cell computed from two prices of its own column', reference: KR_CLOSES, ...KR_NAMES,
    answer: '두 종목의 3개월 하락폭은 거의 같습니다.\n\n| 항목 | 삼성전자 | SK하이닉스 |\n|---|---|---|\n| 9/7 → 12/4 종가 | ₩270,000 → ₩188,800 (-30.1%) | ₩1,783,000 → ₩1,253,000 (-29.7%) |\n| 구간 고점 | ₩285,500 | ₩1,935,000 |\n| 구간 저점 | ₩169,000 | ₩1,022,000 |\n| 저점 대비 12/4까지 | +11.7% | +22.6% |\n| 구간 고점 대비 12/4 | -33.9% | -35.2% |\n| 고점 대비 예상 반등 | +15.0% | +9.9% |\n\n삼성전자는 저점 대비 25.0% 반등했습니다.',
    sourced: ['+11.7%', '+22.6%', '-33.9%', '-35.2%', '₩188,800 (-30.1%)'], invented: ['+15.0%', '+9.9%', '25.0% 반등'], notice: 3 },
  { id: 'pp-bp', eval: 'mac-cpi', class: 'a spread move in %p for a bp figure', reference: RATES, entities: [],
    answer: '10년물 금리는 20거래일 동안 0.18%p 올랐습니다. 2년물 금리는 20거래일 동안 0.35%p 올랐습니다.',
    sourced: ['0.18%p'], invented: ['0.35%p'], notice: 1 },
  { id: 'cap-as-price', eval: 'mf-theme-to-stocks', class: 'a cap in $B must not certify a share price of the same digits', reference: THEME, ...THEME_NAMES,
    answer: 'CrowdStrike(CRWD)의 시가총액은 $121.4B입니다. CrowdStrike(CRWD) 주가는 $121.4입니다.',
    sourced: ['$121.4B'], invented: ['주가는 $121.4'], notice: 1 },
  { id: 'notice-claims-written', eval: 'ms-today-home', class: 'claims the prose prints (rounded, as a fraction, as text) are dropped: no notice', reference: SPX, entities: [],
    answer: 'S&P 500은 12월 4일 종가 7,297로 하루 -1.47%였습니다.' + meta([
      { type: 'metric', metric: 'close', entity: '^GSPC', value: 7297.07, unit: 'point', asOf: '2026-12-04', source: 'app', evidenceIds: [], status: 'unverified', text: 'S&P 500 종가' },
      { type: 'percentage', metric: 'change', entity: '^GSPC', value: -0.0147, unit: 'percent', asOf: '2026-12-04', source: 'app', evidenceIds: [], status: 'unverified', text: 'S&P 500 하루 변화' },
      { type: 'text', text: 'S&P 500은 12월 4일 종가 7,297로 하루 -1.47%였습니다.' }]),
    sourced: ['7,297로 하루 -1.47%'], invented: [], notice: 0 },
  { id: 'notice-claim-unlisted', eval: 'ms-verdict-closed', class: 'a claim the prose does not print would have been listed: counted', reference: SPX, entities: [],
    answer: 'S&P 500은 12월 4일 종가 7,297.07이었습니다.' + meta([
      { type: 'metric', metric: 'close', entity: '^VIX', value: 33.3, unit: 'index', asOf: '2026-12-04', source: 'app', evidenceIds: [], status: 'unverified', text: 'VIX 종가' }]),
    sourced: ['7,297.07'], invented: ['33.3'], notice: 1 }
];

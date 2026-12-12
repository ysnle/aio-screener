// Source names and URLs left the face of the screens. Each screen keeps one folded
// "데이터 출처" note at its end so a reader who needs to check a number — an institutional user in particular —
// can still find the provider and series. Dates stay on the numbers themselves; only the provider moves here.
import { screenerRowsForRoot } from '../../data/selectors/interpretation.js';
import { AXIS_LABELS } from '../../domain/shared/market-vocabulary.js';

const QUOTES ='지수·환율·원자재 시세: Yahoo Finance (지연 시세, 판정은 직전 미국장 종가)';
const NEWS = '뉴스: Google News가 모은 매체별 기사 (제목과 매체명만 표시, 본문은 원문 링크)';
const TELEGRAM = '텔레그램: 공개 채널 4곳의 요약 (각 글은 원문 링크)';
const FRED = '미국 금리·물가·고용: FRED(세인트루이스 연준), BLS, BEA, 미 재무부 공식 고시';
const SEC = '기업 재무: SEC EDGAR XBRL 공시 (연간 10-K, 분기 10-Q)';
// run-5 (skeptic #8): 재무 공시 also shows consensus EPS, Forward PER and the 4-week revisions; their provider was not listed.
const CONSENSUS = '컨센서스 EPS·Forward PER·최근 4주 추정치 상향·하향: Nasdaq 공개 실적 전망(Zacks 컨센서스, 조정 EPS 기준, 점수에 쓰지 않는 참고값)';

export const PAGE_SOURCES = Object.freeze({
  home: [QUOTES, '시장 판정·지난 마감 이후 변화: 종가 기록으로 자체 계산', '일정: BLS·BEA·연준 공식 일정과 거래소 규칙(만기·휴장)', NEWS],
  briefing: [QUOTES, FRED, '하이일드 스프레드: ICE BofA OAS (FRED)', '일정: BLS·BEA·연준 공식 일정과 거래소 규칙(만기·휴장)'],
  'market-news': [NEWS, TELEGRAM],
  // The two screens that kept providers only in card hovers (unreachable on a phone).
  breadth: [
    '시장 폭 지표: 스크리너 유니버스(미국 개별 주식, ETF 제외)의 수정 종가로 자체 계산, 종목마다 같은 무게로 세며 거래소 전체 집계가 아닙니다',
    '정의 관례: 40일선 위 종목 비율은 Worden T2108 계열 지표와 같은 정의, 분배일은 윌리엄 오닐의 관례',
    'S&P 500 지수: Yahoo Finance 일봉'
  ],
  sentiment: [
    '공포·탐욕 지수: CNN Fear & Greed Index',
    '변동성 구조: Cboe VIX·VIX3M 일별 종가 (Yahoo Finance)',
    '고위험 회사채 금리차: ICE BofA 하이일드 OAS (FRED)',
    'AAII 개인 설문: 미국 개인투자자협회(AAII) 주간 설문, 장기 평균은 AAII 공표값(1987년 이후)',
    '심리 판정 구성 요소: 위 공개 자료로 자체 계산'
  ],
  // the per-axis provider lines of the old opened rows (market-regime.js AXIS_SOURCES) are listed here only.
  signal: ['추세: S&P 500·나스닥 100·나스닥 종합·러셀 2000 일봉 종가 (Yahoo Finance)', '시장 폭: 스크리너 유니버스 구성 종목의 수정 종가로 자체 계산', '변동성: VIX·VIX3M (Cboe, Yahoo Finance 경유)', '금리: 미 재무부 국채 수익률 (FRED DGS2·DGS10)', '신용: ICE BofA 하이일드 OAS (FRED), CNN Fear & Greed', `${AXIS_LABELS.commodities}·${AXIS_LABELS.korea}: 달러 지수·WTI·금 선물, 원/달러·엔/달러·코스피 (Yahoo Finance)`, '심리: 자체 종합 심리 지표 구성 요소 (S&P 500·VIX·TLT·스크리너 등락 종목·FRED OAS)', 'AI·반도체 집중: SOXX·동일가중 S&P 500 RSP 일봉 종가 (Yahoo Finance)'],
  // the per-factor data lines of the old opened factor rows (macro-board.js) are listed here only.
  macro: [FRED, '고용·소비: BLS 고용 보고서, Census 소매판매 (FRED)', '물가: BEA PCE, BLS CPI (FRED)', '정책금리·회의 일정: 연방준비제도 FOMC, 2년물·10년물 미 재무부 (FRED)', '하이일드 스프레드: ICE BofA OAS (FRED)', 'WTI·금·달러 지수: 선물·지수 종가 (Yahoo Finance)', CONSENSUS, '한국 기준금리·환율: 한국은행 경제통계시스템(ECOS)', '한국 물가·경기: 국가통계포털(KOSIS)'],
  fxbond: ['국채 수익률 곡선: 미 재무부 일별 par curve', '1개월 전 곡선: FRED H.15 국채 고정만기 금리 (DGS2·DGS5·DGS10·DGS20·DGS30)', '금리차·실질금리·기대인플레이션·기간 프리미엄: FRED (T10Y3M, DFII10, T10YIE, THREEFYTP10)', '테일러 준칙 입력: FRED (PCEPILFE, UNRATE, NROU, FEDTARMDLR, DFEDTARL·DFEDTARU)', '하이일드 스프레드: ICE BofA OAS (FRED)', '환율·달러 지수: Yahoo Finance', '미·일·미·한 금리차: OECD 장기금리 월평균 (FRED IRLTLT01US·JP·KR)', '국채 입찰 결과: 미 재무부 TreasuryDirect'],
  themes: [
    '섹터·테마 ETF와 종목 일봉: Yahoo Finance (상대강도는 자체 계산)',
    'S&P 500 지도 넓이: iShares IVV 일별 보유 비중(지수 비중 근사), 기간 수익률은 기간 시작 비중으로 역산',
    '지수 이익 전망: Nasdaq·Zacks 컨센서스(조정 EPS), iShares IVV 보유 비중, 실질금리 FRED DFII10',
    'AI 설비투자 배분: BNP Paribas 추정(2026-08), a16z State of Markets II(2026-09-30) 인용, 부품 납기: TrendForce(2026-09-14)'
  ],
  // v58.74 (text audit): one fold serves 미국 and 한국 tickers, so each line names the market it applies to.
  ticker: ['가격: Yahoo Finance 시세와 일봉 종가', '사업: 회사별 조사 노트(회사 공시·실적 발표·IR 자료를 날짜와 함께 인용, 각 근거는 회사의 데이터 출처 접힘)',
    '밸류체인 안의 자리: AIO AI 밸류체인 지도와 회사 이야기에서 모은 고객·공급 연결, 자본순환은 계약·공시·보도 원문',
    '기업 재무: 미국 종목은 SEC EDGAR XBRL 공시(연간 10-K, 분기 10-Q), 한국 종목은 DART 사업보고서', CONSENSUS,
    '회사 이야기가 없는 종목: 종목 등록 정보의 분류·섹터·업종과 출처가 있는 회사 설명만 표시'],
  // The 한국 시장 fold is shown to everyone, so the chart screen names its sources too.
  // Chart-scale 2026-11-19: the 시장 지수 일봉 cards draw without the library's on-chart logo, so the attribution is here.
  charts: ['시장 지수 일봉: Yahoo Finance 일봉', '차트 그리기: TradingView Lightweight Charts (Apache-2.0, https://www.tradingview.com/)'],
  technical: ['종목 차트: Yahoo Finance 일봉', '코스피·코스닥 종가: Yahoo Finance 일봉(마감된 한국 거래일), 50일선·200일선·1년 고저는 자체 계산'],
  fundamental: [SEC, CONSENSUS],
  screener: ['가격 팩터(수익률·추세·변동성): Yahoo Finance 수정 종가로 자체 계산', SEC, '종목별 원시 가격은 공개 데이터에 싣지 않습니다'],
  portfolio: ['보유 내역·통화별 현금: 이 브라우저에 저장된 사용자 입력', QUOTES, '현금 합계 환산: 앱이 게시한 원/달러 직전 종가(Yahoo Finance KRW=X 일봉) 또는 사용자가 선언한 환율'],
  masters: ['13F·13D/13G: SEC EDGAR 공시 원문', '운용 규모: 각 운용사 공식 자료'],
  principles: ['각 노트의 근거와 가정은 본문의 "근거와 가정 보기"에 있습니다'],
  atlas: ['각 분야의 근거는 본문의 "근거와 가정 보기"에 있습니다']
});

// The fold also says what the screen reads through — each lens's question, the reading it
// encodes, today's basis date and coverage, and what it cannot tell (src/domain/narrative/lens-registry.js); the provider
// list below it is unchanged.
const ROUTE_NAMES = Object.freeze({ charts: '기술적 분석', breadth: '시장 폭', sentiment: '투자 심리', fxbond: '금리와 환율', briefing: '브리핑', macro: '매크로',
  themes: '테마와 섹터', screener: '스크리너', signal: '시장 상태' });

function lensInputs(root) {
  return {
    history: Array.isArray(root?._aioHistory) ? root._aioHistory : [], macroHistory: root?._aioMacroHistory || null,
    screenerRows: screenerRowsForRoot(root), eventBriefs: root?._aioEventBriefs || null, consensus: root?._aioConsensusEstimates || null,
    scenarioState: root?._aioScenarioState || null, nowMs: Date.now()
  };
}

function lensList(doc, routeId, reads) {
  const list = doc.createElement('ul');
  list.className = 'page-lenses';
  for (const lens of reads) {
    const item = doc.createElement('li');
    const head = doc.createElement('p');
    head.className = 'page-lens__head';
    const name = doc.createElement('b');
    name.textContent = lens.label;
    head.append(name, doc.createTextNode(` ${lens.question}`));
    const basis = [lens.asOf ? `기준 ${lens.asOf}` : null, lens.scope, lens.late].filter(Boolean).join(' · ');
    if (basis) { const span = doc.createElement('span'); span.className = `page-lens__basis${lens.late ? ' is-late' : ''}`; span.textContent = basis; head.append(span); }
    const reading = doc.createElement('p');
    reading.className = 'page-lens__line';
    reading.textContent = `${lens.reading} 자료: ${lens.data.join(', ')}.`;
    const limits = doc.createElement('p');
    limits.className = 'page-lens__line is-limit';
    limits.textContent = `한계: ${lens.limits.join(' ')}`;
    item.append(head, reading, limits);
    if (lens.home !== routeId && ROUTE_NAMES[lens.home]) {
      const link = doc.createElement('button');
      link.type = 'button';
      link.className = 'flow-next-link page-lens__link';
      link.dataset.action = 'showPage';
      link.dataset.arg = lens.home;
      link.textContent = `근거 → ${ROUTE_NAMES[lens.home]}`;
      item.append(link);
    }
    list.append(item);
  }
  return list;
}

// The lens list sits inside the closed fold, so the registry (lens-registry.js) loads when the fold opens, not with the
// boot set; pointing at or focusing the summary starts the load first. Every screen with lenses (PAGE_LENSES) has
// provider rows here, so the fold exists before the registry does.
const lensRegistry = () => import('../../domain/narrative/lens-registry.js');
const lensPainters = new WeakMap();

export function renderPageSources(doc, routeId) {
  const page = doc?.getElementById?.(`page-${routeId}`);
  const rows = PAGE_SOURCES[routeId];
  const root = doc?.defaultView || globalThis;
  if (!page || !rows) return null;
  let fold = page.querySelector(':scope > details.page-sources');
  if (!fold) {
    fold = doc.createElement('details');
    fold.className = 'page-sources';
    fold.dataset.foldKind = 'sources'; // one of the three permitted folds (scripts/ci-fold-kind-check.mjs)
    const summary = doc.createElement('summary');
    summary.textContent = '데이터 출처';
    fold.append(summary);
    const list = doc.createElement('ul');
    list.className = 'page-sources__providers';
    for (const row of rows) {
      const item = doc.createElement('li');
      item.textContent = row;
      list.append(item);
    }
    fold.append(list);
    page.append(fold);
  }
  if (!lensPainters.has(fold)) {
    const summary = fold.querySelector(':scope > summary');
    // Coverage moves with the loaded data, so the list is read again on every open and every visit with the fold open.
    const paint = () => lensRegistry().then(({ pageLensReads }) => {
      if (!fold.open) return;
      const reads = pageLensReads(routeId, lensInputs(root));
      fold.querySelector(':scope > .page-lenses')?.remove();
      if (reads.length) summary?.after(lensList(doc, routeId, reads));
    }).catch(() => {});
    lensPainters.set(fold, paint);
    fold.addEventListener('toggle', () => { if (fold.open) paint(); });
    const warm = () => { lensRegistry().catch(() => {}); };
    summary?.addEventListener('pointerenter', warm, { once: true });
    summary?.addEventListener('focus', warm, { once: true });
  }
  if (fold.open) lensPainters.get(fold)();
  return fold;
}

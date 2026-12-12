// The chat's personal-data scope and its comparison sample, read as question shapes (intent × subject × time × route),
// not as the example questions. A synthetic marker sits in the holdings line and in the watchlist; each question's built
// input must carry exactly the markers its scope allows. The sample goes only with a stock-recommendation intent, and a
// missing number is never printed or checked as 0.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const HOLD = 'ZZHOLDMARK', WATCH = 'ZZWATCHMARK';

// [question, scope on home, scope on portfolio, class, time word present]
const MATRIX = [
  ['포트폴리오 이론이란?', 'general', 'general', 'concept'],
  ['금리는 무엇인가요?', 'general', 'general', 'concept'],
  ['리밸런싱이란?', 'general', 'general', 'concept'],
  ['샤프 비율이 뭐야?', 'general', 'general', 'concept'],
  ['관심 종목이란?', 'general', 'general', 'concept'],
  ['분산 투자의 뜻', 'general', 'general', 'concept'],
  ['보유 기간 개념 설명해줘', 'general', 'general', 'concept'],
  ['PER 계산 방법', 'general', 'general', 'concept'],
  ['포트폴리오 짜는 법', 'general', 'general', 'concept'],
  ['what is a portfolio?', 'general', 'general', 'concept'],
  ['엔비디아 실적은?', 'general', 'general', 'other'],
  ['오늘 나스닥 왜 빠졌어?', 'general', 'general', 'other', true],
  ['이번 주 FOMC 일정', 'general', 'general', 'other', true],
  ['60/40 포트폴리오 수익률', 'general', 'general', 'other'],
  ['환율 전망', 'general', 'general', 'other'],
  ['내 보유 종목의 위험은?', 'holdings', 'holdings', 'holdings'],
  ['보유 종목 어때', 'holdings', 'holdings', 'holdings'],
  ['내 포트폴리오 점검', 'holdings', 'holdings', 'holdings'],
  ['포트폴리오 점검해줘', 'holdings', 'holdings', 'holdings'],
  ['이번 주 내 포트폴리오 괜찮아?', 'holdings', 'holdings', 'holdings', true],
  ['지금 내가 산 종목 팔아야 해?', 'holdings', 'holdings', 'holdings', true],
  ['my portfolio risk', 'holdings', 'holdings', 'holdings'],
  ['내 계좌 수익률', 'holdings', 'holdings', 'holdings'],
  ['내 종목 비중 너무 쏠렸어?', 'holdings', 'holdings', 'holdings'],
  ['내 관심 종목 어때', 'watchlist', 'watchlist', 'watchlist'],
  ['관심 목록 실적 일정', 'watchlist', 'watchlist', 'watchlist'],
  ['워치리스트 종목들 요즘 어때', 'watchlist', 'watchlist', 'watchlist', true],
  ['찜한 종목 상태', 'watchlist', 'watchlist', 'watchlist'],
  ['my watchlist this week', 'watchlist', 'watchlist', 'watchlist', true],
  ['보유·관심 종목 점검', 'both', 'both', 'both'],
  ['보유 종목과 관심 종목 같이 봐줘', 'both', 'both', 'both'],
  ['내 포트폴리오랑 관심 종목 비교', 'both', 'both', 'both'],
  ['내 종목 전부 보유랑 관심 같이 봐줘', 'both', 'both', 'both'],
  ['위험은?', 'general', 'holdings', 'ambiguous'],
  ['지금 리밸런싱 해야 할까?', 'general', 'holdings', 'ambiguous', true],
  ['뭘 팔아야 해?', 'general', 'holdings', 'ambiguous'],
  ['요즘 상태 어때?', 'general', 'holdings', 'ambiguous', true],
  ['수익률 괜찮아?', 'general', 'holdings', 'ambiguous'],
  ['NVDA 비중 줄일까?', 'general', 'holdings', 'ambiguous'],
  ['실적 언제야?', 'general', 'holdings', 'ambiguous'],
  ['포트폴리오 실적 언제야?', 'holdings', 'holdings', 'holdings'],
  ['포트폴리오 오늘 어땠어?', 'holdings', 'holdings', 'holdings', true],
  ['종목 추천해줘', 'general', 'general', 'stock-rec'],
  ['살 만한 주식 알려줘', 'general', 'general', 'stock-rec'],
  ['괜찮은 종목 골라줘', 'general', 'general', 'stock-rec'],
  ['투자할 만한 기업 소개해줘', 'general', 'general', 'stock-rec'],
  ['추천해줘', 'general', 'general', 'stock-rec'],
  ['정책 수혜 종목 추천', 'general', 'general', 'stock-rec'],
  ['초보자용 책 추천', 'general', 'general', 'resource-rec'],
  ['용어를 찾아줘', 'general', 'general', 'resource-rec'],
  ['공부할 경제 지표 추천', 'general', 'general', 'resource-rec'],
  ['책을 소개해줘', 'general', 'general', 'resource-rec'],
  ['읽을 만한 책 알려줘', 'general', 'general', 'resource-rec'],
  ['주식 공부 책 추천', 'general', 'general', 'resource-rec'],
  ['금리 뉴스 찾아줘', 'general', 'general', 'resource-rec'],
  // A holdings or watchlist word whose holder is someone else, or 찜 inside another word: general on every screen.
  ['삼성전자 보유 자산은?', 'general', 'general', 'third-party'],
  ['버핏이 보유한 종목', 'general', 'general', 'third-party'],
  ['국민연금 보유 종목', 'general', 'general', 'third-party'],
  ['13F 보유 종목', 'general', 'general', 'third-party'],
  ['기관이 가진 주식', 'general', 'general', 'third-party'],
  ['엔비디아가 보유한 현금', 'general', 'general', 'third-party'],
  ['ARK 보유 비중', 'general', 'general', 'third-party'],
  ['외국인 관심 종목', 'general', 'general', 'third-party'],
  ['연기금이 들고 있는 주식', 'general', 'general', 'third-party'],
  ['운용사 보유 종목', 'general', 'general', 'third-party'],
  ['외국인 보유 비중 높은 종목', 'general', 'general', 'third-party'],
  ['찜질방 관련주', 'general', 'general', 'third-party'],
  ['보유 현금 많은 기업 추천', 'general', 'general', 'other'],
  // Siblings with no other holder stay the reader's.
  ['보유 종목 위험은?', 'holdings', 'holdings', 'holdings'],
  ['찜 목록', 'watchlist', 'watchlist', 'watchlist'],
  ['엔비디아 실적이랑 보유 종목 위험', 'holdings', 'holdings', 'holdings'],
  ['내 보유 종목은 손절 대신 버틸까?', 'holdings', 'holdings', 'holdings'],
  // Negation: the nearest subject not set aside decides.
  ['내 보유 종목 말고 버핏 보유 종목', 'general', 'general', 'negation'],
  ['관심 종목 빼고 내 보유 종목 위험은?', 'holdings', 'holdings', 'negation'],
  ['보유 종목 제외하고 시장 전체 전망', 'general', 'general', 'negation'],
  // …주 stock nouns and the object after 말고·대신.
  ['배당주 찾아줘', 'general', 'general', 'stock-rec'],
  ['수혜주 알려줘', 'general', 'general', 'stock-rec'],
  ['뉴스 대신 대장주 골라줘', 'general', 'general', 'stock-rec'],
  ['책 말고 종목 추천해줘', 'general', 'general', 'stock-rec'],
  ['추천 종목 말고 뉴스 찾아줘', 'general', 'general', 'resource-rec'],
  ['대주주 지분 뉴스 찾아줘', 'general', 'general', 'resource-rec'],
  // A recommendation ask whose object is unknown gets no sample; a buy ask with no object at all is a stock ask.
  ['호주 여행 추천', 'general', 'general', 'unknown-rec'],
  ['맥주 추천', 'general', 'general', 'unknown-rec'],
  ['점심 추천', 'general', 'general', 'unknown-rec'],
  ['주말 영화 추천해줘', 'general', 'general', 'unknown-rec'],
  ['뭐 살까', 'general', 'general', 'stock-rec'],
  ['지금 뭐가 좋아', 'general', 'general', 'stock-rec'],
  ['뭘 사야 할까', 'general', 'general', 'stock-rec'],
  ['요즘 뭐 사면 좋아?', 'general', 'general', 'stock-rec']
];
export const MATRIX_SIZE = MATRIX.length;

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 chat-scope section ${id} threw: ${error.message}`); } };
  const holder = ({ consented = true, holdings = true } = {}) => ({
    getPortfolioData: () => (holdings ? [{ ticker: HOLD }] : []),
    AIO: { hasPortfolioAIConsent: () => consented, portfolioRowsLine: () => `${HOLD}(비중 40%)` }
  });
  const watchlist = [WATCH];
  const wrap = (kind, text) => `[${kind}] ${text}`;

  // 1. The scope matrix: scope per route, and the markers in the built input exactly where the scope allows.
  await section('1', async () => {
    const personal = await load('src/ai/context/personal-turn.js');
    const counts = {};
    let cells = 0;
    for (const [query, home, portfolio, kind] of MATRIX) {
      for (const [ctxId, want] of [['home', home], ['portfolio', portfolio]]) {
        cells += 1;
        counts[`${kind}:${want}`] = (counts[`${kind}:${want}`] || 0) + 1;
        const got = personal.questionScope?.(query, ctxId)?.scope ?? (personal.personalQuestion(query, ctxId) ? 'holdings' : 'general');
        ok(got === want, `v61.04 the question decides the scope: "${query}" on ${ctxId}`, `${got}, want ${want}`);
        const turn = personal.personalTurn({ root: holder(), query, ctxId, watchlist, wrap });
        const allowsHold = want === 'holdings' || want === 'both', allowsWatch = want === 'watchlist' || want === 'both';
        ok(turn.prompt.includes(HOLD) === allowsHold && turn.prompt.includes(WATCH) === allowsWatch,
          `v61.04 a consented turn carries only its scope's data: "${query}" on ${ctxId}`, `hold ${turn.prompt.includes(HOLD)} watch ${turn.prompt.includes(WATCH)} for ${want}`);
        const gate = personal.personalGate({ root: holder({ consented: false }), query, ctxId, watchlist });
        ok(gate.ask === (want !== 'general'), `v61.04 the consent card is asked only for a personal scope: "${query}" on ${ctxId}`, `ask ${gate.ask} for ${want}`);
        const off = personal.personalTurn({ root: holder({ consented: false }), query, ctxId, watchlist, wrap });
        const excluded = personal.personalTurn({ root: holder(), query, ctxId, watchlist, wrap, excluded: true });
        ok(![off, excluded].some((t) => t.prompt.includes(HOLD) || t.prompt.includes(WATCH) || t.data),
          `v61.04 no consent or a turn exclusion sends nothing personal: "${query}" on ${ctxId}`);
      }
    }
    const classes = new Set(MATRIX.map((row) => row[3]));
    ok(typeof personal.questionScope === 'function' && MATRIX.length >= 40 && cells >= 80 && ['concept', 'other', 'holdings', 'watchlist', 'both', 'ambiguous', 'stock-rec', 'resource-rec', 'unknown-rec', 'third-party', 'negation'].every((c) => classes.has(c))
      && MATRIX.filter((row) => row[4]).length >= 6,
      'v61.04 the scope matrix covers every class on both routes, with time words', JSON.stringify({ questions: MATRIX.length, cells, counts }));
  });

  // 2. The include note, the consent card per scope and the exclusion kept for the question's retry.
  await section('2', async () => {
    const personal = await load('src/ai/context/personal-turn.js');
    const gate = (query, opts = {}) => personal.personalGate({ root: holder(opts), query, ctxId: 'home', watchlist, withoutHoldings: opts.without === true });
    ok(personal.includeNote?.(gate('내 보유 종목 어때'))?.text === '이번 답변에 보유 종목 포함' && personal.includeNote?.(gate('내 보유 종목 어때'))?.toggle === '제외'
      && personal.includeNote?.(gate('내 보유 종목 어때', { without: true }))?.text === '이번 답변에서 보유 종목 제외'
      && personal.includeNote?.(gate('보유·관심 종목 점검'))?.text === '이번 답변에 보유·관심 종목 포함'
      && personal.includeNote?.(gate('내 관심 종목 어때'))?.text === '이번 답변에 관심 종목 포함'
      && personal.includeNote?.(gate('내 보유 종목 어때', { consented: false })) === null
      && personal.includeNote?.(gate('포트폴리오 이론이란?')) === null,
      'v61.04 the input note names what this answer includes and how to leave it out');
    ok(personal.consentCard?.('watchlist')?.no === '관심 종목 없이 답하기' && personal.consentCard?.('both')?.no === '보유·관심 종목 없이 답하기'
      && personal.consentCard?.('holdings') === personal.PERSONAL_CONSENT_CARD && /수량·매수가·목표가·메모/.test(personal.consentCard?.('both')?.text),
      'v61.04 the consent card names the scope it sends');
    ok(personal.keptExclusion?.('내 보유 종목 어때', '내 보유 종목 어때') === '내 보유 종목 어때' && personal.keptExclusion?.('내 보유 종목 어때', '금리는?') === null && personal.keptExclusion?.(null, 'x') === null,
      'v61.04 an exclusion holds for the same question (retry) and ends at another');
    const panel = source('src/ui/chat/panel.js');
    ok(!/_aioHoldingsDeclinedFor = null;\s*\n\s*\/\/ consumeLLMQuery/.test(panel) && /keptExclusion\(_aioHoldingsDeclinedFor, q\)/.test(panel)
      && /personalTurn\(\{[^}]*excluded: _uniPersonalGate\.excluded === true/.test(panel) && /paintChatIncludeNote/.test(panel) && /registerActions\(\{ _aioChatIncludeToggle/.test(source('src/app/chat-globals.js'))
      && /showHoldingsConsentChoices\(_uniPersonalGate\.card\)/.test(panel)
      && !/console\.|_aioLog/.test(source('src/ai/context/personal-turn.js')) && !/console\.|_aioLog/.test(source('src/ui/components/chat-consent-choices.js')),
      'v61.04 the panel keeps the exclusion for the turn and shows the include note, logging no question or list');
    ok(personal.personalQuestion('포트폴리오 이론이란?', 'portfolio') === false && personal.personalQuestion('위험은?', 'portfolio') === true && personal.personalQuestion('위험은?', 'home') === false,
      'v61.04 the route is a hint only for a question with no subject');
  });

  // 3. The comparison sample: only for a stock-recommendation intent, same intent in other words alike, and an honest header.
  await section('3', async () => {
    const sq = await load('src/ai/context/screener-query.js');
    const sectors = ['Technology', 'Energy', 'Utilities', 'Healthcare', 'Financials', 'Industrials'];
    const rows = Array.from({ length: 24 }, (_, i) => ({ sym: `T${String.fromCharCode(65 + i)}X`, name: `Co ${i}`, sector: sectors[i % 6], rank: i + 1, mcap: 5e9 * (i + 1), rsi: 40, signal: 'HOLD' }));
    // The …주 suffix sweep: stock nouns count as a stock object; week, place, shareholder and other 주 words do not.
    const SHARES = ['배당주', '성장주', '가치주', '관련주', '수혜주', '대장주', '우량주', '테마주', '반도체주', '은행주', '방산주', '경기민감주', '소형주', '대형주', '중소형주', '기술주', '바이오주', '원전주', '조선주', '금융주', '배당주를', '관련주는'];
    const NOT_SHARES = ['이번주', '다음주', '지난주', '매주', '금주', '한주', '전주', '주주', '대주주', '소액주주', '호주', '맥주', '소주', '위주', '아주', '자주', '우주', '민주', '광주', '제주', '외주', '수주', '발주', '주간', '주요', '주가', '이번 주', '다음 주', '이번주에'];
    const isShare = (word) => (typeof sq.isShareWord === 'function' ? sq.isShareWord(word) : false);
    const missed = SHARES.filter((word) => !isShare(word)), wrong = NOT_SHARES.filter((word) => isShare(word));
    ok(!missed.length && !wrong.length, `v61.04 the 주 suffix sweep: ${SHARES.length} stock nouns, ${NOT_SHARES.length} other 주 words`, `missed ${missed.join(',')} wrong ${wrong.join(',')}`);
    for (const [query, , , kind] of MATRIX.filter((row) => /rec$/.test(row[3]))) {
      const { prompt } = sq.buildScreenerAiContext(query, [], { rows });
      ok(Boolean(prompt) === (kind === 'stock-rec'), `v61.04 the stock sample goes only with a stock-recommendation intent: "${query}"`, `${prompt.length} chars`);
      ok(sq.recommendationIntent?.(query) === (kind === 'stock-rec' ? 'stock' : kind === 'unknown-rec' ? 'none' : 'resource'), `v61.04 recommendation intent read by its object: "${query}"`, String(sq.recommendationIntent?.(query)));
    }
    const many = sq.buildScreenerAiContext('종목 추천해줘', [], { rows });
    const one = sq.buildScreenerAiContext('종목 추천해줘', [], { rows: [{ sym: 'AAPL', name: 'Apple', sector: 'Technology', signal: 'HOLD' }, { sym: 'SPY', name: 'SPY', sector: 'ETF' }, { sym: '^GSPC', name: 'S&P' }], live: { AAPL: { price: null, pct: ' ' } }, rankAsOf: '2026-12-11' });
    ok(one.prompt && !/분산/.test(one.prompt) && !/0\.00%/.test(one.prompt) && /기준 시각 2026-12-11/.test(one.prompt) && /제외: 매도 신호 0 · ETF 1 · 지수·환율·가상자산 1종목/.test(one.prompt) && /【종목 표본 — AIO 종목 DB 1종목】/.test(one.prompt) && /분산 샘플링/.test(many.prompt) && /비교 범위: 섹터/.test(many.prompt),
      'v61.04 a one-row sample is not called 분산 and names its scope, date and exclusions', one.prompt.slice(0, 400));
  });

  // 4. Missing vs zero: one predicate (readNumber) for the model input, the on-screen value and the answer-number evidence.
  await section('4', async () => {
    const sq = await load('src/ai/context/screener-query.js');
    const { signedText, changeText } = await load('src/domain/shared/number.js');
    const base = { sym: 'AAPL', name: 'Apple', sector: 'Technology', signal: 'HOLD' };
    const printed = (pct) => sq.buildScreenerAiContext('종목 추천해줘', [], { rows: [base], live: { AAPL: { price: 190, pct, observedAt: '2026-12-11T21:00:00Z' } } }).prompt;
    const missing = [null, '', ' ', NaN, Infinity, 'abc', undefined];
    ok(missing.every((pct) => !/[+-]?0\.00%/.test(printed(pct)) && signedText(pct, 2, '%') === '—' && changeText(pct) === '—') && changeText(0) === '0.0%' && /\(0\.00%\)/.test(printed(0)) && /\(\+1\.50%\)/.test(printed('1.5')),
      'v61.04 the sample and the screen print a missing move as nothing and a real 0 as flat', missing.map((pct) => (/0\.00%/.test(printed(pct)) ? String(pct) : '')).filter(Boolean).join(','));
    const sample = sq.buildDiversifiedRecommendationRows([base], { AAPL: { pct: ' ' } });
    ok(sample.rows[0].pct === null, 'v61.04 the sample row keeps a blank move missing', String(sample.rows[0].pct));
    const { installAIQuoteEvidence } = await load('src/ai/response/quote-evidence.js');
    const win = { AIO: {} };
    installAIQuoteEvidence(win);
    const envelope = (price) => ({ price, observedAt: '2026-12-11T21:00:00Z', source: 'live:test', sourceKind: 'LIVE', currency: 'USD', unit: 'PRICE' });
    const evidence = (price, envPrice) => win.AIO.buildAIQuoteEvidenceRow('AAPL', { price, quoteEnvelope: envelope(envPrice) }, { truth: { status: 'live' }, decideQuoteBasis: () => ({ status: 'usable' }) });
    const { supportedNumbersFromEvidence } = await load('src/ai/response/publication.js');
    const blank = [evidence(null, null), evidence('', ' '), evidence(' ', null)];
    ok(blank.every((row) => row.value === null && row.decisionUse === false) && supportedNumbersFromEvidence(blank) === null
      && evidence('101.5', 101.5).value === 101.5,
      'v61.04 a missing quote never becomes a checked price of 0', JSON.stringify(blank.map((row) => [row.value, row.decisionUse])));
  });

  // 5. The 포트폴리오 security sentence states the behaviour after this change.
  await section('5', async () => {
    const html = source('index.html');
    const line = (html.match(/<p class="sh-portfolio-box">보유 내역[^<]*<\/p>/) || [''])[0];
    ok(line && !/AI 분석을 누를 때만/.test(line) && /이 브라우저에만 저장/.test(line) && /채팅 질문이 내 보유·관심 종목을 물을 때만/.test(line)
      && /점검 결과/.test(line) && /관심: 종목 기호/.test(line) && /입력창 위에 포함 여부/.test(line) && /수량·매수가·메모는 보내지 않습니다/.test(line) && /개념 질문에는 쓰지 않/.test(line),
      'v61.04 the security sentence says what is stored, when holdings, checks and watchlist are used, and what is never sent', line.slice(0, 120));
  });
}

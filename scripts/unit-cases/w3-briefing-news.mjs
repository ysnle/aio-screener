// v61.02 review stream w3-briefing-news (REVIEW-HANDOFF-v6101 A-04, A-10, C-13, C-10, the 브리핑 자산 line): each case is
// a line the 12/10–12/11 screens printed and the rule that now owns it.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (file) => readFileSync(path.join(root, file), 'utf8');

  const { FACE_TERMS } = await load('src/domain/content/face-terms.js');
  const baseTerm = new RegExp(FACE_TERMS.find(({ id }) => id === 'base').pattern);
  ok(baseTerm.test('초기 베이스') && !baseTerm.test('기업용 데이터베이스'), '차트 용어와 데이터베이스 구분');

  const { guidanceRead } = await load('src/domain/briefing/earnings-summary.js');
  const segment = { label: '2분기 클라우드 매출 가이던스', value: '70%' };
  const total = { label: '2분기 total revenues 가이던스(USD)', value: 'between 12% and 16% in USD', quote: 'Total revenues are expected to grow between 12% and 16% in USD.' };
  for (const guidance of [[segment, total], [total, segment]]) {
    const line = guidanceRead({ symbol: 'TEST', guidance }).text;
    ok(line.includes('12~16%') && line.includes('달러') && !line.includes('70%'), '사업부와 전사 매출 전망 구분', line);
  }
  ok(!guidanceRead({ guidance: [segment] }).text, '사업부 단독 전망은 전사 전망으로 표시하지 않음');

  // A-04: the channel card said "실적은 예상 상회 7곳, 하회 0곳" while 발표's checked briefs put Costco and Adobe below the
  // estimate. The tally is counted from the rows the card prints (a mixed quarter in its own class), and a quarter a checked
  // brief summarises is the brief's, not the channel's.
  const ce = await load('src/domain/news/channel-earnings.js');
  const signals = [
    { kind: 'earnings', date: '2026-12-11', ticker: 'PL', revenue: 'beat', eps: 'beat' },
    { kind: 'earnings', date: '2026-12-11', ticker: 'COST', revenue: 'beat', eps: 'beat' },
    { kind: 'earnings', date: '2026-12-10', ticker: 'MIXD', revenue: 'beat', eps: 'miss' },
    { kind: 'earnings', date: '2026-12-10', ticker: 'MISS', revenue: 'miss', eps: 'inline' },
    { kind: 'earnings', date: '2026-12-09', ticker: 'FLAT', revenue: 'inline', eps: null },
    { kind: 'pt', date: '2026-12-10', ticker: 'NVDA', direction: 'raise' }
  ];
  const briefs = { briefs: [{ kind: 'earnings', symbol: 'COST', eventDate: '2026-12-10' }, { kind: 'earnings', symbol: 'OLD', eventDate: '2026-11-01' }] };
  const owned = ce.channelSignalsOwned(signals, briefs);
  ok(!owned.some((s) => s.ticker === 'COST') && owned.some((s) => s.kind === 'pt') && owned.length === signals.length - 1,
    'v61.02 a quarter a checked brief summarises leaves the channel rows; other kinds stay', owned.map((s) => s.ticker).join());
  const { rows, tally } = ce.channelEarnings(owned);
  const byRow = { beat: 0, miss: 0, mixed: 0, inline: 0 };
  for (const row of rows) byRow[ce.quarterClass(row.signal.revenue, row.signal.eps)] += 1;
  ok(tally.total === rows.length && ['beat', 'miss', 'mixed', 'inline'].every((cls) => tally[cls] === byRow[cls]) && tally.beat + tally.miss + tally.mixed + tally.inline === rows.length,
    'v61.02 the earnings tally equals the count of the row verdicts', JSON.stringify(tally));
  ok(tally.mixed === 1 && tally.miss === 1 && tally.beat === 1 && tally.inline === 1, 'v61.02 a mixed quarter is its own class, never a beat or a miss', JSON.stringify(tally));
  ok(ce.tallyClause(tally) === '실적은 예상 상회 1곳, 하회 1곳, 엇갈림 1곳, 부합 1곳' && ce.earningsRowText(signals[2]).includes('엇갈림'),
    'v61.02 the tally clause and the mixed row say 엇갈림', ce.tallyClause(tally));
  ok(/channelSignalsOwned\(root\?\.AIO_TELEGRAM_SIGNALS, briefs\)/.test(source('src/ui/pages/news.js')), 'v61.02 뉴스 passes the channel card only the quarters no brief owns');

  // A-10: a reason that names only the kind of its source ("보도", "관련 보도", "외 5건") prints nothing.
  const rt = await load('src/domain/news/reason-text.js');
  ok(rt.reportTopic('신제품 출시를 연기했다는 보도를 부인').includes('부인'), '발표 부인을 사실로 바꾸지 않음');
  ok(rt.reportTopic('신제품 기능을 연기했다고 밝혔다').includes('연기') && rt.reportTopic('신제품 기능을 출시했다') === '신제품 기능을 출시했다', '발표와 연기 구별');
  ok(['보도', ' 관련 보도 ', '언론 보도 외 5건', '외 5건', '', null, '미확인 보도.'].every((text) => rt.isKindOnlyReason(text))
    && !['계약·제휴 보도', '금리 인상 우려 보도', '시장 전반 하락에 하드웨어·기기 동반 하락'].some((text) => rt.isKindOnlyReason(text)),
  'v61.02 a kind-only reason is no reason; a reason that names its subject is');
  const ne = await load('src/domain/news/news-events.js');
  ok(ne.eventRowText({ what: { text: '보도' }, cause: null }) === '' && ne.eventRowText({ what: { text: '보도' }, cause: { title: 'Apple report', link: 'https://x' } }) === ''
    && ne.eventRowText({ what: { text: '제품·로드맵 발표' } }) === '제품·로드맵 발표', 'v61.02 a 사건 row with a kind-only reason prints no reason');
  const day = { facts: [{ kind: 'headline', title: 'Nvidia stock sinks 5% as chips take a hit', titleKo: '엔비디아 주식, 칩이 타격을 입어 5% 하락하다', src: { link: 'https://n/1' } }] };
  const bd = await load('src/ui/components/briefing-day.js');
  ok(bd.companyCause({ facts: [] }, { title: '', link: 'https://n/2' }) === null && bd.companyCause(day, { title: '보도', link: null }) === null,
    'v61.02 브리핑 prints no "관련 보도" cause line');
  // The headline itself is 뉴스's (x7-gates: one sentence, one owner); 브리핑's row links there with it as the hover.
  const untranslated = bd.companyCause(day, { title: '', link: 'https://n/1' });
  ok(untranslated?.news && untranslated.title === 'Nvidia stock sinks 5% as chips take a hit' && untranslated.text === '', 'v61.02 an untranslated linked report is a link to 뉴스 with its own headline as the hover');
  // A-10: a translation left in a verb's dictionary form (or failed by the producer's judge) shows its original beside it.
  ok(rt.lowQualityTranslation('엔비디아 주식, 칩이 타격을 입어 5% 하락하다', 'Nvidia stock sinks 5%') && rt.lowQualityTranslation('유가가 떨어지며', 'Oil drops') && rt.lowQualityTranslation('업종 짓누르다', 'weigh on the sector')
    && !rt.lowQualityTranslation('엔비디아 5% 하락했다', 'Nvidia sinks 5%') && !rt.lowQualityTranslation('매도세가 계속될 것으로 보인다', 'Selloff to continue')
    && !rt.lowQualityTranslation('코스피 하락하다', '코스피 하락') && rt.lowQualityTranslation('엔비디아 계약', 'Nvidia deal', { failed: true }),
  'v61.02 a dictionary-form or judge-failed translation is flagged; a finished headline or a Korean source is not');
  ok(ne.originalBeside(day.facts[0].titleKo, ne.headlineOriginal(day, 'https://n/1')) === 'Nvidia stock sinks 5% as chips take a hit',
    'v61.02 the original title stands beside a poor translation on 뉴스');

  // C-13: the Nvidia headline stood in its company row and again as a 시장 row.
  const nvda = { sym: 'NVDA', what: { text: 'AI 자금 조달 우려' }, cause: { title: '엔비디아 주식, 5% 하락', link: 'https://n/1' }, marketCause: { title: '엔비디아 주식, 5% 하락', link: 'https://n/1' } };
  const msft = { sym: 'MSFT', what: { text: '소프트웨어 동반 하락' }, cause: null, marketCause: { title: '연준 인상 우려에 기술주 하락', link: 'https://n/3' } };
  const aapl = { sym: 'AAPL', what: { text: '하드웨어 동반 하락' }, cause: null, marketCause: { title: '연준 인상 우려에 기술주 하락', link: 'https://n/3' } };
  const sameLink = { sym: 'AMD', what: { text: '반도체 동반 하락' }, cause: null, marketCause: { title: 'Nvidia stock sinks', link: 'https://n/1' } };
  const market = ne.marketRowsOnce([nvda, msft, aapl, sameLink]);
  ok(market.length === 1 && market[0].link === 'https://n/3', 'v61.02 a headline a company row prints is no 시장 row, and each 시장 row is printed once', JSON.stringify(market));
  const newsSource = source('src/ui/pages/news.js');
  ok(/marketRowsOnce\(rows\)/.test(newsSource) && /INTRADAY_ROWS = 10/.test(newsSource) && /건 중 \$\{picked\.length - hidden\}건 표시 · 더 보기/.test(newsSource) && /그 밖의 사건 \$\{eligible\.length\}건/.test(newsSource) && /중 \$\{displayed\.length\}건 표시/.test(newsSource),
    'v61.02 뉴스 prints the 시장 rows once, caps 속보 at 10 with 더 보기 and says how much of the list is shown');

  // C-10: the toast rose on route changes (page-entry refreshes force the news task); it answers a press of 새로고침 only.
  const rn = await load('src/domain/news/refresh-notice.js');
  const now = Date.parse('2026-12-11T12:00:00Z');
  const gen = '2026-12-11T11:48:00Z';
  ok(rn.newsRefreshNotice({ forceRefresh: true, pressedAt: now - 2000, nowMs: now, generatedAt: gen }) === '뉴스는 서버가 12분 전에 모은 최신본입니다',
    'v61.02 a pressed refresh says how old the server bundle is');
  ok(rn.newsRefreshNotice({ forceRefresh: true, pressedAt: null, nowMs: now, generatedAt: gen }) === null
    && rn.newsRefreshNotice({ forceRefresh: true, pressedAt: now - rn.USER_REFRESH_WINDOW_MS - 1, nowMs: now, generatedAt: gen }) === null
    && rn.newsRefreshNotice({ forceRefresh: false, pressedAt: now, nowMs: now, generatedAt: gen }) === null,
  'v61.02 an automatic or page-entry refresh raises no toast');
  ok(rn.collectedText(gen) === '12/11 20:48 수집' && rn.collectedText(gen, { stale: true }).startsWith('수집 지연'), 'v61.02 the collection time is the text beside the 뉴스 title');
  const data = source('js/aio-data.js');
  ok(!/forceRefresh && typeof showToast === 'function'\) showToast\('뉴스는 서버가/.test(data) && /window\._aioNewsRefreshNotice\(\{ forceRefresh: true, pressedAt: window\._aioNewsRefreshPressedAt/.test(data),
    'v61.02 fetchAllNews asks the refresh-notice rule instead of toasting every forced refresh');

  // 브리핑 자산 line: a close older than the line's session gives way to the day ledger's move of that session.
  const br = await load('src/ui/components/briefing-read.js');
  const moves = [{ label: 'S&P 500', unit: '%', asOf: '2026-12-10', d1: -2.9 }, { label: '금', unit: '%', asOf: '2026-12-09', d1: 0.1 }, { label: '코스피', unit: '%', asOf: '2026-12-11', d1: -5.4 }, { label: 'WTI', unit: '%', asOf: '2026-12-09', d1: 0.3 }];
  const ledger = { facts: [{ kind: 'price', asset: 'gold', date: '2026-12-10', change: -2.5 }, { kind: 'price', asset: 'kospi', date: '2026-12-10', change: 1.7 }] };
  const fixed = br.ledgerSessionMoves(moves, ledger);
  const gold = fixed.find((row) => row.label === '금'), kospi = fixed.find((row) => row.label === '코스피'), wti = fixed.find((row) => row.label === 'WTI');
  ok(gold.asOf === '2026-12-10' && gold.d1 === -2.5 && kospi.asOf === '2026-12-11' && kospi.d1 === -5.4 && wti.asOf === '2026-12-09',
    'v61.02 a stale close never stands for the session move when the ledger has it; a later or unledgered basis keeps its own date', JSON.stringify(fixed));
  ok(br.movesStripItems(fixed).some((item) => item.label === '코스피(12/11)') && br.movesStripItems(fixed).some((item) => item.label === 'WTI(12/9)') && br.movesStripItems(fixed).some((item) => item.label === '금'),
    'v61.02 each asset off the session names its own date on the strip');
}

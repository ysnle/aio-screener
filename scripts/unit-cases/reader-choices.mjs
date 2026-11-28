// What the reader chose stays what the screen shows: the news filter reaches every list (the after-08:00 headlines too),
// a full chart compare refuses the extra pick instead of dropping one, the import confirm names what comes in and what
// it replaces, and the portfolio shell shows no zero values or live 전체 삭제 before the account is read.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
  const source = (file) => readFileSync(path.join(root, file), 'utf8');

  // ── news: one filter for every list ──
  const { keepFeedFiltered } = await load('src/ui/pages/news.js');
  check(typeof keepFeedFiltered === 'function', 'v60.70 news.js exports the one filter every list passes (keepFeedFiltered)');
  if (typeof keepFeedFiltered === 'function') {
    const later = [
      { title: 'Fed holds rates', link: 'https://a.example/1', country: 'us', topic: 'macro' },
      { title: '코스피 반등', link: 'https://a.example/2', country: 'kr', topic: 'macro' },
      { title: 'Nikkei slips', link: 'https://a.example/3', country: 'jp', topic: 'macro' }
    ];
    const read = (item) => ({ title: item.title, issuers: [], fact: null });
    check(keepFeedFiltered(later, { region: 'all' }, { read }).length === 3, 'v60.70 with no choice every after-08:00 article stays');
    const kr = keepFeedFiltered(later, { region: 'kr' }, { read });
    check(kr.length === 1 && kr[0].link === 'https://a.example/2', 'v60.70 a 한국 filter keeps only the Korean after-08:00 article', kr.map((row) => row.title));
    check(keepFeedFiltered(later, { query: 'fed' }, { read }).map((row) => row.link).join() === 'https://a.example/1', 'v60.70 a search word narrows the after-08:00 list too');
  }
  const news = source('src/ui/pages/news.js');
  check(/const later = keepFeedFiltered\(laterNews\(/.test(news), 'v60.70 the after-08:00 articles pass the panel filter once, where they are read');
  check(!/filtered \? \[\] : later/.test(news) && /rollingNewsPool\([^\n]*, later\)/.test(news), 'v60.70 the important pool reads the same filtered after-08:00 list');
  check(/renderIntradayNews\(documentRef, root, later, importantKeys, nowMs, \{ filtered \}\)/.test(news), 'v60.70 the breaking list draws the filtered list and is told the filter is on');
  check(/이후 \$\{picked\.length\}건\$\{filtered \? ', 필터 적용' : ''\}/.test(news), 'v60.70 the breaking heading counts what it shows and says the filter is on');

  // ── chart compare: refuse beyond the cap ──
  const { comparePickAction, compareFullText } = await load('src/ui/components/stock-chart-compare.js');
  const { COMPARE_MAX } = await load('src/domain/technical/chart-compare.js');
  check(typeof comparePickAction === 'function', 'v60.70 stock-chart-compare.js owns the pick rule (comparePickAction)');
  if (typeof comparePickAction === 'function') {
    const full = Array.from({ length: COMPARE_MAX }, (_, i) => `P${i}`);
    const before = full.join();
    check(comparePickAction(full, 'NEW', 'AAPL') === 'full' && full.join() === before, 'v60.70 a pick beyond the cap is refused and no chosen line is dropped');
    check(comparePickAction(full, 'P0', 'AAPL') === 'remove', 'v60.70 pressing a drawn pick removes it');
    check(comparePickAction(full.slice(1), 'NEW', 'AAPL') === 'add', 'v60.70 under the cap a pick is added');
    check(comparePickAction([], 'AAPL', 'AAPL') === 'none' && comparePickAction([], '', 'AAPL') === 'none', 'v60.70 the stock itself or an empty pick does nothing');
    check(new RegExp(`비교는 ${COMPARE_MAX}개까지`).test(compareFullText()), 'v60.70 the refusal names the cap like the screener tray');
  }
  const compare = source('src/ui/components/stock-chart-compare.js');
  check(!/remove\(picks\[0\]\)/.test(compare), 'v60.70 the compare never drops the oldest pick on its own');
  check(/action === 'full'\) \{ status\.hidden = false; status\.textContent = compareFullText\(\)/.test(compare), 'v60.70 the refusal is said in the aria-live status line');

  // ── import confirm: what comes in, what is replaced ──
  const { describeImportConfirm, parsePortfolioBackup } = await load('src/data/portfolio-backup.js');
  check(typeof describeImportConfirm === 'function', 'v60.70 portfolio-backup.js writes the import confirmation (describeImportConfirm)');
  if (typeof describeImportConfirm === 'function') {
    const tickers = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'META', 'GOOGL'];
    const legacy = parsePortfolioBackup(JSON.stringify(tickers.map((ticker) => ({ ticker, qty: 1, cost: 10 }))));
    const held = [{ ticker: 'SPY', qty: 1 }, { ticker: 'QQQ', qty: 2 }, { ticker: 'qqq', qty: 1 }];
    const text = describeImportConfirm(legacy, { held });
    check(text.includes('AAPL, MSFT, NVDA, TSLA, AMZN 외 2종목'), 'v60.70 the confirm names the first five incoming symbols, then 외 N종목', text);
    check(text.includes('지금 보유 2종목이 대체됩니다'), 'v60.70 the confirm says how many held symbols are replaced (one per ticker)', text);
    check(!describeImportConfirm(legacy, { held: [] }).includes('대체'), 'v60.70 an empty book is not told it loses holdings');
    const bundle = parsePortfolioBackup({ format: 'aio-backup', version: 1, contents: { positions: [{ ticker: 'AAPL', qty: 1 }], watchlists: [{ id: 'w', name: 'L', tickers: ['NVDA'] }] } });
    const bundleText = describeImportConfirm(bundle, { held, mergedText: '같은 종목이 여러 줄이라 한 줄로 합침: AAPL 2줄' });
    check(/^전체 백업\(포지션 1 · .*관심목록 1\)을 가져옵니다\. 들어올 종목: AAPL\./.test(bundleText), 'v60.70 a bundle confirm uses the same describer plus its section counts', bundleText);
    check(bundleText.includes('지금 보유 2종목이 대체됩니다, 다른 기록도') && bundleText.includes('파일에서 바뀐 점: 매수 단가 없는 포지션 1개는 단가 미확인, 같은 종목이'), 'v60.70 the bundle confirm names the replacement and the changes on the way in', bundleText);
  }

  // ── portfolio shell before the account is read ──
  const html = source('index.html');
  const hero = html.slice(html.indexOf('id="pf-hero"'), html.indexOf('id="pf-analysis-status"'));
  check(hero.length > 0 && !/\$0|>0 종목<|>0%</.test(hero), 'v60.70 the portfolio hero shows no zero values before the account is read');
  check(/id="pf-total-value"[^>]*>—</.test(hero) && /id="pf-holding-count">—</.test(hero) && /id="pf-daily-line" hidden/.test(hero), 'v60.70 the hero shows a neutral loading mark and hides the day line until a move exists');
  check(/data-action="clearAllPositions" disabled>/.test(html), 'v60.70 전체 삭제 is not available before the account is read');
  check(/clearAll\.disabled = !rows\.length/.test(source('src/ui/pages/portfolio.js')), 'v60.70 the holdings table render owns when 전체 삭제 is available');
}

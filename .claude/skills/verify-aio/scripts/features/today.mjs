// Map: features/today.md
import { openFromNav, tabTo, expectText, expectTabs } from '../lib/drive.mjs';

export default {
  title: '오늘 (요약 · 브리핑 · 뉴스)',
  steps: [
    ['nav 오늘 → 요약', (p) => openFromNav(p, '오늘', 'page-home')],
    ['허브 탭 3개', (p) => expectTabs(p, ['요약', '브리핑', '뉴스'])],
    ['요약 날짜와 미국 정규장 기준 · 판정', async (p) => ({
      ...(await expectText(p, '#home-date-label', { pattern: /\d+월\s*\d+일/ })),
      ...(await expectText(p, '#home-hero-desc .home-headline__kicker', { pattern: /\d+\/\d+ 미국 정규장/ })),
      ...(await expectText(p, '#home-hero-total', { pattern: /^(?!판정 대기).+/ }))
    })],
    ['발표와 일정의 실제 항목', async (p) => {
      const item = await expectText(p, '#home-ahead li');
      const issuers = await p.locator('#home-ahead button[aria-label*="종목 보기"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
      return { item, issuers };
    }],
    // v58.80 F01 (P2089): the static shell requests the produced verdict first, preloads its one stylesheet, and leaves the
    // legacy scripts to the end of body, so the page and stylesheet win the first seconds. The served <head> is parsed, not the
    // live one: lazy chunks (aio-chat.js on idle or under webdriver, aio-qa-audits.js) are appended to document.head after boot.
    ['첫 화면 순서 (판정 요청 · 스타일 먼저 · 스크립트 뒤)', async (p) => {
      const shell = await p.evaluate(async () => {
        const served = new DOMParser().parseFromString(await (await fetch('./index.html', { cache: 'no-store' })).text(), 'text/html');
        return {
          verdictRequested: typeof window._aioTodayVerdict?.then === 'function',
          stylePreload: !!served.head.querySelector('link[rel="preload"][as="style"][href*="/responsive"][href$=".css"]'),
          headScripts: served.head.querySelectorAll('script[src*="js/aio-"], link[rel="preload"][as="script"]').length
        };
      });
      if (!shell.verdictRequested || !shell.stylePreload || shell.headScripts) throw new Error(`first-screen order: ${JSON.stringify(shell)}`);
      return shell;
    }],
    ['탭 브리핑', (p) => tabTo(p, '브리핑', 'page-briefing')],
    ['브리핑 날짜줄', (p) => expectText(p, '#briefing-date-line')],
    ['마감 수치와 주요 사건이 긴 해설보다 먼저', async (p) => {
      await p.waitForSelector('#briefing-hero .br-hero__chip-value');
      const layout = await p.evaluate(() => {
        const y = id => {
          const node = document.getElementById(id);
          return node?.getClientRects().length ? node.getBoundingClientRect().top : null;
        };
        return { close: y('briefing-hero'), moves: y('briefing-day'), analysis: y('briefing-ai-analysis'),
          viewport: innerHeight, copy: document.getElementById('briefing-ai-analysis')?.textContent || '' };
      });
      const { copy, ...positions } = layout;
      if (layout.close == null || layout.close >= layout.viewport || (layout.analysis != null &&
          (layout.close > layout.analysis || layout.moves > layout.analysis)) || copy.includes('**')) throw new Error(JSON.stringify(positions));
      return positions;
    }],
    ['탭 뉴스', (p) => tabTo(p, '뉴스', 'page-market-news')],
    ['수집 창 (KST)', (p) => expectText(p, '#news-window-label', { pattern: /KST|직전 수집본/ })],
    // v60.35: the collection counts sit in the closed 데이터 출처 fold; the face leads with 중요 뉴스.
    ['중요 뉴스', (p) => expectText(p, '#news-important-list')],
    ['표시 건수', (p) => expectText(p, '#market-news-count')]
  ]
};

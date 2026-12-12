// Map: features/market.md
import { openFromNav, tabTo, expectText, expectCount, expectTabs } from '../lib/drive.mjs';
import { hubForRoute } from '../../../../../src/ui/navigation/route-hubs.js';

const marketHub = hubForRoute('signal');

export default {
  title: '시장 상태 (지금 · 시나리오와 전망 · 한국)와 시장 폭·투자 심리',
  steps: [
    ['시장과 매크로 → 시장 상태', (p) => openFromNav(p, marketHub.label, 'page-signal')],
    ['시장과 매크로의 허브 탭', (p) => expectTabs(p, marketHub.routes.map(({ label }) => label))],
    // The basis subtitle is empty once the closes are read (the top bar carries the date); it only holds the wait text.
    ['국면 판정 확정 (판정 대기 아님)', (p) => expectText(p, '#regime-overall')],
    // v60.31 (안 A): the hero sentence and its 판정 근거 fold left; the reason is each row's two lines (판정 사유, flip).
    ['충돌 조합과 근거', async (p) => {
      await p.waitForSelector('#regime-watch li');
      const result = await p.evaluate(() => {
        const line = document.querySelector('#regime-conflicts');
        const raw = document.querySelector('#regime-conflicts-raw');
        if (!line || !raw || (line.hidden && !raw.hidden)) throw Error('Missing conflict state');
        return { line: line.innerText, hidden: line.hidden };
      });
      if (!result.hidden && !/엇갈리는 곳: .+/.test(result.line)) throw Error('Missing conflict reading');
      return result;
    }],
    ['미국 6개 축과 상태, 전환 거리', async (p) => {
      const out = { ...(await expectCount(p, '#regime-board .ind-row', 6)), ...(await expectCount(p, '#regime-board .ind-row__state', 6)), ...(await expectCount(p, '#regime-board .ind-row__dist', 1)) };
      const folded = await p.$$eval('#regime-board details, #regime-board-watch details', (n) => n.length);
      if (folded) throw new Error(`${folded} <details> inside the indicator rows (v60.31: rows are never folded)`);
      return { ...out, rowFolds: folded };
    }],
    ['접힘 종류 집계', async (p) => {
      const section = p.locator('#page-signal > .page-views');
      const now = await foldCensus(p, 'page-signal');
      await section.getByRole('tab', { name: '시나리오와 전망', exact: true }).click();
      await expectText(p, '#regime-story');
      const story = await foldCensus(p, 'page-signal', { allowUnmarked: true });
      await section.getByRole('tab', { name: '한국', exact: true }).click();
      await p.locator('#regime-board-kr > *').first().waitFor({ state: 'visible' });
      const korea = await foldCensus(p, 'page-signal', { allowUnmarked: true });
      await section.getByRole('tab', { name: '지금', exact: true }).click();
      return { now, story, korea };
    }],
    ['탭 시장 폭', (p) => tabTo(p, '시장 폭', 'page-breadth')],
    // v60.31 (안 A): the verdict, its condition and the counter line, then each measure as an unfolded row and its chart.
    ['시장 폭 판정 · 지표 행 · 추세 카드', async (p) => {
      await p.waitForFunction(() => { const el = document.querySelector('#breadth-state'); return el && !el.classList.contains('is-unknown') && el.innerText.trim() && el.innerText.trim() !== '판정 대기'; }, null, { timeout: 25000 });
      const out = { ...(await expectText(p, '#breadth-state')), ...(await expectText(p, '#breadth-read', { min: 4 })), ...(await expectText(p, '#breadth-flip', { pattern: /판정이 바뀌는 조건/ })),
        ...(await expectCount(p, '#breadth-chart-grid .trend-card > .ind-row', 9)), ...(await expectCount(p, '#breadth-chart-grid .trend-card', 9)) };
      const rowFolds = await p.$$eval('#breadth-chart-grid .trend-card > .ind-row details', (n) => n.length);
      if (rowFolds) throw new Error(`${rowFolds} <details> inside the breadth rows (v60.31: rows are never folded)`);
      return { ...out, counter: await p.evaluate(() => { const n = document.getElementById('breadth-counter'); return n && !n.hidden ? n.innerText.trim() : '(none)'; }) };
    }],
    ['시장 폭 접힘 종류 집계', (p) => foldCensus(p, 'page-breadth')],
    ['탭 투자 심리', (p) => tabTo(p, '투자 심리', 'page-sentiment')],
    ['투자 심리 판정 · 상태어 집계 · 지표 행', async (p) => {
      const out = {
        ...(await expectCount(p, '#sentiment-card-grid .ind-row__state', 4)),
        ...(await expectText(p, '#sentiment-state')),
        ...(await expectText(p, '#sentiment-synthesis', { min: 10 })),
        ...(await expectCount(p, '#sentiment-card-grid > .ind-row', 4)),
        ...(await expectCount(p, '#sentiment-chart-grid .trend-card', 1))
      };
      const rowFolds = await p.$$eval('#sentiment-card-grid details', (n) => n.length);
      if (rowFolds) throw new Error(`${rowFolds} <details> inside the sentiment rows (v60.31: rows are never folded)`);
      return { ...out, counter: await p.evaluate(() => { const n = document.getElementById('sentiment-counter'); return n && !n.hidden ? n.innerText.trim() : '(none)'; }) };
    }],
    ['투자 심리 접힘 종류 집계', (p) => foldCensus(p, 'page-sentiment')]
  ]
};

// v60.31: every visible <details> on one screen by data-fold-kind; one without a kind fails.
async function foldCensus(p, pageId, { allowUnmarked = false } = {}) {
  const census = await p.evaluate((id) => {
    const page = document.getElementById(id);
    const shown = [...page.querySelectorAll('details:not([data-view-open])')].filter((d) => d.checkVisibility?.() ?? d.getClientRects().length > 0).filter((d) => !d.parentElement.closest('details:not([open])'));
    return shown.reduce((acc, d) => { const kind = d.dataset.foldKind || `unmarked:${d.className || d.id || 'details'}`; acc[kind] = (acc[kind] || 0) + 1; return acc; }, {});
  }, pageId);
  const unmarked = Object.keys(census).filter((kind) => kind.startsWith('unmarked'));
  if (!allowUnmarked && unmarked.length) throw new Error(`${pageId} has folds outside raw-table/method/sources: ${unmarked.join(', ')}`);
  return census;
}

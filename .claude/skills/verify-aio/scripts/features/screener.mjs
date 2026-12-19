// Map: features/screener.md
import { openFromNav, expectText, expectCount, visibleText } from '../lib/drive.mjs';

const ROW = '#screener-results-body tr[data-aio-screener-ticker]';
const RSI_CHIP = '#scr-active-filter-chips [data-aio-screener-action="clear-filter"][data-aio-screener-arg="scr-rsi-min"]';
const tickers = (p) => p.$$eval(ROW, (r) => r.map((x) => x.dataset.aioScreenerTicker));
const passed = (p) => p.evaluate(() => {
  const value = document.querySelector('#screener-result-count')?.textContent.trim().replace(/,/g, '');
  if (!/^\d+$/.test(value)) throw new Error('No numeric screen result: ' + value);
  return Number(value);
});
const headers = (p) => p.$$eval('#screener-results-table thead th', (cells) => cells.map((cell) => cell.textContent.trim()).join('|'));

export default {
  title: '스크리너 (시장 선택 · 조건 추가 칩 · 보기 · 검색 · 더 보기 · 설명 서랍 → 종목)',
  steps: [
    ['nav 스크리너', (p) => openFromNav(p, '스크리너', 'page-screener')],
    ['상장 시장 US + 순위 행', async (p) => {
      await p.selectOption('#scr-listing-market', 'US');
      return expectCount(p, ROW, 1, 30000).catch(async (error) => {
        // P1673: name the environment cause instead of a bare "0 rows" when the local artifact is stale.
        const empty = await p.evaluate(() => document.querySelector('#screener-results-body tr')?.textContent || '');
        if (/최신 거래일 기준이 아니어서 순위 판정을 보류/.test(empty)) throw new Error(`local screener artifact is older than the latest US session (all rows held): ${empty.trim().slice(0, 90)} — refresh public-data before driving`);
        throw error;
      });
    }],
    ['기간별 흐름 → 표 좁히기 → 전체 흐름 복원', async (p) => {
      const before = await tickers(p);
      const total = await passed(p);
      const fold = p.locator('.scr-flow-fold');
      if (!await fold.evaluate(node => node.open)) await fold.locator('summary').click();
      const aligned = await fold.evaluate(node => {
        const cells = Array.from(node.querySelector('.scr-flow-grid').children, el => el.getBoundingClientRect());
        return [1, 2].every(i => [3, 6].every(offset => Math.abs(cells[i].left - cells[i + offset].left) < 1));
      });
      if (!aligned) throw new Error('Period headings do not match flow columns');
      const pick = p.locator('.scr-flow-pick:not(:disabled)').first();
      const group = await pick.getAttribute('value');
      const count = Number((await pick.textContent()).match(/(\d+)종목/)?.[1]);
      await pick.press('Enter');
      const selected = await tickers(p);
      if (await p.inputValue('#scr-flow') !== group || selected.length !== Math.min(count, 12) || await passed(p) !== total) {
        throw new Error('Movement group changed the screen result or did not narrow the table');
      }
      const query = before.find(symbol => symbol.length >= 3 && !selected.includes(symbol));
      if (query) {
        await p.fill('#scr-text-search', query);
        await p.dispatchEvent('#scr-text-search', 'change');
        if (!(await tickers(p)).length) {
          await expectText(p, '.scr-empty-cell', { pattern: /전체 흐름/ });
          await p.click('.scr-empty-actions [data-aio-screener-arg="scr-flow"]');
          if (await p.inputValue('#scr-text-search') !== query || !(await tickers(p)).includes(query)) throw new Error('Clearing the group lost the searched ticker');
        }
        await p.fill('#scr-text-search', '');
        await p.dispatchEvent('#scr-text-search', 'change');
      }
      if (await p.inputValue('#scr-flow')) await p.selectOption('#scr-flow', '');
      if ((await tickers(p)).join() !== before.join()) throw new Error('Flow reset lost the original sort or filters');
      return { group, count, selected, total };
    }],
    ['조건 추가 → RSI 하한 칩 → Escape 복귀 → 칩 × 로 원래 행', async (p) => {
      const before = await tickers(p);
      const passedBefore = await passed(p);
      await p.click('#scr-add-condition');
      await p.waitForFunction(() => document.getElementById('scr-condition-panel')?.hidden === false, null, { timeout: 5000 });
      await p.fill('#scr-rsi-min', '50');
      await p.dispatchEvent('#scr-rsi-min', 'change');
      await p.waitForSelector(RSI_CHIP, { timeout: 10000 });
      await p.keyboard.press('Escape');
      const closed = await p.evaluate(() => ({ hidden: document.getElementById('scr-condition-panel').hidden, focus: document.activeElement?.id }));
      if (!closed.hidden || closed.focus !== 'scr-add-condition') throw new Error(`Escape left the panel ${JSON.stringify(closed)}`);
      const chip = (await visibleText(p, RSI_CHIP)).replace(/\s+/g, ' ');
      const passedWith = await passed(p);
      if (Number.isFinite(passedBefore) && Number.isFinite(passedWith) && passedWith > passedBefore) throw new Error(`a narrowing condition grew the passing count ${passedBefore} -> ${passedWith}`);
      await p.click(RSI_CHIP);
      await p.waitForFunction(({ s, n }) => document.querySelectorAll(s).length === n, { s: ROW, n: before.length }, { timeout: 10000 });
      const after = await tickers(p);
      if (after.join() !== before.join()) throw new Error('clearing the chip did not restore the same rows');
      return { chip, passedBefore, passedWith, restored: after.length };
    }],
    ['보기 → 모멘텀 (가중치 + 열) → 균형 복귀', async (p) => {
      const baseHeader = await headers(p);
      await p.click('#scr-view-button');
      await p.click('#scr-view-panel [data-aio-screener-action="profile"][data-aio-screener-arg="momentum"]');
      const label = await expectText(p, '#scr-view-label', { pattern: /모멘텀/ });
      await p.waitForFunction((h) => [...document.querySelectorAll('#screener-results-table thead th')].map((c) => c.textContent.trim()).join('|') !== h, baseHeader, { timeout: 10000 });
      const momentumHeader = await headers(p);
      if (await p.isHidden('#scr-view-panel')) await p.click('#scr-view-button');
      await p.click('#scr-view-panel [data-aio-screener-action="profile"][data-aio-screener-arg="balanced"]');
      await expectText(p, '#scr-view-label', { pattern: /균형/ });
      await p.keyboard.press('Escape');
      return { ...label, momentumHeader: momentumHeader.slice(0, 80) };
    }],
    ['/ → 표에서 찾기 → 행 축소 → 지우면 복원', async (p) => {
      const before = await tickers(p);
      await p.evaluate(() => document.activeElement?.blur?.());
      await p.keyboard.press('/');
      if (await p.evaluate(() => document.activeElement?.id) !== 'scr-text-search') throw new Error('`/` did not focus 표에서 찾기');
      await p.keyboard.type(before[0]);
      await p.waitForFunction(({ s, n }) => { const r = document.querySelectorAll(s); return r.length > 0 && r.length < n; }, { s: ROW, n: before.length }, { timeout: 10000 }).catch(() => {});
      const after = await tickers(p);
      if (!after.includes(before[0])) throw new Error(`search "${before[0]}" lost its own row`);
      if (before.length > 1 && after.length >= before.length) throw new Error(`search did not narrow rows (${before.length} → ${after.length})`);
      await p.fill('#scr-text-search', '');
      await p.waitForFunction(({ s, n }) => document.querySelectorAll(s).length === n, { s: ROW, n: before.length }, { timeout: 10000 });
      return { query: before[0], before: before.length, after: after.length, restored: before.length };
    }],
    ['더 보기 → 12행 추가 (남은 행이 있을 때)', async (p) => {
      const n = (await tickers(p)).length;
      const more = p.locator('#page-screener button:has-text("더 보기")').first();
      if (!(await more.count()) || !(await more.isVisible())) return { skipped: `no load-more button (${n} rows is the whole filtered set)` };
      await more.click();
      await p.waitForFunction(({ s, k }) => document.querySelectorAll(s).length > k, { s: ROW, k: n }, { timeout: 10000 });
      return { before: n, after: (await tickers(p)).length };
    }],
    ['행 클릭 → 설명 서랍', async (p) => {
      const sym = (await tickers(p))[0];
      await p.locator(`${ROW}[data-aio-screener-ticker="${sym}"] td`).first().click();
      await p.waitForFunction(() => document.querySelector('#scr-why-drawer') && !document.querySelector('#scr-why-drawer').hidden, null, { timeout: 10000 });
      const title = await visibleText(p, '#scr-why-title');
      if (!title.startsWith(sym)) throw new Error(`drawer title "${title}" does not start with ${sym}`);
      return { symbol: sym, title };
    }],
    ['서랍 → 종목 열기', async (p) => {
      const sym = (await visibleText(p, '#scr-why-title')).split(/\s/)[0];
      await p.click('#scr-why-drawer [data-aio-screener-action="open-ticker"]');
      await p.waitForFunction(() => document.querySelector('.page.active')?.id === 'page-ticker', null, { timeout: 15000 });
      const returns = p.locator(':is(#ticker-back-btn-main, .aio-hub-subject-from)[data-arg="screener"]:visible');
      await returns.first().waitFor();
      if (await returns.count() !== 1) throw new Error('Expected one visible return to the screener');
      return { symbol: sym, ...(await expectText(p, '#ticker-hero-name', { pattern: new RegExp(sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })) };
    }]
  ]
};

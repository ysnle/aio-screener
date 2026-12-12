// Map: features/stock.md
import { openFromNav, tabTo, expectText, expectTabs, expectActive, visibleText } from '../lib/drive.mjs';

const SUBJECT = '#aio-hub-tabs .aio-hub-subject strong';
const PRICE = /^(—|[$₩]?[\d,]+(\.\d+)?)$/;

// v59.70 (wave2-f S23): the 종목 box is the command search's 종목 scope; Enter opens the first row. With a company open the
// box leaves the page and the hub's 다른 종목 opens the same scope.
const PICK = '#ticker-search-open:visible, #aio-hub-tabs .aio-hub-subject-pick:visible';
async function search(p, value) {
  await p.click(PICK);
  await p.waitForSelector('#aio-command-search[open]', { timeout: 5000 });
  await p.fill('#aio-command-input', value);
  await p.press('#aio-command-input', 'Enter');
}

// v59.55 (alignment pass): on 개요 the hub line drops the symbol (the page title names it), so the selected company there is
// the route's `sym` and the hero; on 재무 공시 it is the hub subject.
const OVERVIEW_SUBJECT = () => new URLSearchParams(decodeURIComponent(location.hash).split('?')[1] || '').get('sym') || '';
async function currentSubject(p) {
  return (await p.evaluate(() => document.querySelector('.page.active')?.id)) === 'page-ticker' ? p.evaluate(OVERVIEW_SUBJECT) : visibleText(p, SUBJECT);
}

async function heroState(p, symbol) {
  await p.waitForFunction(([s, read]) => new Function(`return (${read})()`)() === s && (document.querySelector('#ticker-hero-name')?.textContent || '').trim(), [symbol, OVERVIEW_SUBJECT.toString()], { timeout: 25000 });
  const price = await visibleText(p, '#ticker-hero-price');
  if (!PRICE.test(price)) throw new Error(`hero price is neither a number nor —: "${price}"`);
  const basis = await visibleText(p, '#ticker-summary-price-basis');
  if (price === '—' && !basis) throw new Error('price is missing but no basis line explains why');
  return { subject: symbol, name: await visibleText(p, '#ticker-hero-name'), price, priceState: price === '—' ? 'missing' : 'numeric', basis };
}

export default {
  title: '종목 (티커·한글명 검색 · 같은 종목 4탭 유지 · 기술적 분석 연결 · 잘못된 입력)',
  steps: [
    ['nav 종목', (p) => openFromNav(p, '종목', 'page-ticker')],
    // Owner 2026-11-19 ("탭 없애고 연결"): the 차트 tab is retired; the subject line links to 기술적 분석.
    // Owner 2026-11-21: 개요 and 쟁점과 전망 are views of the ticker page, shown as hub tabs beside 재무 공시.
    ['허브 탭 4개', (p) => expectTabs(p, ['개요', '쟁점과 전망', '사업', '재무 공시'])],
    ['티커 NVDA + Enter → 개요', async (p) => { await search(p, 'NVDA'); return heroState(p, 'NVDA'); }],
    ['쟁점과 전망 (같은 종목, 머리 유지, 개요 섹션 숨김)', async (p) => {
      const r = await tabTo(p, '쟁점과 전망', 'page-ticker');
      await p.waitForFunction(() => { const shown = (node) => !!node && getComputedStyle(node).display !== 'none' && !node.hidden;
        return shown(document.getElementById('ticker-outlook')) && !shown(document.getElementById('ticker-company')) && /view=outlook/.test(location.hash); }, null, { timeout: 8000 });
      const issue = await visibleText(p, '#ticker-outlook');
      if (!/쟁점/.test(issue) || !(await p.locator('#ticker-outlook table tbody tr').count())) throw new Error(`쟁점과 전망 has no issue evidence: "${issue.slice(0, 120)}"`);
      return { ...r, ...(await heroState(p, 'NVDA')), issue: issue.slice(0, 80) };
    }],
    ['탭 개요 (쟁점과 전망 링크로 끝남)', async (p) => {
      const r = await tabTo(p, '개요', 'page-ticker');
      return { ...r, ...(await expectText(p, '#ticker-company [data-company-next="outlook"]', { pattern: /^쟁점과 전망/ })) };
    }],
    ['재무 공시 (같은 종목)', async (p) => {
      const r = await tabTo(p, '재무 공시', 'page-fundamental');
      const subject = await visibleText(p, SUBJECT);
      if (subject !== 'NVDA') throw new Error(`subject lost on 재무 공시: "${subject}"`);
      return { ...r, subject };
    }],
    ['탭 개요 복귀 (같은 종목)', async (p) => ({ ...(await tabTo(p, '개요', 'page-ticker')), ...(await heroState(p, 'NVDA')) })],
    // The link carries the company into the 기술적 분석 analysis slot (the chart follows the company, not SPY).
    ['기술적 분석에서 보기 → 같은 종목 차트', async (p) => {
      await p.click('#aio-hub-tabs .aio-hub-subject-chart');
      await expectActive(p, 'page-charts');
      await p.waitForFunction(() => document.getElementById('stock-chart-section')?.dataset.aioStockChartEntity === 'NVDA', null, { timeout: 25000 });
      return expectText(p, '#stock-chart-title', { pattern: /^NVDA\b/ });
    }],
    ['차트 → 종목 개요 → 기술적 분석 복귀', async (p) => {
      await p.click('#stock-chart-context');
      await expectActive(p, 'page-ticker');
      await heroState(p, 'NVDA');
      const back = p.getByRole('button', { name: '기술적 분석 화면으로 돌아가기', exact: true });
      await back.click();
      await expectActive(p, 'page-charts');
      return { route: 'charts' };
    }],
    ['nav 종목 복귀', (p) => openFromNav(p, '종목', 'page-ticker')],
    ['한글명 삼성전자 → 005930.KS', async (p) => {
      await search(p, '삼성전자');
      const r = await heroState(p, '005930.KS');
      return { ...r, ...(await expectText(p, '#ticker-hero-name', { pattern: /삼성전자/ })) };
    }],
    // v58.80 (P2088/R728): a candidate picked from the Korean-name list fills 재무 한눈에 with the company below it; a late
    // repaint used to put it back on '불러오는 중' for ~12 s with the click-time arguments.
    ['한글 후보 애플 → 재무 한눈에 즉시', async (p) => {
      await p.click(PICK);
      await p.fill('#aio-command-input', '애플');
      const pick = p.locator('#aio-command-results [role="option"]', { hasText: 'AAPL' });
      await pick.waitFor({ timeout: 5000 });
      const started = Date.now();
      await pick.click();
      await heroState(p, 'AAPL');
      await p.waitForFunction(() => { const part = document.querySelector('#ticker-company [data-company-section="money"]'); return part && /매출 성장|순이익률/.test(part.textContent) && !/불러오는 중/.test(part.textContent); }, null, { timeout: 4000 });
      return { subject: 'AAPL', tileReadyMs: Date.now() - started };
    }],
    ['잘못된 입력 → 안내, 화면 유지', async (p) => {
      // Codex audit F12: the miss stays where it was typed (no toast); the subject stays. v59.70: the command search says
      // there is no result, and an unlisted symbol is refused in its status line, never guessed.
      const before = await currentSubject(p);
      await search(p, '!!');
      await p.waitForFunction(() => /검색 결과가 없습니다/.test(document.getElementById('aio-command-results')?.textContent || ''), null, { timeout: 8000 });
      await p.fill('#aio-command-input', 'ZZZZQ'); // the dialog is still open; the page behind it is inert
      await p.press('#aio-command-input', 'Enter');
      await p.waitForFunction(() => /목록에 없는 기호/.test(document.getElementById('aio-command-status')?.textContent || ''), null, { timeout: 8000 });
      const hint = await visibleText(p, '#aio-command-status');
      await p.keyboard.press('Escape');
      const subject = await currentSubject(p);
      if (subject !== before) throw new Error(`an invalid search replaced the subject: "${before}" -> "${subject}"`);
      return { subject, hint: hint.slice(0, 80) };
    }]
  ]
};

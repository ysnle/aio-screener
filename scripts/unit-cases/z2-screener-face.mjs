import { monthlyDistribution, resultProfile, screenPopulation } from '../../src/domain/screener/result-profile.js';
// The screener's first screen (stream z2): the face is the result line (pass count as the head, held count beside it, the
// market switch at its end), one chip line ending in 조건 편집, the table's scope (찾기 · 섹터 · 보기), then the table;
// the previous-session line, the compare tray, the 돌파 대기 board and the validation badge sit under the table. Beside
// the table (1200px and up) the evidence column waits for the reader's choice instead of choosing the first row, and the
// arrow keys walk the rows with the column following; below 1200px the evidence is the sheet a tap or Enter opens.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const FACTOR_WEIGHTS = Object.freeze({ momentum: 0.25, lowvol: 0.25, quality: 0.25, trend: 0.25 });
const ROWS = Object.freeze([
  { sym: 'AAPL', name: 'Apple', sector: 'Technology', rank: 97, overallRank: 1, pctSma50: 2, pctSma200: 10, factorScores: { momentum: 54, lowvol: 82, quality: 75, trend: 66 } },
  { sym: 'MSFT', name: 'Microsoft', sector: 'Technology', rank: 91, overallRank: 2, pctSma50: -3, pctSma200: 4, factorScores: { momentum: 40, lowvol: 70, quality: 80, trend: 50 } },
  { sym: 'KO', name: 'Coca-Cola', sector: 'Consumer Defensive', rank: 90, overallRank: 3, pctSma50: 5, pctSma200: 15, factorScores: { momentum: 61, lowvol: 90, quality: 70, trend: 72 } }
].map((row) => ({ ...row, market: 'US', screenStatus: 'passed', screenRank: row.overallRank, rankingEligibility: 'eligible', factorCoverage: 1, factorSessionDate: '2026-12-11' })));

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.05 screener face section ${id} threw: ${error.message}`); } };

  // 1. The result line's parts: one rule sentence with one number as the head, the held count as its own short label.
  await section('1', async () => {
    const { faceCountParts } = await load('src/ui/pages/screener/table.js');
    const passed = faceCountParts({ status: 'ready', conditionPassed: 332, unavailable: 93, filtered: 332 });
    ok(passed.value === '332' && passed.words === '종목이 조건을 통과했습니다.' && passed.held === '조건 판정 제외 93종목',
      'v61.05 the face reads 332종목이 조건을 통과했습니다 with 조건 판정 제외 93종목 beside it', JSON.stringify(passed));
    ok(faceCountParts({ status: 'ready', conditionPassed: 332, unavailable: 0 }).held === '', 'v61.05 nothing held shows no held label');
    const unranked = faceCountParts({ status: 'ready', conditionPassed: 0, unavailable: 12, rankHeld: '순위 보류', filtered: 840 });
    ok(unranked.value === '840' && unranked.words === '종목을 순위 없이 보여 줍니다.' && unranked.held === '', 'v61.05 a market without ranks shows its listed count and no held label', JSON.stringify(unranked));
    const pending = faceCountParts({ status: 'ready', sourcesPending: true, unavailable: 5 });
    ok(pending.value === '조건 자료 불러오는 중' && pending.words === '' && pending.held === '', 'v61.05 a condition file still loading says so and holds no count', JSON.stringify(pending));
  });

  // 2. The face markup, top to bottom, and what moved under the table (index.html is the order a reader meets).
  await section('2', async () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const start = html.indexOf('id="scr-tab-ranking"');
    const end = html.indexOf('<!-- /scr-tab-ranking -->');
    const tab = html.slice(start, end);
    const at = (needle) => tab.indexOf(needle);
    const head = tab.slice(at('class="scr-face-head"'), at('class="scr-chip-row"'));
    ok(start > 0 && end > start && /id="screener-result-count"/.test(head) && /id="scr-result-held"/.test(head) && /id="scr-listing-market"/.test(head),
      'v61.05 the result line holds the pass count, the held count and the market switch', head.slice(0, 160));
    const chipRow = tab.slice(at('class="scr-chip-row"'), at('id="scr-condition-panel"'));
    ok(/id="scr-active-filter-chips"/.test(chipRow) && />조건 편집<\/button>/.test(chipRow) && chipRow.indexOf('scr-active-filter-chips') < chipRow.indexOf('조건 편집'),
      'v61.05 one chip line ends in 조건 편집', chipRow.slice(0, 200));
    const editor = tab.slice(at('id="scr-condition-panel"'), at('class="scr-filterbar"'));
    ok(/id="scr-screen-select"/.test(editor) && !/id="scr-screen-select"/.test(tab.slice(0, at('id="scr-condition-panel"'))), 'v61.05 the 조건 화면 picker is the editor\'s first field, not a face row');
    const bar = tab.slice(at('class="scr-filterbar"'), at('id="scr-view-panel"'));
    ok(/id="scr-text-search"/.test(bar) && /id="scr-sector"/.test(bar) && !/id="scr-listing-market"/.test(bar), 'v61.05 the scope bar keeps 찾기 and 섹터 and no longer holds the market', bar.slice(0, 200));
    const split = at('class="scr-split"');
    const order = ['id="scr-conditions"', 'class="scr-filterbar"', 'id="scr-table-status"', 'class="scr-split"'].map(at);
    ok(order.every((index, i) => index > 0 && (i === 0 || index > order[i - 1])), 'v61.05 result, conditions, scope bar, table status and table come in that order', JSON.stringify(order));
    for (const id of ['scr-session-diff', 'scr-compare-tray', 'scr-setup-cards', 'scr-validation-banner']) {
      ok(at(`id="${id}"`) > split, `v61.05 #${id} sits under the table`, String(at(`id="${id}"`)));
    }
    const sample = [2, -1, 0.01, 8, null].map(ret1m => ({ factorSessionDate: '2026-01-06', ret1m }));
    sample.push({ factorSessionDate: '2026-01-05', ret1m: 99 }, { ret1m: 1 },
      { factorSessionDate: '2026-01-06', ret1m: 3, fieldReadiness: { fields: {} } });
    sample.forEach((row, i) => { row.ret3m = [-5, 3, -4, null, 1, -8, -3, -1][i]; });
    const { month, groups } = monthlyDistribution(sample);
    const market = screenPopulation([{ ...sample[0], screenStatus: 'passed' }, { ...sample[5], screenStatus: 'unavailable' }, { screenStatus: 'rejected' }]);
    ok(market.total === 3 && market.passed === 1 && market.unavailable === 1 && market.basis === sample[0].factorSessionDate,
      'the listing basis and pass totals are independent of the table view');
    ok(monthlyDistribution([sample[5]], market.basis).month === null, 'narrowing to an older row cannot move the market date backwards');
    ok(month.paired === 3 && groups.flat.length === 1 && groups.flat[0] === sample[2],
      'matched month and quarter exclude stale, unavailable, and rounded-flat reversals', JSON.stringify(month));
    ok(month.measured === 4 && month.up === 2 && month.flat === 1 && month.down === 1 && month.middle === 1.005,
      'one close, one precision, unavailable and undated rows excluded', JSON.stringify(month));
    ok(monthlyDistribution([{ ret1m: 0 }]).month === null, 'no dated observations means no comparison');
    ok(groups.recovery.length === 1 && groups.recovery[0] === sample[0] && groups.pullback.length === 1 && groups.pullback[0] === sample[1],
      'only current, ready, non-flat observations enter a reversal list');
    const extra = [1, -1, 2].map(n => ({ factorSessionDate: '2026-01-06', ret1m: n, ret3m: n }));
    const both = monthlyDistribution([...sample, ...extra]).groups;
    ok(both.rising.length === 2 && both.rising[0] === extra[0] && both.rising[1] === extra[2] && both.falling[0] === extra[1],
      'movement groups preserve table order and include rows beyond the visible page');
    const counts = resultProfile([{sector:'B'}, {sector:'A'}, {}, {sector:'B'}]);
    ok(JSON.stringify(counts) === JSON.stringify([['B',2],['A',1]]), 'filtered results count each sector once and omit unclassified rows');
  });

  // 3. Mounted on a wide screen: nothing is chosen for the reader, the arrows walk the rows and the evidence follows.
  await section('3', async () => {
    const { createFakeDocument, shellIds } = await load('scripts/lib/fake-dom.mjs');
    const { createStore } = await load('src/state/store.js');
    const { createScreenerPage } = await load('src/ui/pages/screener.js');
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const mount = (narrow) => {
      const doc = createFakeDocument({ ids: shellIds(html) });
      const make = doc.createElement.bind(doc);
      doc.createElement = (tag) => Object.assign(make(tag), { focus() { doc.activeElement = this; } });
      const metadata = { asOf: '2026-12-12T00:00:00Z', factorSessionDateByMarket: { US: '2026-12-11' }, ranking: { available: true, ranked: 819, activeFactors: Object.keys(FACTOR_WEIGHTS), appliedFactorWeights: FACTOR_WEIGHTS } };
      const store = createStore({ initialState: { screener: { status: 'ready', rows: ROWS, metadata } } });
      doc.getElementById('scr-passed-only').checked = false;
      doc.getElementById('scr-why-drawer').hidden = true; // as the shell declares it
      doc.getElementById('screener-results-table').appendChild(doc.createElement('thead'));
      const matchMedia = (query) => ({ matches: narrow && query === '(max-width: 1199px)', addEventListener() {}, removeEventListener() {} });
      createScreenerPage({ documentRef: doc, store, root: { fetch: () => Promise.reject(new Error('offline')), _liveData: {}, matchMedia }, readLiveData: () => ({}), workbench: { run: async () => null, getDefaultScreens: () => [] } }).mount();
      const body = doc.getElementById('screener-results-body');
      const rows = () => [...(body.children || [])].filter((tr) => tr.dataset?.aioScreenerTicker);
      const arrow = (tr, key = 'ArrowDown') => body.dispatchEvent({ type: 'keydown', key, target: tr, preventDefault() {} });
      return { doc, body, rows, arrow };
    };

    const wide = mount(false);
    const drawer = wide.doc.getElementById('scr-why-drawer');
    ok(wide.rows().length === 3, 'v61.05 the fixture mounts three rows', String(wide.rows().length));
    ok(drawer.hidden === true && wide.rows().every((tr) => tr.getAttribute('aria-selected') === 'false'),
      'v61.05 a wide screen opens with no row chosen and the evidence put away (its idle line shows)', `${drawer.hidden} ${wide.rows().map((tr) => tr.getAttribute('aria-selected')).join(',')}`);
    wide.arrow(wide.rows()[0]);
    ok(drawer.hidden === false && wide.doc.getElementById('scr-why-title').textContent === 'MSFT',
      'v61.05 ArrowDown on the first row moves the choice to the second and the docked evidence follows', `${drawer.hidden} ${wide.doc.getElementById('scr-why-title').textContent}`);
    ok(wide.doc.activeElement?.dataset?.aioScreenerTicker === 'MSFT', 'v61.05 focus stays on the rows, on the newly chosen one', String(wide.doc.activeElement?.dataset?.aioScreenerTicker));
    const msft = wide.rows().find((tr) => tr.dataset.aioScreenerTicker === 'MSFT');
    wide.arrow(msft, 'ArrowUp');
    ok(wide.doc.getElementById('scr-why-title').textContent === 'AAPL' && wide.doc.activeElement?.dataset?.aioScreenerTicker === 'AAPL', 'v61.05 ArrowUp walks back with the evidence', wide.doc.getElementById('scr-why-title').textContent);

    const narrow = mount(true);
    narrow.arrow(narrow.rows()[0]);
    ok(narrow.doc.activeElement?.dataset?.aioScreenerTicker === 'MSFT' && narrow.doc.getElementById('scr-why-drawer').hidden === true,
      'v61.05 below 1200px the arrows move focus only; the sheet opens on a tap or Enter', `${narrow.doc.activeElement?.dataset?.aioScreenerTicker} ${narrow.doc.getElementById('scr-why-drawer').hidden}`);
  });
}

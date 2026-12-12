// v61.02 review (stream w7-screener): the screener row and its inspector read one record (A-13), one lead score per face
// (A-09), the default view's columns fit the width left beside the inspector and the AI panel (A-14, C-20), the sort
// buttons take the right particle (C-07) and the pass count is the view's head (C-16). Rows frozen from the 2026-11-23
// artifact (scripts/ci-screener-rank-redesign-check.mjs FROZEN, with the factor fields the inspector reads).
import { readFileSync } from 'node:fs';
import path from 'node:path';

const FACTOR_WEIGHTS = Object.freeze({ momentum: 0.2, lowvol: 0.2, value: 0.2, quality: 0.2, trend: 0.1, kalman: 0.1 });
const ROWS = Object.freeze([
  // Held by the trend gate (under the 200-day line, a five-session break): its checks are 주의 신호 on both faces.
  { sym: 'MU', name: 'Micron Technology', sector: 'Technology', rank: 100, overallRank: 1, _compositeZ: 2.1, ret5d: -23.62, adrPct: 6.8, pctSma20: -24.42, pctSma50: -34.83, pctSma200: -23.05, rsi: 29.5, factorCoverage: 1,
    factorScores: { momentum: 100, lowvol: 37, value: 76, quality: 82, trend: 52, kalman: 60 } },
  // Not held, two model checks (under the 20- and 50-day lines): no caution count anywhere — the old inspector said 2.
  { sym: 'AAPL', name: 'Apple', sector: 'Technology', rank: 97, overallRank: 2, _compositeZ: 1.9, ret5d: -1.2, adrPct: 2.25, pctSma20: -2.8, pctSma50: -1.3, pctSma200: 12.97, rsi: 46.6, factorCoverage: 1,
    factorScores: { momentum: 54, lowvol: 82, value: 40, quality: 75, trend: 66, kalman: 48 } },
  // Clean, with part of the weighted evidence missing: the one coverage figure is 80%.
  { sym: 'KO', name: 'Coca-Cola', sector: 'Consumer Defensive', rank: 96, overallRank: 3, _compositeZ: 1.7, ret5d: 0.5, adrPct: 1.68, pctSma20: 1.19, pctSma50: 5.65, pctSma200: 15.62, rsi: 58, factorCoverage: 0.8,
    factorScores: { momentum: 61, lowvol: 90, quality: 70, trend: 72 } }
].map((row) => ({ ...row, market: 'US', screenStatus: 'passed', screenRank: row.overallRank, rankingEligibility: 'eligible', factorSessionDate: '2026-11-20' })));

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const textOf = (node) => (node == null ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : String(node.textContent ?? '') + (node.children || []).map(textOf).join(''));

  // ── 1. One record: the rank cell and the inspector print the same caution count, coverage and rank basis ──────────
  const record = await load('src/domain/screener/row-record.js');
  const byRecord = Object.fromEntries(ROWS.map((row) => [row.sym, record.screenerRowRecord(row, { rankedCount: 819 })]));
  ok(byRecord.MU.caution.count === 5 && byRecord.AAPL.caution.count === 0 && byRecord.KO.caution.count === 0,
    'v61.02 the caution count is the held row\'s model checks and zero for a row the trend gate does not hold', JSON.stringify(ROWS.map((row) => [row.sym, byRecord[row.sym].caution.count])));
  ok(byRecord.KO.evidencePct === 80 && record.evidenceText(byRecord.KO) === '순위 근거 80%', 'v61.02 the one coverage figure is the rank\'s weighted evidence share', record.evidenceText(byRecord.KO));
  ok(record.rankBasisText(byRecord.AAPL) === '백분위 97 · 미국 819종목 중 2위' && record.rankBasisText(record.screenerRowRecord(ROWS[1], { hold: true })) === '순위 계산 보류',
    'v61.02 the rank names its score, the set it ranks within and its place there', record.rankBasisText(byRecord.AAPL));
  const average = record.weightedFactorAverage(ROWS[1].factorScores, FACTOR_WEIGHTS).average;
  ok(Math.abs(average - 61.6) < 0.05, 'v61.02 the bars\' weighted average is its own named figure (AAPL 61.6 beside percentile 97)', String(average));

  const { createFakeDocument, shellIds } = await load('scripts/lib/fake-dom.mjs');
  const { createStore } = await load('src/state/store.js');
  const { createScreenerPage } = await load('src/ui/pages/screener.js');
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const doc = createFakeDocument({ ids: shellIds(html) });
  const metadata = { asOf: '2026-11-23T08:25:00Z', factorSessionDateByMarket: { US: '2026-11-20' }, ranking: { available: true, ranked: 819, activeFactors: Object.keys(FACTOR_WEIGHTS), appliedFactorWeights: FACTOR_WEIGHTS } };
  const store = createStore({ initialState: { screener: { status: 'ready', rows: ROWS, metadata } } });
  doc.getElementById('scr-passed-only').checked = false;
  doc.getElementById('screener-results-table').appendChild(doc.createElement('thead')); // the shell's header row host
  createScreenerPage({ documentRef: doc, store, root: { fetch: () => Promise.reject(new Error('offline')), _liveData: {} }, readLiveData: () => ({}), workbench: { run: async () => null, getDefaultScreens: () => [] } }).mount();
  const body = doc.getElementById('screener-results-body');
  const rowsShown = [...(body.children || [])].filter((tr) => tr.dataset?.aioScreenerTicker);
  ok(rowsShown.length === 3, 'v61.02 the fixture mounts three table rows', String(rowsShown.length));
  for (const tr of rowsShown) {
    const sym = tr.dataset.aioScreenerTicker;
    const cell = [...tr.children].find((td) => td.dataset?.columnKey === 'rank');
    tr.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    const preview = String(doc.getElementById('scr-why-preview').textContent || '');
    const status = String(doc.getElementById('scr-why-status').textContent || '');
    const rankline = String(doc.getElementById('scr-why-rankline').textContent || '');
    const cellCaution = (textOf(cell).match(/주의 신호 (\d+)개/) || [])[1] || '0';
    const panelCaution = (preview.match(/주의 신호 (\d+)개/) || [])[1] || '0';
    const expected = byRecord[sym];
    ok(cellCaution === panelCaution && Number(cellCaution) === expected.caution.count,
      `v61.02 ${sym}: the row cell and the inspector print one caution count`, `cell ${cellCaution}, inspector ${panelCaution}, record ${expected.caution.count}`);
    ok(status.includes(`순위 근거 ${expected.evidencePct}%`) && !/필요한 값|팩터 근거/.test(`${status} ${doc.getElementById('scr-why-status').title || ''}`),
      `v61.02 ${sym}: the inspector quotes the record's one coverage figure`, status);
    ok(rankline.startsWith(`백분위 ${expected.percentile}`) && rankline.includes(`${expected.ordinal}위`) && textOf(cell).includes(String(expected.percentile)),
      `v61.02 ${sym}: the inspector's lead score is the row's percentile with its set and place`, rankline);
  }

  // ── 2. C-07: the sort buttons take 으로 after a final consonant; the row label is Korean ─────────────────────────
  const sortLabels = [...(doc.getElementById('screener-results-table').querySelectorAll('button') || [])].map((button) => button.getAttribute('aria-label') || '');
  ok(sortLabels.includes('종목으로 정렬') && sortLabels.includes('가격으로 정렬') && sortLabels.includes('1개월로 정렬') && !sortLabels.some((label) => /[가-힣]로 정렬/.test(label) && /(종목|가격)로/.test(label)),
    'v61.02 the sort buttons read 종목으로 · 가격으로 · 1개월로 정렬', JSON.stringify(sortLabels));
  ok(rowsShown.every((tr) => !/Why/.test(tr.getAttribute('aria-label') || '') && /순위 근거/.test(tr.getAttribute('aria-label') || '')), 'v61.02 the row label names the 순위 근거 in Korean', rowsShown[0]?.getAttribute('aria-label'));

  // ── 3. C-16: the pass count is the view's head sentence ────────────────────────────────────────────────────────
  ok(/^종목이 조건을 통과했습니다\.$/.test(String(doc.getElementById('scr-result-unit').textContent || '')) && /^\d+$/.test(String(doc.getElementById('screener-result-count').textContent || '')),
    'v61.02 the pass count reads as one sentence, its number alone in the count span', `${doc.getElementById('screener-result-count').textContent}${doc.getElementById('scr-result-unit').textContent}`);
  ok(doc.getElementById('scr-head-line') == null, 'v61.02 the method sentence is not a second head above the conditions (it is the 순위 계산 기준 fold\'s first card)');

  // ── 4. A-14 / C-20: column priority at three widths, as a pure function ──────────────────────────────────────────
  const fit = await load('src/ui/pages/screener/column-fit.js');
  const { getVisibleColumns } = await load('src/ui/pages/screener/table.js');
  const overview = getVisibleColumns('overview');
  const keys = (width) => fit.fitColumns(overview, width).map((column) => column.key).join(',');
  ok(keys(720) === 'capOrder,sym,price,ret1m,ret3m,range52,rank,watchlist', 'v61.02 at 720px the default view keeps all eight columns', keys(720));
  ok(keys(500) === 'capOrder,sym,price,ret1m,rank,watchlist', 'v61.02 at 500px 52주 위치 and 3개월 go first', keys(500));
  ok(keys(364) === 'sym,price,ret1m,rank', 'v61.02 at 364px (AI panel and inspector open, or a phone) 종목 · 가격 · 1개월 · 백분위 stay', keys(364));
  ok(keys(0).split(',').length === overview.length && fit.FITTED_PRESETS.has('overview') && !fit.FITTED_PRESETS.has('all'), 'v61.02 an unmeasured width keeps every column, and only the default view is fitted');
}

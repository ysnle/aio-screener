// The evidence-beside-price table (domain/themes/sector-evidence.js) for any group list: the 11 sectors on the sector
// card's 근거 tab and the themes on the 테마 순위 tab. One row per group, strongest 1-month gap to the index first: where it
// is strong (1개월 지수 대비) → whether breadth holds it (20/50/200일선 위, 52주 저점·고점 근처) → whether estimates hold it
// (4주 추정 상향·하향 종목) → the price × estimates cell. A cell below its floor reads '—'.
import { el } from './dom.js';
import { signedFill, signedScale, signedTrack } from './signed-bar.js';
import { signedText, directionOf } from '../../domain/shared/number.js';
import { PRICE_ESTIMATE_WORDS, PRICE_SIDE_WORDS, SECTOR_SMA_FIELDS } from '../../domain/themes/sector-evidence.js';
import { GROUP_REVISION_WORDS } from '../../domain/themes/group-revisions.js';
import { RRG_BORDER_WORD, RRG_QUADRANT_WORDS } from '../../domain/themes/rrg.js';
import { NEAR_HIGH_PCT } from '../../domain/themes/near-high.js';
import { relativeBand } from '../../domain/themes/recent-check.js';
import { CONSENSUS_NET_REVISION_FLOOR } from '../../domain/fundamental/consensus-limits.js';
import { SECTOR_MIN_MEMBERS } from '../../domain/market/indices/index-earnings.js';

const toneOf = (dir) => (dir === 'up' ? ' is-up' : dir === 'down' ? ' is-down' : '');

/** The table's method note (its hover): population, floors and the two sides' rules. */
export const evidenceMethodText = (minMeasured, population, priceBasis) => `${population} 기준, 측정 ${minMeasured}종목 미만은 —. 고점 근처 = 52주 종가 고점의 ${NEAR_HIGH_PCT}% 안, 저점 근처 = 52주 저점(장중)에서 ${NEAR_HIGH_PCT}% 위 안. 1개월 지수 대비 = ${priceBasis}, ±${relativeBand('ret1m')}%p 안은 지수와 비슷. 4주 추정 = 종목마다 상향 − 하향 ${CONSENSUS_NET_REVISION_FLOOR}건 이상이면 그 방향, 측정 ${SECTOR_MIN_MEMBERS}종목 이상에서 상향 종목이 하향 종목보다 많으면 상향 우위`;

/** The two-sided near-low (left) / near-high (right) bar of one extremes count. */
export const extremesTrack = (doc, ext, max) => signedTrack(doc, [signedFill(doc, -ext.lowShare, max, { digits: 0 }), signedFill(doc, ext.share, max, { digits: 0 })], 'thp-evidence-track');

/**
 * @param {Document} doc
 * @param {object[]} groups sector-evidence rows (buildSectorEvidence sectors or buildThemeEvidence themes)
 * @param {{ nameOf: (row:object) => string, quadrant?: boolean, ariaLabel: string, rowKey: (row:object) => string }} options
 * @returns {HTMLElement} the scrolling table region
 */
export function evidenceTable(doc, groups, { nameOf, quadrant = false, ariaLabel, rowKey }) {
  const heads = [quadrant ? '섹터' : '테마', ...(quadrant ? ['회전(약 50일)'] : []), '1개월 지수 대비', ...SECTOR_SMA_FIELDS.map(([, label]) => `${label} 위`), '52주 저점·고점 근처', '4주 추정 상향·하향 종목', '가격×추정'];
  const rows = [...groups].sort((a, b) => (b.rel1m ?? -Infinity) - (a.rel1m ?? -Infinity));
  const max = signedScale(rows.flatMap((row) => [row.extremes.share, row.extremes.lowShare]), 10);
  const table = el(doc, 'table', null, 'thp-member-table');
  const hr = el(doc, 'tr');
  for (const label of heads) hr.append(el(doc, 'th', label));
  const body = el(doc, 'tbody');
  const shareCell = (part) => { const td = el(doc, 'td', part.share == null ? '—' : `${part.share}% ${part.hit}/${part.measured}`, 'is-num'); td.title = `측정 ${part.measured}종목`; return td; };
  for (const row of rows) {
    const tr = el(doc, 'tr');
    tr.dataset.themePerformanceRow = rowKey(row);
    const cells = [el(doc, 'td', nameOf(row))];
    if (quadrant) cells.push(el(doc, 'td', row.quadrant === 'Border' ? RRG_BORDER_WORD : RRG_QUADRANT_WORDS[row.quadrant] || '—'));
    const rel = el(doc, 'td', row.rel1m == null ? '—' : `${signedText(row.rel1m, 1)}%p`, `is-num${toneOf(directionOf(row.rel1m, 1))}`);
    if (row.priceSide) rel.title = PRICE_SIDE_WORDS[row.priceSide];
    const ext = row.extremes;
    const extCell = el(doc, 'td', null, 'is-num');
    if (ext.share != null) extCell.append(extremesTrack(doc, ext, max));
    extCell.append(ext.share == null ? '—' : `${ext.low}·${ext.near}/${ext.measured}`);
    extCell.title = `52주 저점 근처 ${ext.low}종목, 고점 근처 ${ext.near}종목 / 측정 ${ext.measured}종목`;
    const count = row.revision;
    const rev = el(doc, 'td', count ? `${GROUP_REVISION_WORDS[count.dir]} ${count.up}·${count.down}/${count.measured}` : '—', `is-num${toneOf(count?.dir)}`);
    if (count) rev.title = `상향 ${count.up}종목, 하향 ${count.down}종목, 방향 없음 ${count.flat}종목 / 측정 ${count.measured}종목`;
    cells.push(rel, ...SECTOR_SMA_FIELDS.map(([field]) => shareCell(row.sma[field])), extCell, rev, el(doc, 'td', row.cell ? PRICE_ESTIMATE_WORDS[row.cell] : '—', 'thp-member-flag'));
    cells.forEach((td, index) => { td.dataset.label = heads[index]; });
    tr.append(...cells);
    body.append(tr);
  }
  const thead = el(doc, 'thead');
  thead.append(hr);
  table.append(thead, body);
  const region = el(doc, 'div', null, 'aio-table-scroll thp-member-scroll');
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', ariaLabel);
  region.tabIndex = 0;
  region.append(table);
  return region;
}

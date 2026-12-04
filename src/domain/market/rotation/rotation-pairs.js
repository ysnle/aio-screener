// 테마와 섹터's rotation readers (themes-rotation.js): the session in one sentence, every window's word, the pair rows and a
// theme detail's split. Split from rotation-read.js so 오늘 and 시장 상태, which print only the face line and the
// strip, load the read without them.
import { say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { ROTATION_GROUPS, ROTATION_UNIONS, ROTATION_PAIRS, ROTATION_RULES, named } from './rotation-read.js';

const windowName = (read, win) => (win.id === 'd1' ? '하루' : win.id === 'low' && read.low ? `${shortDate(read.low)} 저점 뒤` : win.label);

/** 테마와 섹터's first block: the session in one sentence with two figures (the group furthest ahead and the one furthest behind). */
export function rotationDaySaid(read) {
  const win = read?.windows?.find((item) => item.id === 'd1');
  if (!win?.state) return NOTHING;
  const d = shortDate(read.asOf);
  if (win.state.startsWith('together')) return say('{d} 하루 {word} — 묶음이 모두 기준 {ref}와 같은 쪽으로 움직였습니다.', { d, word: win.word, ref: named(read, win, 'market') });
  const shown = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => win.cells[id]).sort((a, b) => win.rel[b] - win.rel[a]);
  if (shown.length < 2) return NOTHING;
  return say('{d} 하루 {word} — 가장 앞선 묶음은 {top}, 가장 뒤처진 묶음은 {bottom}입니다.', { d, word: win.word, top: named(read, win, shown[0]), bottom: named(read, win, shown.at(-1)) });
}

/** The state word of every window in one line, and the group behind the reference in every one of them (no figures). */
export function rotationWindowsSaid(read) {
  const stated = (read?.windows || []).filter((win) => win.state && win.state !== 'none');
  if (!stated.length) return NOTHING;
  const behind = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => stated.every((win) => win.laggards.includes(id)));
  return sayJoin([
    say('{list}.', { list: stated.map((win) => `${windowName(read, win)} ${win.word}`).join(', ') }),
    behind.length ? say('{g}는 이 기간 모두 기준보다 뒤처졌습니다.', { g: behind.map((id) => read.labelOf(id)).join('·') }) : NOTHING
  ], ' ');
}

// The pairs by their short names, and the side a diverging gap favours.
const PAIR_NAMES = Object.freeze({ 'security-software': ['보안', '그 밖 소프트웨어'], 'semis-software': ['반도체', '소프트웨어'], 'ai-market': ['AI·반도체', '시장'] });
/** The pair rows of the rotation table: [{ id, label, cells: { [windowId]: { gap, word } } }]; the word names the side ahead. */
export function rotationPairRows(read) {
  if (!read) return [];
  return ROTATION_PAIRS.map((pair) => {
    const [a, b] = PAIR_NAMES[pair.id];
    const cells = {};
    for (const win of read.windows) {
      const item = win.pairs.find((p) => p.id === pair.id);
      if (item) cells[win.id] = { gap: item.gap, word: item.diverges ? `${item.gap > 0 ? a : b} 우위` : '차이 작음' };
    }
    return { id: pair.id, label: `${a} 대 ${b}`, cells };
  }).filter((row) => Object.keys(row.cells).length);
}

/**
 * The window a theme detail's split is told on (the pair's longest diverging window) and the bars under the lead: every
 * group with a cell on that window, furthest ahead first, then the reference. null when no window shows the pair apart.
 */
export function rotationPairWindow(read, themeId) {
  const pairId = themeId === 'software' ? 'security-software' : themeId === 'semiconductor' || themeId === 'ai_infra' ? 'semis-software' : null;
  if (!read || !pairId) return null;
  const win = ['s20', 'low', 's5', 'd1'].map((id) => read.windows.find((item) => item.id === id)).find((item) => item?.pairs.some((p) => p.id === pairId && p.diverges));
  if (!win) return null;
  const ids = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => win.cells[id]).sort((a, b) => win.cells[b].median - win.cells[a].median);
  return { win, pair: win.pairs.find((p) => p.id === pairId), bars: [...ids, ...(win.cells.market ? ['market'] : [])].map((id) => ({ id, label: read.labelOf(id), n: id === 'market' ? read.marketCount : read.members[id], value: win.cells[id].median })) };
}

/**
 * A theme detail's lead for its split: the pair on its longest diverging window, each side named once (a union by the part
 * that went further), three figures at most. NOTHING when no window shows the pair apart.
 */
export function rotationPairLead(read, themeId) {
  const found = rotationPairWindow(read, themeId);
  if (!found) return NOTHING;
  const { win, pair } = found;
  const side = (id) => {
    const union = ROTATION_UNIONS[id];
    if (!union) return id;
    const base = win.cells[id].median, way = Math.sign(base) || -1;
    return union.of.filter((p) => win.cells[p] && way * (win.cells[p].median - base) >= ROTATION_RULES.partGapPp).sort((a, b) => way * (win.cells[b].median - win.cells[a].median))[0] || id;
  };
  return say('{w} {a}, {b} — {parent} 안에서 갈렸습니다.', { w: windowName(read, win), a: named(read, win, side(pair.a)), b: named(read, win, side(pair.b)), parent: pair.parent });
}

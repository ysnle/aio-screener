// 테마와 섹터 › 요약 owns where the money went (rotation-read.js through the shared opening): block 1 is the session in one
// sentence over the groups' day bars, block 2 the groups × windows table with the pair rows and one line of window words.
// Every row opens its theme. A theme detail page of software or chips leads its split with its pair (rotation-pairs.js rotationPairLead).
import { el } from './dom.js';
import { readMarketOpening } from './market-story.js';
import { rotationHeat } from './rotation-block.js';
import { signedBar } from './signed-bar.js';
import { signedText } from '../../domain/shared/number.js';
import { ROTATION_GROUPS, ROTATION_UNIONS } from '../../domain/market/rotation/rotation-read.js';
import { rotationDaySaid, rotationWindowsSaid, rotationPairRows, rotationPairLead, rotationPairWindow } from '../../domain/market/rotation/rotation-pairs.js';
import { ROTATION_LABEL } from '../../domain/market/story/market-story.js';

const themeOf = (groupId) => ROTATION_GROUPS.find((spec) => spec.id === groupId)?.theme || null;
const openLink = (doc, label, themeId) => {
  const b = el(doc, 'button', label, 'flow-next-link');
  b.type = 'button';
  b.dataset.action = 'showThemeDetail';
  b.dataset.arg = themeId;
  return b;
};

/** Paints block 1 into the hero (#rrg-rotation-read and the strip under it) and block 2 (#themes-rotation). Returns whether it shows. */
export function renderThemesRotation({ documentRef: doc, root }) {
  const hero = doc?.getElementById?.('rrg-rotation-read');
  const card = hero?.parentElement;
  if (!card) return false;
  const read = readMarketOpening(root, null)?.rotation || null;
  let host = doc.getElementById('themes-rotation');
  if (!host) {
    host = el(doc, 'section', null, 'sx-card themes-rotation');
    host.id = 'themes-rotation';
    host.setAttribute('aria-label', ROTATION_LABEL);
    card.insertAdjacentElement('afterend', host);
  }
  card.querySelector('.themes-day')?.remove();
  const heat = rotationHeat(doc, read, { sortBy: 's20', link: themeOf, pairs: rotationPairRows(read) });
  if (!heat) { host.replaceChildren(); host.hidden = true; return false; }
  // Block 1: the day's sentence is the screen's headline (the sector evidence head no longer writes it).
  const day = rotationDaySaid(read);
  if (day.text) {
    hero.textContent = day.text;
    hero.dataset.headline = '';
    // The card's kicker shows once the bars sit under the sentence, so sentence and bars read as one block.
    const kicker = card.querySelector('.sx-kicker');
    if (kicker) { kicker.textContent = '하루 자금 흐름'; kicker.classList.remove('sr-only'); }
    // The day's bars: each group's session median and the reference's, furthest ahead first.
    const win = read.windows.find((item) => item.id === 'd1');
    const ids = [...ROTATION_GROUPS.map((spec) => spec.id).filter((id) => win.cells[id]).sort((a, b) => win.cells[b].median - win.cells[a].median), 'market'].filter((id) => win.cells[id]);
    const box = groupBars(doc, ids.map((id) => ({ label: read.labelOf(id), n: id === 'market' ? read.marketCount : read.members[id], value: win.cells[id].median })), 'themes-day');
    box.dataset.sectionVisual = 'rotation-day-bars';
    const top = win.leaders?.[0];
    if (themeOf(top)) box.append(openLink(doc, `${read.labelOf(top)} 테마 상세 →`, themeOf(top)));
    hero.insertAdjacentElement('afterend', box);
  }
  const words = rotationWindowsSaid(read);
  host.replaceChildren(el(doc, 'h2', ROTATION_LABEL, 'sx-kicker'), ...(words.text ? [el(doc, 'p', words.text, 'flow-lead')] : []), heat);
  host.hidden = false;
  return true;
}

// One bar per group: label with its member count, the signed bar, the value (one window, one label).
function groupBars(doc, bars, className) {
  const max = Math.max(1, ...bars.map((bar) => Math.abs(bar.value)));
  const box = el(doc, 'div', null, className);
  for (const bar of bars) {
    const line = el(doc, 'div', null, 'stock-read-bars');
    const row = el(doc, 'div', null, 'stock-read-bar-row');
    row.append(signedBar(doc, bar.value, max), el(doc, 'span', signedText(bar.value, 1, '%'), 'stock-read-bar-value'));
    line.append(el(doc, 'span', `${bar.label} ${bar.n}`, 'stock-read-bar-label'), row);
    box.append(line);
  }
  return box;
}

/**
 * A detail page's split (software: security against SaaS; chips and AI infrastructure: chips against software): the lead
 * and the groups' bars on the lead's own window. null when the pair is not apart on any window.
 */
export function themeRotationPair(doc, root, themeId) {
  const read = readMarketOpening(root, null)?.rotation || null;
  const said = rotationPairLead(read, themeId);
  const found = rotationPairWindow(read, themeId);
  if (!said.text || !found) return null;
  // Only this theme's own groups and the pair's sides (unions read as their parts); the other
  // bundles and the all-theme reference belong to 요약's table (소프트웨어 drew 반도체 and AI 인프라 bars).
  const sides = [found.pair?.a, found.pair?.b].flatMap((id) => ROTATION_UNIONS[id]?.of || [id]);
  const bars = found.bars.filter((bar) => themeOf(bar.id) === themeId || sides.includes(bar.id));
  return [el(doc, 'p', said.text, 'flow-lead theme-detail-rotation'), groupBars(doc, bars.length >= 2 ? bars : found.bars, 'theme-detail-rotation-bars')];
}

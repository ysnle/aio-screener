// 테마와 섹터 › 요약 owns where the money went (rotation-read.js through the shared opening): block 1 is the session in one
// sentence over the groups' day bars, block 2 the groups × windows table with the pair rows and one line of window words.
// Every row opens its theme. A theme detail page of software or chips leads its split with its pair (rotation-pairs.js rotationPairLead).
import { el } from './dom.js';
import { readMarketOpening } from './market-story.js';
import { rotationHeat } from './rotation-block.js';
import { signedBar } from './signed-bar.js';
import { changeText } from '../../domain/shared/number.js';
import { withSubjectParticle, withTopicParticle } from '../../domain/content/korean-particle.js';
import { ROTATION_GROUPS, ROTATION_UNIONS, rotationMembers } from '../../domain/market/rotation/rotation-read.js';
import { themeFlowSaid, themeEventCause } from '../../domain/themes/theme-read.js';
import { whyRows } from '../../domain/market/day/why-rows.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';
import { rotationWindowsSaid, rotationPairRows, rotationPairLead, rotationPairWindow } from '../../domain/market/rotation/rotation-pairs.js';
import { ROTATION_LABEL } from '../../domain/market/story/market-story.js';

const themeOf = (groupId) => ROTATION_GROUPS.find((spec) => spec.id === groupId)?.theme || null;
const openLink = (doc, label, themeId) => {
  const b = el(doc, 'button', label, 'flow-next-link');
  b.type = 'button';
  b.dataset.action = 'showThemeDetail';
  b.dataset.arg = themeId;
  return b;
};

/**
 * The session's cause of a rotation group, by the same rule as the theme detail's 왜 (theme-read.js themeEventCause): the
 * ledger's group move of the group's theme and its cause (move-reason.js groupReason, what 오늘 and 브리핑 say) first, else
 * the session's 왜 rows of its members, a cause only one member had coming back as that member's (`member`). null without
 * the market-day ledger.
 */
function groupCauseOf(root) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day) return null;
  let rows = null;
  const members = rotationMembers(root?.THEME_MAP || []);
  return (groupId, dir) => {
    rows ||= whyRows(day, { limit: 500, briefs: root[EVENT_BRIEFS.key] || null, calendar: root[EARNINGS_CALENDAR.key] || null });
    const spec = ROTATION_GROUPS.find((item) => item.id === groupId);
    const theme = (root?.THEME_MAP || []).find((item) => item?.id === spec?.theme);
    return themeEventCause(rows, { members: members[groupId] || [], leaders: theme?.leaderHighlight || [], dir, day, group: spec?.theme ? `theme:${spec.theme}` : null });
  };
}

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
  // index.html holds the head card's and this block's measured heights (themes-page.css [data-pending], :empty) while the
  // rotation read has not arrived; the first paint with the read decides them (a read without a table hides the block).
  if (!read) return false;
  card.querySelector('.themes-day')?.remove();
  delete card.dataset.pending;
  // Block 1: where the session's money left and went (theme-read.js themeFlowSaid) is the screen's headline.
  const day = themeFlowSaid(read, { causeOf: groupCauseOf(root) });
  // With the day bars under that head, the table's own session column would print the same medians a second time.
  const heat = rotationHeat(doc, read, { sortBy: 's20', link: themeOf, pairs: rotationPairRows(read), omit: day.text ? ['d1'] : [] });
  if (!heat) { host.replaceChildren(); host.hidden = true; return false; }
  if (day.text) {
    // The head's lede (head-rank.js) sat between the head and the old bars; the new bars go right after the head, so a kept
    // lede was stranded under them and a second one was split off (12/8: the 5-session sentence twice). Only a repaint of
    // the head drops it: without a day read the head and its lede are sectors.js's and stay.
    card.querySelectorAll(':scope > [data-head-lede]').forEach((node) => node.remove());
    hero.textContent = day.text;
    hero.dataset.headline = '';
    hero.dataset.rotationDay = ''; // the ~50-session reading (themes/sectors.js) then stays under the bars, not in the head
    // The card's kicker shows once the bars sit under the sentence, so sentence and bars read as one block; 중간값 is the
    // median's plain face name (face-terms.js).
    const kicker = card.querySelector('.sx-kicker');
    if (kicker) { kicker.textContent = '하루 수익률 · 종목 중간값'; kicker.classList.remove('sr-only'); }
    // The day's bars: each group's session median and the reference's, furthest ahead first.
    const win = read.windows.find((item) => item.id === 'd1');
    const ids = [...ROTATION_GROUPS.map((spec) => spec.id).filter((id) => win.cells[id]).sort((a, b) => win.cells[b].median - win.cells[a].median), 'market'].filter((id) => win.cells[id]);
    const box = groupBars(doc, ids.map((id) => ({ label: read.labelOf(id), n: win.cells[id].n, value: win.cells[id].median })), 'themes-day');
    box.dataset.sectionVisual = 'rotation-day-bars';
    const top = win.leaders?.[0];
    if (themeOf(top)) box.append(openLink(doc, `${read.labelOf(top)} 테마 상세 →`, themeOf(top)));
    hero.insertAdjacentElement('afterend', box);
  }
  const words = rotationWindowsSaid(read);
  const flow = rotationWindowsLine(read) || words.text;
  host.replaceChildren(el(doc, 'h2', ROTATION_LABEL, 'sx-kicker'), ...(flow ? [el(doc, 'p', flow, 'flow-lead')] : []), heat);
  host.hidden = false;
  return true;
}

/**
 * Block 2's reading: the short and the long window compared — where five sessions sent the money against which groups
 * lead over twenty, and the group behind on every window — so the table under it reads as one story (no figure; the
 * table carries them). '' when the windows are missing.
 */
export function rotationWindowsLine(read) {
  const win = (id) => read?.windows?.find((item) => item.id === id) || null;
  const s5 = win('s5'), s20 = win('s20');
  if (!s5 || !s20) return '';
  const groups = ROTATION_GROUPS.map((spec) => spec.id);
  const top5 = groups.filter((id) => s5.leaders?.includes(id)).sort((a, b) => (s5.rel[b] ?? -Infinity) - (s5.rel[a] ?? -Infinity))[0] || null;
  const lead20 = groups.filter((id) => s20.leaders?.includes(id));
  const names = (ids) => ids.map((id) => read.labelOf(id)).join('·');
  const behind = groups.filter((id) => read.windows.every((item) => item.cells?.[id] && item.laggards?.includes(id)));
  const parts = [];
  // Ahead of the reference is not up: a leader that fell over the window fell less, and no money "went" there.
  const rose = (w, id) => Number.isFinite(w.cells?.[id]?.median) && w.cells[id].median > 0;
  if (top5 && lead20.length && !lead20.includes(top5)) parts.push(rose(s5, top5)
    ? `5거래일로는 ${withSubjectParticle(read.labelOf(top5))} 앞섰지만, 20거래일로 앞선 곳은 ${names(lead20)}${lead20.length === 1 ? '뿐' : ''}입니다 — 짧은 반등과 긴 흐름을 이끄는 쪽이 다릅니다.`
    : `5거래일로는 ${withSubjectParticle(read.labelOf(top5))} 가장 덜 내렸지만, 20거래일로 앞선 곳은 ${names(lead20)}${lead20.length === 1 ? '뿐' : ''}입니다 — 짧은 흐름과 긴 흐름의 버팀목이 다릅니다.`);
  else if (top5 && lead20.includes(top5)) parts.push(rose(s5, top5) && rose(s20, top5)
    ? `5거래일과 20거래일 모두 ${withSubjectParticle(read.labelOf(top5))} 테마 종목 전체보다 앞섰습니다.`
    : `5거래일과 20거래일 모두 ${withSubjectParticle(read.labelOf(top5))} 테마 종목 전체보다 앞서, 상대적으로 버틴 쪽입니다.`);
  else if (lead20.length === 1 && s5.laggards?.includes(lead20[0])) parts.push(`${withTopicParticle(names(lead20))} 20거래일 동안 테마 전체를 앞섰지만 최근 5거래일은 뒤처졌습니다.`);
  else if (lead20.length) parts.push(`20거래일로 앞선 곳은 ${names(lead20)}입니다.`);
  if (behind.length) parts.push(`${withTopicParticle(names(behind))} 모든 기간에서 테마 종목 전체보다 뒤처졌습니다.`);
  return parts.join(' ');
}

// One bar per group: label with its member count, the signed bar, the value (one window, one label).
function groupBars(doc, bars, className) {
  const max = Math.max(1, ...bars.map((bar) => Math.abs(bar.value)));
  const box = el(doc, 'div', null, className);
  for (const bar of bars) {
    const line = el(doc, 'div', null, 'stock-read-bars');
    const row = el(doc, 'div', null, 'stock-read-bar-row');
    row.append(signedBar(doc, bar.value, max), el(doc, 'span', changeText(bar.value), 'stock-read-bar-value'));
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

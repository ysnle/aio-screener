// The cause verdicts (domain/market/day/day-cause.js): one row per candidate with its result and reason as a tag, and
// the board 오늘 shows under the session line — the attributed causes, then the held and excluded ones in one line.
import { el } from './dom.js';
import { CAUSE_WORDS, causeReasonWord } from '../../domain/market/day/day-cause.js';

// The result and reason as a tag (`inline`: plain words after the figures, in a line that already says 보류·제외).
function causeParts(doc, row, { inline = false } = {}) {
  const words = `${CAUSE_WORDS.result[row.result]} · ${causeReasonWord(row)}`;
  // A headline is its title as written (the outlet's words); a release is named as the release beside its yields.
  const text = row.kind === 'headline' ? el(doc, 'span', row.title, 'source-headline') : el(doc, 'span', row.said.text);
  if (row.kind === 'release') text.prepend(el(doc, 'b', `${CAUSE_WORDS.release} `));
  const alt = row.alternative ? [el(doc, 'span', ` · ${CAUSE_WORDS.alternative} ${row.alternative.said.text}`)] : [];
  if (inline) return [text, el(doc, 'span', ` (${words})`, 'day-cause__why'), ...alt];
  return [el(doc, 'span', words, `sx-chip sx-chip--sm ${row.result === 'attributed' ? 'sx-chip--neutral' : 'sx-chip--warn'}`), ' ', text, ...alt];
}

/** One cause verdict: the tag, the figures (a headline: its title), and the alternative a held release points to. */
export function causeRow(doc, row, tag = 'li') {
  const item = el(doc, tag, null, 'day-cause__row');
  item.append(...causeParts(doc, row));
  return item;
}

/** The board (causeBoard): the attributed causes as rows, the held and excluded ones in one line; null when empty. */
export function causeBoardBlock(doc, board) {
  const attributed = board?.attributed || [], setAside = board?.setAside || [];
  if (!attributed.length && !setAside.length) return null;
  const box = el(doc, 'div', null, 'day-cause');
  box.dataset.part = 'causes';
  if (attributed.length) {
    const list = el(doc, 'ul', null, 'day-cause__list');
    list.setAttribute('aria-label', CAUSE_WORDS.label);
    list.append(...attributed.map((row) => causeRow(doc, row)));
    box.append(list);
  }
  if (setAside.length) {
    const line = el(doc, 'p', null, 'day-cause__aside');
    line.append(el(doc, 'b', CAUSE_WORDS.setAside), ...setAside.flatMap((row, i) => [i ? ' · ' : ' ', ...causeParts(doc, row, { inline: true })]));
    box.append(line);
  }
  return box;
}

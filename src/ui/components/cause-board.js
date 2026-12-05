// The cause verdicts (domain/market/day/day-cause.js): one row per candidate with its result and reason as a tag.
import { el } from './dom.js';
import { CAUSE_WORDS, causeReasonWord } from '../../domain/market/day/day-cause.js';

/** One cause verdict: the tag, the figures (a headline: its title), and the alternative a held release points to. */
export function causeRow(doc, row, tag = 'li') {
  const item = el(doc, tag, null, 'day-cause__row');
  const words = `${CAUSE_WORDS.result[row.result]} · ${causeReasonWord(row)}`;
  // A headline is its title as written (the outlet's words); a release is named as the release beside its yields.
  const text = row.kind === 'headline' ? el(doc, 'span', row.title, 'source-headline') : el(doc, 'span', row.said.text);
  if (row.kind === 'release') text.prepend(el(doc, 'b', `${CAUSE_WORDS.release} `));
  const alt = row.alternative ? [el(doc, 'span', ` · ${CAUSE_WORDS.alternative} ${row.alternative.said.text}`)] : [];
  item.append(el(doc, 'span', words, `sx-chip sx-chip--sm ${row.result === 'attributed' ? 'sx-chip--neutral' : 'sx-chip--warn'}`), ' ', text, ...alt);
  return item;
}

// Four-week estimate revisions counted over a group of listings — a theme, an AI layer, a sector. Each member is judged
// by the stock page's own rule (fundamental/consensus-limits.js memberRevision → revisionDirOf, which
// priceVersusRevisions uses) and the group's direction is groupDirOf over those counts: the side with more members.
// The index stage counts its sectors with the same two functions in its own member loop (index-earnings.js), so the
// index card's sector rows, the sector and theme evidence tables, the AI layer table and the rotation line all carry
// one count, and one group never hears two verdicts on its estimates.
import { SHARE_CLASS_OF, groupDirOf, memberRevision } from '../fundamental/consensus-limits.js';
import { readNumber } from '../shared/number.js';

export const GROUP_REVISION_WORDS = Object.freeze({ up: '상향 우위', down: '하향 우위', even: '엇비슷' });

// One listing under either share-class punctuation (BRK-B, BRK.B, BRK/B) is one member.
const upper = (sym) => String(sym || '').toUpperCase().replace(/[./]/g, '-');
/** A listing's consensus row under either share-class punctuation (BRK-B / BRK.B). */
const estimateOf = (estimates, sym) => estimates[sym] || estimates[sym.replace('-', '.')] || estimates[sym.replace('.', '-')] || null;

/**
 * @param {{ symbols: string[], consensus: object, now?: number, minMeasured?: number }} input
 * minMeasured: members with a reading (a direction or flat) before the group gets a direction.
 * @returns {{ up:number, down:number, flat:number, measured:number, listed:number, dir:'up'|'down'|'even'|null, asOf:string|null }|null}
 * null when no consensus is loaded.
 */
export function groupRevisions({ symbols = [], consensus = null, now = Date.now(), minMeasured = 1 } = {}) {
  const estimates = consensus?.rows && typeof consensus.rows === 'object' ? consensus.rows : null;
  if (!estimates) return null;
  const listed = [...new Set((Array.isArray(symbols) ? symbols : []).map(upper).filter(Boolean))];
  const members = listed.filter((sym) => !(Object.hasOwn(SHARE_CLASS_OF, sym) && listed.includes(SHARE_CLASS_OF[sym])));
  const count = { up: 0, down: 0, flat: 0, measured: 0, listed: members.length };
  let asOf = null;
  for (const sym of members) {
    const estimate = estimateOf(estimates, sym);
    // A row carrying only one of the two counts is not measured: a missing down-count is unknown, not zero, so it
    // cannot make the member read as raised.
    if (readNumber(estimate?.fwd?.up4w) == null || readNumber(estimate?.fwd?.down4w) == null) continue;
    const dir = memberRevision(estimate, now);
    if (!dir) continue;
    count[dir] += 1;
    count.measured += 1;
    const day = String(estimate.asOf).slice(0, 10);
    if (!asOf || day > asOf) asOf = day;
  }
  return { ...count, dir: groupDirOf(count, minMeasured), asOf };
}

// The light consensus rules: how old an estimate and the close beside it may be, when one listing's four-week revisions
// lean one way, and how a group of listings counts them. Kept apart from consensus-read.js so the index-earnings stage
// (in the boot path) and the group counts (themes/group-revisions.js) read the same limits and the same member rule
// without the stock card's whole reader.
import { readNumber } from '../shared/number.js';

export const CONSENSUS_MAX_AGE_DAYS = 21;
/** A close more than 10 calendar days old (about a week of sessions plus a holiday weekend) is not the current price. */
export const CONSENSUS_PRICE_MAX_AGE_DAYS = 10;
/** Net 4-week revisions (up − down) needed before the tone leans either way. */
export const CONSENSUS_NET_REVISION_FLOOR = 2;
// Dual share classes are one issuer: their weights add, their estimate revisions are counted once.
export const SHARE_CLASS_OF = Object.freeze({ GOOG: 'GOOGL', FOX: 'FOXA', NWS: 'NWSA' });
const DAY_MS = 86400000;

/** One listing's revision direction: 'up' · 'down', or null below the net floor. */
// A direction needs both four-week counts: a missing down-count is unknown, not zero (group-revisions.js reads the same).
export const revisionDirOf = (up4w, down4w) => {
  if (!Number.isFinite(up4w) || !Number.isFinite(down4w)) return null;
  const net = up4w - down4w;
  return Math.abs(net) >= CONSENSUS_NET_REVISION_FLOOR ? (net > 0 ? 'up' : 'down') : null;
};

/** An estimate dated inside the age limit (and not more than a day ahead of now). */
export const estimateCurrent = (asOf, now) => { const ms = Date.parse(asOf || ''); return Number.isFinite(ms) && now - ms <= CONSENSUS_MAX_AGE_DAYS * DAY_MS && ms - now <= DAY_MS; };

/** 'up' · 'down' · 'flat' for one listing, or null without a current consensus row carrying revision counts. */
export function memberRevision(estimate, now) {
  const fwd = estimate?.fwd || {};
  // A blank, NaN or '—' count is absent (readNumber); either count absent is "not collected", not "no change"
  // (consensusView revisionsKnown, group-revisions.js).
  const up4w = readNumber(fwd.up4w), down4w = readNumber(fwd.down4w);
  if (estimate?.unavailable || !estimateCurrent(estimate?.asOf, now) || up4w == null || down4w == null) return null;
  return revisionDirOf(up4w, down4w) || 'flat';
}

/** A group's direction from its members' counted directions: the side with more members, 'even' on a tie, null under the floor. */
export const groupDirOf = ({ up = 0, down = 0, measured = 0 } = {}, minMeasured = 1) => (!measured || measured < minMeasured ? null : up > down ? 'up' : down > up ? 'down' : 'even');

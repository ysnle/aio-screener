// The site read every stock's consensus revisions but never the index's. A strategist reads
// the S&P 500 as a whole first: are analysts raising or cutting next-year earnings (revision breadth leads the index EPS
// trend), what forward multiple the index trades on, and how its earnings yield compares with the 10-year real yield
// (the equity risk premium — the extra return stocks offer over an inflation-protected Treasury).
// Inputs are artifacts the site already publishes: member weights (screener metadata.indexWeights, IVV holdings),
// next-four-quarter consensus EPS with 4-week up/down revision counts (consensus-estimates.json), each member's completed
// close (screener row valuationPrice) and FRED DFII10. Nothing here is a forecast or a grade.
import { dataStateText } from '../../content/data-state.js';
import { CONSENSUS_PRICE_MAX_AGE_DAYS, SHARE_CLASS_OF, estimateCurrent, groupDirOf, memberRevision } from '../../fundamental/consensus-limits.js';
import { readNumber as finite } from '../../shared/number.js';

// A whole-index figure needs most of the index behind it; below this share of index weight it is withheld.
const DAY_MS = 86400000;
export const INDEX_EARNINGS_MIN_WEIGHT_PCT = 80;
// A sector line needs enough measured members that one company cannot set its sign.
export const SECTOR_MIN_MEMBERS = 8;
// The whole index's breadth: net revisions past this share of all revisions read as tilted one way. A sector is not
// judged on this — its direction is the count of its members' own directions (memberRevision, groupDirOf: the rule
// themes/group-revisions.js applies to themes and AI layers).
export const REVISION_TILT = 0.1;
/** 'up' · 'down' · 'even' for the whole index's breadth, or null without one. */
export const revisionTiltOf = (breadth) => (breadth == null ? null : breadth >= REVISION_TILT ? 'up' : breadth <= -REVISION_TILT ? 'down' : 'even');

function weightRows(weights) {
  const rows = Array.isArray(weights?.rows) ? weights.rows : [];
  // v59.45 (P17-EARNINGS-01): the weight is summed as the number it was checked as (a string weight concatenated).
  return rows.map((row) => (Array.isArray(row) ? { sym: row[0], sector: row[1], weight: row[2] } : row))
    .filter((row) => row?.sym && finite(row.weight) > 0)
    .map((row) => ({ ...row, weight: finite(row.weight) }));
}

const priceOf = (row) => finite(row?._valuationPrice ?? row?.valuationPrice ?? row?._valuationPePrice ?? row?.pePrice);

function revisionOf(stats) {
  const total = stats.up + stats.down;
  return total > 0 ? (stats.up - stats.down) / total : null;
}

// v58.63 (architecture audit F-DELTA-01): the index stage read every member's consensus and close without the age limits
// the stock card applies (consensusView: estimates within 21 days, closes within 10), so an outage kept publishing "최근 4주"
// breadth and a forward PER on old inputs. The same limits apply per member; an expired member leaves the coverage.
export function buildIndexEarnings({ rows = [], weights = null, consensus = null, realYield10 = null, realYieldAsOf = null, now = Date.now() } = {}) {
  const nowMs = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  // v59.45 (P17-EARNINGS-01): a close dated after now is not the latest close.
  const closeCurrent = (row) => { const day = String(row?.factorSessionDate || '').slice(0, 10); const ms = day ? Date.parse(`${day}T00:00:00Z`) : NaN; return Number.isFinite(ms) && ms <= nowMs && nowMs - ms <= CONSENSUS_PRICE_MAX_AGE_DAYS * DAY_MS; };
  const members = weightRows(weights);
  const estimates = consensus?.rows && typeof consensus.rows === 'object' ? consensus.rows : null;
  // v58.80 (first-users bundle 3): weights not loaded yet (null) is a load in progress, not "없습니다".
  if (!members.length || !estimates) return { available: false, reason: `${!members.length ? dataStateText(weights == null ? 'loading' : 'absent', '지수 구성 비중') : dataStateText('loading', '컨센서스 자료')}.` };
  const bySym = new Map((Array.isArray(rows) ? rows : []).map((row) => [String(row?.sym || row?.symbol || '').toUpperCase(), row]));
  const totalWeight = members.reduce((sum, row) => sum + row.weight, 0);
  const tally = () => ({ up: 0, down: 0, members: 0, weight: 0, count: { up: 0, down: 0, flat: 0, measured: 0 } });
  const all = tally();
  const sectors = new Map();
  let yieldWeight = 0; let yieldSum = 0; let fwdSum = 0; let trailSum = 0; let growthWeight = 0;
  let latest = null; let oldest = null;
  for (const member of members) {
    const sym = String(member.sym).toUpperCase();
    const est = estimates[sym] || estimates[sym.replace('-', '.')] || estimates[sym.replace('.', '-')];
    const fwd = est?.fwd;
    if (!fwd || !estimateCurrent(est.asOf, nowMs)) continue;
    if (est.asOf && (!latest || est.asOf > latest)) latest = est.asOf;
    if (est.asOf && (!oldest || est.asOf < oldest)) oldest = est.asOf;
    const secondClass = Object.hasOwn(SHARE_CLASS_OF, sym) && members.some((row) => String(row.sym).toUpperCase() === SHARE_CLASS_OF[sym]);
    // v59.59 (logic refactor): a member without both 4-week revision counts is not collected, not "0 up, 0 down" — it
    // used to add its weight to the revision coverage, so the 80% gate passed with a breadth resting on a few members.
    const revisionsKnown = finite(fwd.up4w) != null && finite(fwd.down4w) != null;
    if (revisionsKnown) {
      const up = secondClass ? 0 : finite(fwd.up4w);
      const down = secondClass ? 0 : finite(fwd.down4w);
      const sector = member.sector || '기타';
      const bucket = sectors.get(sector) || { sector, ...tally() };
      const read = secondClass ? null : memberRevision(est, nowMs);
      for (const target of [all, bucket]) {
        target.up += up; target.down += down; target.members += secondClass ? 0 : 1; target.weight += member.weight;
        if (read) { target.count[read] += 1; target.count.measured += 1; }
      }
      sectors.set(sector, bucket);
    }
    const priceRow = bySym.get(sym);
    const price = closeCurrent(priceRow) ? priceOf(priceRow) : null;
    const eps = finite(fwd.eps);
    if (price > 0 && eps != null) {
      yieldWeight += member.weight;
      yieldSum += member.weight * eps / price;
      const trailing = finite(est.trailing?.eps);
      if (trailing != null) {
        growthWeight += member.weight;
        fwdSum += member.weight * eps / price;
        trailSum += member.weight * trailing / price;
      }
    }
  }
  if (!all.members && !yieldWeight) return { available: false, reason: '지수 구성 종목의 컨센서스가 없습니다.' };
  const coveragePct = totalWeight > 0 ? (all.weight / totalWeight) * 100 : null;
  const yieldCoveragePct = totalWeight > 0 ? (yieldWeight / totalWeight) * 100 : null;
  const breadth = coveragePct >= INDEX_EARNINGS_MIN_WEIGHT_PCT ? revisionOf(all) : null;
  // Weighted harmonic mean: the index's earnings yield is its members' earnings per dollar of price, weighted by index share.
  const earningsYield = yieldCoveragePct >= INDEX_EARNINGS_MIN_WEIGHT_PCT && yieldSum > 0 ? yieldSum / yieldWeight : null;
  const forwardPe = earningsYield > 0 ? 1 / earningsYield : null;
  // Earnings-weighted, so a near-zero trailing EPS cannot blow the average up.
  const growth = growthWeight / (totalWeight || 1) * 100 >= INDEX_EARNINGS_MIN_WEIGHT_PCT && trailSum > 0 ? fwdSum / trailSum - 1 : null;
  const real = finite(realYield10);
  const erp = earningsYield != null && real != null ? earningsYield * 100 - real : null;
  // up/down stay the summed revision counts (the opening's earnings line prints them as 건); the sector's direction is
  // `count.dir`, its members' own directions counted.
  const lean = ({ count }) => (count.up - count.down) / count.measured;
  const sectorRows = [...sectors.values()].filter((row) => (row.count.dir = groupDirOf(row.count, SECTOR_MIN_MEMBERS))).sort((a, b) => lean(b) - lean(a));
  return {
    available: true,
    asOf: latest ? String(latest).slice(0, 10) : null,
    oldestAsOf: oldest ? String(oldest).slice(0, 10) : null,
    weightsAsOf: weights?.asOf || null,
    members: all.members,
    memberTotal: members.length,
    coveragePct,
    up: all.up,
    down: all.down,
    // Members leaning each way on the stock page's own rule (memberRevision), the count the sector rows use.
    netUp: all.count.up,
    netDown: all.count.down,
    breadth,
    earningsYield,
    forwardPe,
    growth,
    realYield10: real,
    realYieldAsOf: realYieldAsOf || null,
    erp,
    sectors: sectorRows
  };
}

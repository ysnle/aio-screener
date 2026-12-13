// 브리핑's head sentence of the session's largest moves: the groups and assets the day ledger ranked (market-day.json
// group-move and price facts of the session, the rows 움직인 것 is made of) beside the index chips the page prints, by the
// size of the move. The head added nothing on 12/11 ("S&P 500 기준 소폭 상승") while semiconductors rose +4.2%, oil fell
// 6% and the crypto group 6.5%. The head says the moves in words (the rows and the chips right under it print the
// figures): who moved which way, and 크게 only where the ledger's own size rule calls the move large.
import { readNumber } from '../../shared/number.js';
import { withAndParticle, withSubjectParticle, withTopicParticle } from '../../content/korean-particle.js';
import { groupSubjectName } from '../../themes/group-name.js';
import { RULES } from '../../rules/thresholds.js';
import { shortDate } from '../../content/date-labels.js';
import { fitsHead, headLength } from '../../content/head-sentence.js';

// A head shorter than this is not read as a sentence (screen-structure.mjs headSentence).
const HEAD_MIN_CHARS = 15;

// Below this a day's largest move is an ordinary day's: the head keeps its state sentence then.
export const DAY_MOVES_MIN_PCT = 2;
const DAY_MOVES_MAX = 3;
const RANKED = new Set(['lead', 'major', 'minor']);
// Price facts that are a market of their own on this page (indexes the chips print are passed in by the caller; the
// percent change of a volatility index or a currency is not a move of the same kind).
const PRICE_KINDS = new Set(['commodity', 'crypto', 'index']);
// One family names one move: the energy theme, WTI and Brent are the oil day once; the semiconductor theme and the
// SOXX fund are the chip day once (the SOX chip, when passed, stands for it).
const GROUP_FAMILY = Object.freeze({ semiconductor: 'ai-semis', energy: 'energy', crypto: 'crypto' });
const familyOf = (fact) => fact.kind === 'group-move'
  ? GROUP_FAMILY[String(fact.group).split(':')[1]] || String(fact.group)
  : String(fact.topics?.[0] || fact.asset);

// The size rule of the day's head (day-narrative.js sizeVerb): a move is large when the ledger ranked it lead (sized
// against its own volatility) and it passed the large-move line of its kind — a group or an asset price
// RULES.largeMove.priorSession1dPct, an index dailyDiffIndexPct.
const LARGE_PCT = Object.freeze({ group: RULES.largeMove.priorSession1dPct, price: RULES.largeMove.priorSession1dPct, index: RULES.largeMove.dailyDiffIndexPct });
export const isLargeMove = (rank, change, kind) => rank === 'lead' && Number.isFinite(change) && Math.abs(change) >= (LARGE_PCT[kind] ?? LARGE_PCT.price);

// The reader's short name of a move, one mapping: a group is its subject name (group-name.js: "크립토 관련주", never the
// coin), an asset price its family's plain word where the family has several listings (WTI and Brent are 유가), else its
// label without the ticker in brackets ("반도체(SOX)" → "반도체").
const FAMILY_NOUN = Object.freeze({ energy: '유가' });
export const moveSubject = (row) => (row?.kind === 'group' ? groupSubjectName(row.label)
  : FAMILY_NOUN[row?.family] || String(row?.label || '').replace(/\s*\([^)]*\)\s*$/, '').trim());

/**
 * The session's largest moves as rows { label, change, family }, largest first, one per family, at most three, each at
 * least DAY_MOVES_MIN_PCT. `indexes`: the chips' own rows ({ label, change, family }) — they win their family, so the
 * sentence prints the chip's figure, not a fund's beside it. Korean-session prices (topic korea) are not this session's.
 */
export function dayLargestMoves(day, asOf, { indexes = [], exclude = [] } = {}) {
  if (!asOf || !Array.isArray(day?.facts)) return [];
  const skip = new Set(exclude);
  const rows = [];
  // The report the ledger itself linked to a family's move (a fact's `cause`, the largest linked move first). A chip
  // carries none of its own, so it takes its family's; a family with no linked report has no cause here.
  const causes = new Map();
  for (const index of indexes) {
    const change = readNumber(index?.change);
    if (index?.label && change != null) rows.push({ label: index.label, change, family: index.family || index.label, chip: true, kind: 'index', large: isLargeMove(index.rank, change, 'index') });
  }
  for (const fact of day.facts) {
    if (fact?.date !== asOf || !RANKED.has(fact.rank) || skip.has(fact.asset)) continue;
    const group = fact.kind === 'group-move' && String(fact.group || '').startsWith('theme:');
    const price = fact.kind === 'price' && fact.changeUnit === 'pct' && PRICE_KINDS.has(fact.assetKind) && !(fact.topics || []).includes('korea');
    const change = readNumber(fact.change);
    if (!(group || price) || !fact.label || change == null) continue;
    const kind = group ? 'group' : fact.assetKind === 'index' ? 'index' : 'price';
    rows.push({ label: fact.label, change, family: familyOf(fact), kind, large: isLargeMove(fact.rank, change, kind) });
    const word = String(fact.cause?.word || '').trim();
    const held = causes.get(familyOf(fact));
    if (word && (!held || Math.abs(change) > held.size)) causes.set(familyOf(fact), { word, size: Math.abs(change) });
  }
  const best = new Map();
  for (const row of rows) {
    const held = best.get(row.family);
    if (!held || (!held.chip && (row.chip || Math.abs(row.change) > Math.abs(held.change)))) best.set(row.family, row);
  }
  // Compared on the printed digit: a 1.96% move prints 2.0% and is said with the others.
  const printed = (row) => Number(Math.abs(row.change).toFixed(1));
  return [...best.values()].filter((row) => printed(row) >= DAY_MOVES_MIN_PCT)
    .sort((a, b) => printed(b) - printed(a)).slice(0, DAY_MOVES_MAX)
    .map(({ label, change, family, kind, large }) => ({ label, change, family, kind, large, cause: causes.get(family)?.word || null }));
}

const MOVES_WHY_MAX = 2;
const reportWord = (word) => (/보도$/.test(word) ? word : `${word} 보도`);

/**
 * The second head sentence answers the first: the linked report of each named move that has one, at most two clauses
 * ("크립토/블록체인 하락 뒤에는 금리 인상 우려 보도가 있었습니다."); '' when none of the named moves has one. A cause
 * of a subject the first sentence did not name is never said here (12/11 followed the moves with a Meta report).
 */
export function dayMovesWhy(rows) {
  const parts = (Array.isArray(rows) ? rows : []).filter((row) => row?.cause && Number(row.change.toFixed(1)) !== 0)
    .slice(0, MOVES_WHY_MAX)
    .map((row) => `${row.label} ${row.change > 0 ? '상승' : '하락'} 뒤에는 ${reportWord(row.cause)}`);
  return parts.length ? `${withSubjectParticle(parts.join(', '))} 있었습니다.` : '';
}

const VERBS = Object.freeze({ down: { stem: '내리', past: '내렸' }, up: { stem: '오르', past: '올랐' } });
// "A", "A와 B", "A, B와 C".
const joinAnd = (names) => (names.length < 2 ? names[0] || '' : `${names.slice(0, -2).map((name) => `${name}, `).join('')}${withAndParticle(names.at(-2))} ${names.at(-1)}`);

/**
 * The sentence, no figure: the named moves grouped by direction, the largest move's side first; within a side the large
 * moves (isLargeMove) say 크게 and come first ("크립토 관련주가 크게 내리고 유가도 내렸으며, 반도체는 올랐습니다.").
 * `asOf`: the session; the chip row right under the head dates the day, so the date opens the sentence only when it is
 * otherwise too short to stand as a head ("12/11 반도체가 올랐습니다."). '' without a row.
 */
export function dayMovesSaid(rows, asOf = null) {
  const list = (Array.isArray(rows) ? rows : []).filter((row) => Number.isFinite(row?.change) && Number(row.change.toFixed(1)) !== 0);
  if (!list.length) return '';
  const sides = [...new Set(list.map((row) => (row.change < 0 ? 'down' : 'up')))];
  const parts = [];
  sides.forEach((side, sideIndex) => {
    const own = list.filter((row) => (row.change < 0 ? 'down' : 'up') === side);
    const runs = [own.filter((row) => row.large), own.filter((row) => !row.large)].filter((run) => run.length);
    runs.forEach((run, runIndex) => {
      const names = joinAnd(run.map(moveSubject));
      // The opening subject takes 이/가, the other side 은/는 (the contrast), a second run of one side 도.
      const subject = runIndex > 0 ? `${names}도` : sideIndex > 0 ? withTopicParticle(names) : withSubjectParticle(names);
      parts.push({ side, text: `${subject} ${run[0].large ? '크게 ' : ''}` });
    });
  });
  const said = parts.map((part, i) => {
    const verb = VERBS[part.side];
    if (i === parts.length - 1) return `${part.text}${verb.past}습니다.`;
    // A run followed by a run of its own side joins with 고; the side's last run before the other side with 며 (past)
    // after a run of its own side, else 고.
    if (parts[i + 1].side === part.side) return `${part.text}${verb.stem}고 `;
    return i > 0 && parts[i - 1].side === part.side ? `${part.text}${verb.past}으며, ` : `${part.text}${verb.stem}고 `;
  }).join('');
  return asOf && headLength(said) < HEAD_MIN_CHARS ? `${shortDate(asOf)} ${said}` : said;
}

/**
 * The rows the head can name in one sentence of HEAD_MAX_CHARS (head-sentence.js): the smallest moves leave first, so a day
 * of three long theme names says the two largest. The why (dayMovesWhy) is built on the same rows.
 */
export function headMoveRows(rows, asOf = null) {
  const list = Array.isArray(rows) ? [...rows] : [];
  while (list.length > 1 && !fitsHead(dayMovesSaid(list, asOf))) list.pop();
  return list;
}

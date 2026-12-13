// How the latest US regular session ran inside the day, read from the 5-minute bars 오늘's 지수 하루 흐름 draws
// (home-index-strip.js sessionModel: SPY, QQQ, SOXX, IWM): the open against the previous close (the gap), where the low
// and the high came (Korean time), and where the close sits in the day's range, each judged on RULES.sessionPath's lines
// into one fixed shape word and one close word. The bars are fetched by the page (no producer artifact holds them), so
// this read exists only where the page fetched them; it is never guessed from daily closes. Loaded with the strip.
import { RULES } from '../../rules/thresholds.js';
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { pctChange } from '../../shared/number.js';

const R = RULES.sessionPath;

/** The fixed vocabulary: one shape word (or none) and one close word (or none) per session. */
export const SESSION_PATH_WORDS = Object.freeze({
  shape: Object.freeze({
    narrow: '범위 좁음',
    'gap-down-recovered': '갭 하락 뒤 회복',
    'gap-up-faded': '갭 상승 뒤 밀림',
    'early-high-faded': '장 초반 고점 뒤 밀림',
    'early-low-recovered': '장 초반 저점 뒤 회복'
  }),
  close: Object.freeze({ 'near-high': '장중 고점 부근 마감', 'near-low': '장중 저점 부근 마감' })
});

let nyDay = null, kstClock = null;
const isoNy = (seconds) => (nyDay ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })).format(new Date(seconds * 1000));
const kstTime = (seconds) => (kstClock ||= new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).format(new Date(seconds * 1000));

/**
 * One session's path from its bars ({ t, o, h, l, c } in seconds, the session's own bars only), the previous close and
 * the close (the session's last regular price). null without bars, a previous close or a range.
 */
export function sessionPathOf({ bars = [], previousClose = null, close = null } = {}) {
  const rows = (Array.isArray(bars) ? bars : []).filter((bar) => [bar?.t, bar?.o, bar?.h, bar?.l, bar?.c].every(Number.isFinite));
  if (!rows.length || !(previousClose > 0)) return null;
  const last = Number.isFinite(close) ? close : rows.at(-1).c;
  let hi = rows[0], lo = rows[0];
  for (const bar of rows) { if (bar.h > hi.h) hi = bar; if (bar.l < lo.l) lo = bar; }
  const high = Math.max(hi.h, last), low = Math.min(lo.l, last);
  if (!(high > low)) return null;
  const open = rows[0].o;
  const gapPct = pctChange(open, previousClose) ?? 0; // exact at the gap line
  const rangePct = (high - low) / previousClose * 100;
  const position = (last - low) / (high - low);
  const early = (bar) => bar.t - rows[0].t < R.earlyMinutes * 60;
  let shape = null;
  if (rangePct < R.narrowPct) shape = 'narrow';
  else if (gapPct <= -R.gapPct && last > open && position >= R.turnShare) shape = 'gap-down-recovered';
  else if (gapPct >= R.gapPct && last < open && position <= 1 - R.turnShare) shape = 'gap-up-faded';
  else if (early(hi) && position <= 1 - R.turnShare) shape = 'early-high-faded';
  else if (early(lo) && position >= R.turnShare) shape = 'early-low-recovered';
  const closeWord = shape === 'narrow' ? null : position >= R.edgeShare ? 'near-high' : position <= 1 - R.edgeShare ? 'near-low' : null;
  return { asOf: isoNy(rows[0].t), previousClose, gapPct, rangePct, position, open, high, low, close: last, highAt: hi.t, lowAt: lo.t, shape, closeWord,
    end: rows.at(-1).t };
}

const wordsOf = (path) => [SESSION_PATH_WORDS.shape[path.shape], SESSION_PATH_WORDS.close[path.closeWord]].filter(Boolean).join(', ');

/**
 * The face line from the strip's models (sessionModel, one per INDEX_STRIP spec, all of one closed session): the lead
 * card (나스닥 100, else the first read) in full, the others by their words. null while the session is open or unread.
 * @returns {{asOf: string, label: string, said: object, paths: object[]}|null}
 */
export function sessionPathReadOf(models = [], specs = []) {
  const paths = specs.map((spec, i) => {
    const model = models[i];
    if (!model || model.open) return null;
    const path = sessionPathOf({ bars: model.bars, previousClose: model.previousClose, close: model.last });
    return path ? { ...path, sym: spec.sym, label: spec.label } : null;
  }).filter(Boolean);
  const lead = paths.find((path) => path.sym === 'QQQ') || paths[0];
  if (!lead || !paths.every((path) => path.asOf === lead.asOf)) return null;
  const subject = `etf:${lead.sym}`;
  const gap = claim({ subject, measure: 'sessionGap', asOf: lead.asOf, figures: [{ value: lead.gapPct, unit: 'pct', digits: 1, basis: 'sessionGap', label: `${lead.sym} 시가` }] });
  const place = claim({ subject, measure: 'sessionRangePosition', asOf: lead.asOf, figures: [{ value: lead.position * 100, unit: 'share', digits: 0, basis: 'sessionRangePosition', label: `${lead.sym} 종가 위치` }] });
  const off = (measure, value, label) => claim({ subject, measure, asOf: lead.asOf, figures: [{ value: (value / lead.previousClose - 1) * 100, unit: 'pct', digits: 1, basis: measure, label: `${lead.sym} ${label}` }] });
  const words = wordsOf(lead);
  const head = say(`{d} {lab}({sym})${words ? ` ${words}` : ''}: 전일 종가 대비 시가 {gap}, 저점 {low}({lowAt}), 고점 {high}({highAt}, 한국 시각), 종가는 하루 범위의 {place} 위치.`,
    { d: shortDate(lead.asOf), lab: lead.label, sym: lead.sym, gap, low: off('sessionLow', lead.low, '저점'), high: off('sessionHigh', lead.high, '고점'),
      lowAt: kstTime(lead.lowAt), highAt: kstTime(lead.highAt), place });
  const others = paths.filter((path) => path !== lead);
  const same = others.filter((path) => wordsOf(path) === words && words);
  const apart = others.filter((path) => !same.includes(path));
  const named = (list) => list.map((path) => `${path.label}(${path.sym})`).join('·');
  const rest = sayJoin([
    same.length ? say('{n} 같은 흐름', { n: named(same) }) : NOTHING,
    ...apart.map((path) => say('{n} {w}', { n: named([path]), w: wordsOf(path) || '뚜렷한 모양 없음' }))
  ], ', ');
  return { asOf: lead.asOf, label: '장중 흐름', said: sayJoin([head, rest.text ? say('{r}.', { r: rest }) : NOTHING], ' '), paths,
    // The lead card's words alone, no figures: the clause 오늘's headline closes with.
    words: words ? say('장중에는 {lab}({sym}) {w}.', { lab: lead.label, sym: lead.sym, w: words }) : NOTHING };
}

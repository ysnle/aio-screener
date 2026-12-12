// The trade journal. The reader records each buy and sell with the reason it was made; this
// module turns that record into realised results (FIFO lots per symbol and currency), the reader's own statistics, and
// factual mirrors against the rules the reader declared. It never tells the reader what to buy or sell (AGENTS: no
// personal trade instructions) — every line is a measurement of the reader's own record or a gap against the reader's
// own rule, with the sample size beside it.
import { readNumber as finite, mean, median } from '../shared/number.js';
import { isIsoDay } from '../shared/session-date.js';

export const TRADE_JOURNAL_VERSION = 1;
export const TRADE_REASONS = Object.freeze({
  trend: '추세 추종', breakout: '돌파', pullback: '눌림 매수', value: '가치·저평가', earnings: '실적·이벤트',
  theme: '테마·뉴스', rebalance: '비중 조절', stop: '손절', target: '목표가 도달', other: '기타'
});
export const TRADE_MOODS = Object.freeze({ plan: '계획대로', fomo: '놓칠까 봐', fear: '불안·공포', revenge: '만회하려고', bored: '습관·지루함' });
// Fewer closed trades than this and a rate is shown as a count, not as a tendency. A closed trade is one sell decision:
// a sale that closes ten buy lots is one sample, so splitting a buy cannot raise the count.
export const MIN_SAMPLE = 10;
// A buy's note is the holding's record of why it was bought and what would break it; the 종목 thesis template fits in it.
export const TRADE_NOTE_MAX = 1000;
// The smallest quantity the entry form accepts. Stored records below it are kept and matched, never dropped.
export const QTY_MIN = 1e-8;
const DAY_MS = 86400000;
// A remainder below this share of the trade's own quantity is float residue, not an open or unmatched quantity.
const RESIDUE = 1e-9;
const residue = (qty) => qty * RESIDUE;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const CLOCK_AFTER_DAY = /^T(\d{2}:\d{2}(?::\d{2})?)/;

// v59.45 (PASS27 P27-IMPORT-01 class): Date.parse rolls 2026-02-30 over to 3/2, so the shape check alone kept a day that
// does not exist. A calendar date is a YYYY-MM-DD string that survives the round trip; the ledger and the account
// performance check use the same helper.
export function calendarDate(value) {
  const text = String(value == null ? '' : value).trim();
  if (!isIsoDay(text)) return null;
  const ms = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === text ? text : null;
}
const isoDate = calendarDate;
const symbolOf = (value) => String(value || '').trim().toUpperCase().replace(/\s+/g, '');
const SUPPORTED_CURRENCY = /^(USD|KRW|JPY|EUR|GBP|HKD|TWD|CNY)$/;
const currencyOf = (symbol, value) => (SUPPORTED_CURRENCY.test(String(value || '').trim().toUpperCase()) ? String(value).trim().toUpperCase() : /\.(KS|KQ)$/.test(symbol) || /^\d{6}$/.test(symbol) ? 'KRW' : 'USD');

// The execution clock as written ('HH:MM' or 'HH:MM:SS'): the `time` field, or the clock part of an imported
// `executedAt` on the same day. Only an order within one day reads it, so no time zone is applied.
function timeOf(input, date) {
  const given = input.time != null && String(input.time).trim() !== '';
  if (given) { const text = String(input.time).trim(); return TIME.test(text) ? text : { error: 'time' }; }
  const at = String(input.executedAt || '').trim();
  const clock = CLOCK_AFTER_DAY.exec(at.slice(10))?.[1];
  return at.slice(0, 10) === date && clock && TIME.test(clock) ? clock : null;
}

/** One trade as entered → a stored trade, or { error } naming the first invalid field. `entry` applies the form's
 * own limits (a quantity below QTY_MIN); a stored record keeps any positive quantity. */
export function normalizeTrade(input = {}, { idOf = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, entry = false } = {}) {
  const symbol = symbolOf(input.symbol);
  const date = isoDate(input.date);
  const side = input.side === 'sell' ? 'sell' : input.side === 'buy' ? 'buy' : null;
  const qty = finite(input.qty);
  const price = finite(input.price);
  // v59.45 (PASS22): an empty fee is 0, but a fee that was written and cannot be read is an error, not a free trade; a
  // written currency outside the supported codes is an error, not USD.
  const feeGiven = input.fee != null && String(input.fee).trim() !== '';
  const fee = feeGiven ? finite(input.fee) : 0;
  const currencyGiven = input.currency != null && String(input.currency).trim() !== '';
  if (!/^[A-Z0-9.\-^=]{1,15}$/.test(symbol)) return { error: 'symbol' };
  if (!date) return { error: 'date' };
  if (!side) return { error: 'side' };
  if (!(qty > 0)) return { error: 'qty' };
  if (entry && qty < QTY_MIN) return { error: 'qty-small' };
  if (!(price > 0)) return { error: 'price' };
  if (fee == null || fee < 0) return { error: 'fee' };
  if (currencyGiven && !SUPPORTED_CURRENCY.test(String(input.currency).trim().toUpperCase())) return { error: 'currency' };
  const time = timeOf(input, date);
  if (time?.error) return time;
  const seq = finite(input.seq);
  const stop = finite(input.stop);
  const target = finite(input.target);
  return {
    id: String(input.id || idOf()), date, time, seq: Number.isInteger(seq) && seq > 0 ? seq : null, symbol, side, qty, price, fee, currency: currencyOf(symbol, input.currency),
    reason: Object.hasOwn(TRADE_REASONS, input.reason) ? input.reason : 'other',
    mood: Object.hasOwn(TRADE_MOODS, input.mood) ? input.mood : null,
    stop: stop > 0 ? stop : null, target: target > 0 ? target : null,
    note: String(input.note || '').slice(0, TRADE_NOTE_MAX)
  };
}

/** Display and storage order: date, execution time, entry sequence, then buys before sells (the old records' order). */
export function tradeOrder(a, b) {
  return a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')) || (a.seq || 0) - (b.seq || 0) || (a.side === b.side ? 0 : a.side === 'buy' ? -1 : 1);
}

/** The next entry sequence for a new record. */
export function nextTradeSeq(trades = []) {
  return trades.reduce((max, trade) => Math.max(max, Number.isInteger(trade?.seq) ? trade.seq : 0), 0) + 1;
}

/** Stored value (any shape) → { journal, dropped, duplicateIds }. Invalid trades are dropped, never repaired, and
 * counted; a repeated id is renamed with a -2, -3 suffix so one delete removes one record. A missing id is derived from
 * the record's position, so it is the same on every read. */
export function journalIntake(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const trades = [];
  let dropped = 0;
  let duplicateIds = 0;
  (Array.isArray(value.trades) ? value.trades : []).forEach((item, index) => {
    const trade = normalizeTrade(item, { idOf: () => `t${index + 1}-${String(item?.date || '').replace(/[^0-9]/g, '')}` });
    if (trade.error) { dropped += 1; return; }
    if (seen.has(trade.id)) {
      duplicateIds += 1;
      let k = 2;
      while (seen.has(`${trade.id}-${k}`)) k += 1;
      trade.id = `${trade.id}-${k}`;
    }
    seen.add(trade.id);
    trades.push(trade);
  });
  return { journal: { version: TRADE_JOURNAL_VERSION, trades: trades.sort(tradeOrder), rules: normalizeRules(value.rules) }, dropped, duplicateIds };
}

/** Stored value (any shape) → { version, trades, rules }. */
export function normalizeJournal(raw) {
  return journalIntake(raw).journal;
}

/** The reader's own rules. Each is optional; an empty rule checks nothing. */
export function normalizeRules(raw = {}) {
  const value = raw && typeof raw === 'object' ? raw : {};
  const pct = (field, max) => { const n = finite(value[field]); return n != null && n > 0 && n <= max ? n : null; };
  const count = finite(value.maxPositions);
  return { maxPositionPct: pct('maxPositionPct', 100), minCashPct: pct('minCashPct', 100), stopLossPct: pct('stopLossPct', 90), maxPositions: count != null && count >= 1 && count <= 200 ? Math.round(count) : null };
}

// Two records of one day: is the buy known to come before the sell? A clock on both decides when it differs; otherwise
// the entry sequence on both, where a buy entered before the sell is the reader's own order. Anything else is unknown.
const sameDayBefore = (buy, sell) => (buy.time && sell.time && buy.time !== sell.time ? buy.time < sell.time : buy.seq != null && sell.seq != null ? buy.seq < sell.seq : false);
const sameDayAfter = (buy, sell) => !!(buy.time && sell.time && buy.time > sell.time);
const withinDay = (a, b) => String(a.trade.time || '').localeCompare(String(b.trade.time || '')) || (a.trade.seq || 0) - (b.trade.seq || 0) || a.index - b.index;

/** FIFO matching per symbol and currency → closed lots, what is still open, and one coverage row per sell:
 *   full    — every share matched a buy;
 *   partial — matchedQty matched, the rest did not;
 *   none    — no share matched.
 * An unmatched share is either `noBuyQty` (more sold than recorded: a buy before the journal started) or `ambiguousQty`
 * (순서 불명: only a same-day buy whose order against the sell is not known could cover it, so it is not closed and
 * that buy stays open). `unmatched` and `ambiguous` list the sells with those quantities. */
export function realizeTrades(trades = []) {
  const books = new Map();
  trades.forEach((trade, index) => {
    const key = `${trade.symbol}|${trade.currency}`;
    if (!books.has(key)) books.set(key, new Map());
    const days = books.get(key);
    if (!days.has(trade.date)) days.set(trade.date, []);
    days.get(trade.date).push({ trade, index });
  });
  const closed = [];
  const unmatched = [];
  const ambiguous = [];
  const sells = [];
  const open = [];
  const lotOf = (trade) => ({ ...trade, left: trade.qty });
  for (const days of books.values()) {
    const queue = [];
    for (const date of [...days.keys()].sort()) {
      const rows = days.get(date).sort(withinDay);
      const pending = rows.filter((row) => row.trade.side === 'buy');
      for (const { trade } of rows.filter((row) => row.trade.side === 'sell')) {
        for (let i = 0; i < pending.length;) {
          if (sameDayBefore(pending[i].trade, trade)) queue.push(lotOf(pending.splice(i, 1)[0].trade));
          else i += 1;
        }
        let left = trade.qty;
        let matchedQty = 0;
        while (left > residue(trade.qty) && queue.length) {
          const lot = queue[0];
          const qty = Math.min(left, lot.left);
          const buyFee = lot.fee * (qty / lot.qty);
          const sellFee = trade.fee * (qty / trade.qty);
          const cost = lot.price * qty + buyFee;
          const proceeds = trade.price * qty - sellFee;
          const holdDays = Math.max(0, Math.round((Date.parse(`${trade.date}T00:00:00Z`) - Date.parse(`${lot.date}T00:00:00Z`)) / DAY_MS));
          closed.push({ symbol: trade.symbol, currency: trade.currency, qty, openDate: lot.date, closeDate: trade.date, buyPrice: lot.price, sellPrice: trade.price,
            cost, pnl: proceeds - cost, pnlPct: (proceeds / cost - 1) * 100, holdDays, entryReason: lot.reason, exitReason: trade.reason, entryMood: lot.mood, stop: lot.stop, target: lot.target, buyId: lot.id, sellId: trade.id });
          lot.left -= qty;
          left -= qty;
          matchedQty += qty;
          if (lot.left <= residue(lot.qty)) queue.shift();
        }
        if (left <= residue(trade.qty)) { matchedQty = trade.qty; left = 0; }
        const unknownQty = pending.filter((row) => !sameDayAfter(row.trade, trade)).reduce((sum, row) => sum + row.trade.qty, 0);
        const ambiguousQty = Math.min(left, unknownQty);
        const noBuyQty = left - ambiguousQty;
        sells.push({ id: trade.id, symbol: trade.symbol, currency: trade.currency, date: trade.date, qty: trade.qty, matchedQty, ambiguousQty, noBuyQty,
          status: left === 0 ? 'full' : matchedQty > residue(trade.qty) ? 'partial' : 'none' });
        if (noBuyQty > residue(trade.qty)) unmatched.push({ ...trade, qty: noBuyQty });
        if (ambiguousQty > residue(trade.qty)) ambiguous.push({ ...trade, qty: ambiguousQty });
      }
      for (const row of pending) queue.push(lotOf(row.trade));
    }
    for (const lot of queue) if (lot.left > residue(lot.qty)) open.push({ ...lot, qty: lot.left });
  }
  return { closed, open, unmatched, ambiguous, sells };
}

const qtyFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 });
/** A quantity as text that never prints a positive quantity as 0. */
export function qtyText(qty) {
  const value = Number(qty);
  return Number.isFinite(value) && value > 0 && value < 1e-8 ? String(value) : qtyFormat.format(value);
}

/** Sells not fully in the realised result → one line each, worded from their own quantities. */
export function sellCoverageLines(sells = []) {
  return sells.filter((sell) => sell.status !== 'full').map((sell) => {
    const rest = sell.qty - sell.matchedQty;
    const causes = [
      sell.noBuyQty > residue(sell.qty) ? { qty: sell.noBuyQty, text: '매수 기록 없음' } : null,
      sell.ambiguousQty > residue(sell.qty) ? { qty: sell.ambiguousQty, text: '같은 날 매수와 순서 불명' } : null
    ].filter(Boolean);
    const why = causes.length > 1 ? causes.map((cause) => `${qtyText(cause.qty)}주 ${cause.text}`).join(', ') : causes[0]?.text || '';
    const head = `${sell.date} ${sell.symbol} 매도 ${qtyText(sell.qty)}주`;
    return sell.status === 'partial'
      ? `${head}: ${qtyText(sell.matchedQty)}주 손익 반영, ${qtyText(rest)}주 제외(${why})`
      : `${head}: 손익 제외(${why})`;
  });
}


// Sums of split lots differ from the unsplit sum in the last bits; a sentence must not flip on that residue.
const tidy = (value) => (Number.isFinite(value) ? Math.round(value * 1e9) / 1e9 : value);
const hasStop = (row) => Number.isFinite(row.stop) && row.stop > 0;

// Closed lot rows of one decision → one sample. The return is P&L over the matched cost, so a lot's weight is its
// matched quantity at its own cost and the sign always agrees with the money P&L; without a cost (a lot row written by
// hand) the matched quantity weights each lot's return.
function decisionOf(rows) {
  const weight = (row) => (Number(row.qty) > 0 ? Number(row.qty) : 1);
  const qty = rows.reduce((sum, row) => sum + weight(row), 0);
  const pnl = rows.reduce((sum, row) => sum + row.pnl, 0);
  const cost = rows.every((row) => Number(row.cost) > 0) ? rows.reduce((sum, row) => sum + row.cost, 0) : null;
  const pnlPct = cost != null ? pnl / cost * 100 : rows.reduce((sum, row) => sum + weight(row) * row.pnlPct, 0) / qty;
  const held = rows.filter((row) => Number.isFinite(row.holdDays));
  const heldQty = held.reduce((sum, row) => sum + weight(row), 0);
  const stops = rows.filter(hasStop);
  const first = rows[0];
  return {
    symbol: first.symbol, currency: first.currency, sellId: first.sellId ?? null, closeDate: first.closeDate ?? null, sellPrice: first.sellPrice,
    entryReason: first.entryReason, entryMood: first.entryMood ?? null, qty: tidy(qty), pnl: tidy(pnl), pnlPct: tidy(pnlPct),
    holdDays: heldQty ? Math.round(tidy(held.reduce((sum, row) => sum + weight(row) * row.holdDays, 0) / heldQty)) : null,
    stopped: stops.length > 0, stopKept: stops.length > 0 && stops.every((row) => row.sellPrice >= row.stop), lots: rows.length
  };
}

/** Closed lot rows → one decision per closing sell (rows without a sellId are each their own decision). `by` splits a
 * sell further by a lot field (entry reason, mood) so a group never borrows another group's lots. */
export function closedDecisions(closed = [], by = null) {
  const groups = new Map();
  closed.forEach((row, index) => {
    const key = `${row.sellId != null ? `s:${row.sellId}` : `r:${index}`}|${by ? row[by] ?? '' : ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return [...groups.values()].map(decisionOf);
}

/** Statistics of closed trades. The sample is one closing sell (a decision), never a matched lot. Win rate is over the
 * decisions that gained or lost (flats excluded) — the same denominator the break-even rate uses. Money per currency,
 * never summed across currencies. */
export function journalStats(closed = []) {
  const decisions = closedDecisions(closed);
  const wins = decisions.filter((row) => row.pnl > 0);
  // A flat decision is neither: counting it as a loss pulled the average loss toward 0% and blanked the payoff ratio.
  const losses = decisions.filter((row) => row.pnl < 0);
  const flats = decisions.length - wins.length - losses.length;
  const decided = wins.length + losses.length;
  const avgWin = mean(wins.map((row) => row.pnlPct));
  const avgLoss = mean(losses.map((row) => row.pnlPct));
  const pnlByCurrency = {};
  for (const row of decisions) pnlByCurrency[row.currency] = tidy((pnlByCurrency[row.currency] || 0) + row.pnl);
  const groupOf = (field, labels, key) => Object.entries(closedDecisions(closed.filter((row) => row[field]), field).reduce((map, row) => { (map[row[field]] ||= []).push(row); return map; }, {}))
    .map(([value, rows]) => ({ [key]: value, label: labels[value] || value, n: rows.length, wins: rows.filter((row) => row.pnl > 0).length, avgPct: tidy(mean(rows.map((row) => row.pnlPct))) }));
  const byReason = groupOf('entryReason', TRADE_REASONS, 'reason').sort((a, b) => b.n - a.n);
  const byMood = groupOf('entryMood', TRADE_MOODS, 'mood');
  // Stop adherence on the reader's own record: of the decisions that closed a lot bought with a stop price, how many sold
  // at or above every such stop (a sale below it went past the plan; a gap or slippage also counts as below).
  const withStop = decisions.filter((row) => row.stopped);
  const stopKept = { n: withStop.length, kept: withStop.filter((row) => row.stopKept).length };
  const payoff = avgWin != null && avgLoss != null && avgLoss < 0 ? avgWin / Math.abs(avgLoss) : null;
  return {
    stopKept, decisions,
    n: decisions.length, lots: closed.length, wins: wins.length, losses: losses.length, flats, decided,
    winRate: decided ? wins.length / decided * 100 : null,
    breakEvenRate: payoff != null ? 100 / (1 + payoff) : null,
    avgWinPct: tidy(avgWin), avgLossPct: tidy(avgLoss), payoff: tidy(payoff),
    expectancyPct: tidy(mean(decisions.map((row) => row.pnlPct))),
    holdWinDays: median(wins.map((row) => row.holdDays).filter(Number.isFinite)), holdLossDays: median(losses.map((row) => row.holdDays).filter(Number.isFinite)),
    worst: decisions.reduce((low, row) => (!low || row.pnlPct < low.pnlPct ? row : low), null),
    best: decisions.reduce((high, row) => (!high || row.pnlPct > high.pnlPct ? row : high), null),
    pnlByCurrency, byReason, byMood
  };
}

/** Observations about the reader's own record. Each names its evidence; below MIN_SAMPLE it says the sample is small. */
export function journalReview(closed = [], rules = {}) {
  const stats = journalStats(closed);
  const decisions = stats.decisions;
  const notes = [];
  const small = stats.n < MIN_SAMPLE;
  const r = normalizeRules(rules);
  const fmt = (value, digits = 1) => (value == null ? '—' : value.toFixed(digits));
  if (!stats.n) return { stats, notes, small: true };
  if (stats.holdWinDays != null && stats.holdLossDays != null && stats.holdLossDays >= Math.max(5, stats.holdWinDays * 1.5)) {
    // A ratio needs a denominator: a 0-day median winner is said as the day count alone.
    const versus = stats.holdWinDays > 0 ? `이익 거래(${stats.holdWinDays}일)의 ${fmt(stats.holdLossDays / stats.holdWinDays)}배` : '이익 거래는 0일(당일 매도)';
    notes.push({ id: 'hold-losers', tone: 'burden', text: `손실 거래의 보유 기간 중앙값 ${stats.holdLossDays}일, ${versus} — 이익은 빨리 확정하고 손실은 오래 들고 간 기록입니다.` });
  }
  if (stats.payoff != null) {
    const below = stats.winRate != null && stats.winRate < stats.breakEvenRate;
    const basis = stats.flats ? `보합 ${stats.flats}건 제외 ${stats.decided}건 기준` : `${stats.decided}건 기준`;
    notes.push({ id: 'payoff', tone: below ? 'burden' : 'neutral', text: `평균 이익 ${fmt(stats.avgWinPct)}%, 평균 손실 ${fmt(stats.avgLossPct)}%, 손익비 ${fmt(stats.payoff, 2)}. 승률 ${fmt(stats.winRate, 0)}%, 본전 승률 ${fmt(stats.breakEvenRate, 0)}%(${basis}).` });
  }
  if (r.stopLossPct != null) {
    const beyond = decisions.filter((row) => row.pnlPct <= -r.stopLossPct * 1.2);
    if (beyond.length) notes.push({ id: 'stop-breach', tone: 'burden', text: `내 손절 원칙(-${fmt(r.stopLossPct, 0)}%)보다 20% 이상 깊게 끝난 거래가 ${beyond.length}건입니다(가장 깊은 ${beyond.reduce((a, b) => (a.pnlPct < b.pnlPct ? a : b)).symbol} ${fmt(Math.min(...beyond.map((row) => row.pnlPct)))}%).` });
  }
  const withoutStop = decisions.filter((row) => !row.stopped).length;
  if (withoutStop / stats.n >= 0.5) notes.push({ id: 'no-plan', tone: 'neutral', text: `끝난 거래 ${stats.n}건 중 ${withoutStop}건은 매수할 때 손절 가격을 적지 않았습니다 — 들어갈 때 나올 가격을 함께 적으면 나중에 계획과 실제를 비교할 수 있습니다.` });
  const fomo = stats.byMood.find((row) => row.mood === 'fomo' || row.mood === 'revenge');
  const planned = stats.byMood.find((row) => row.mood === 'plan');
  if (fomo && planned && fomo.n >= 3 && planned.n >= 3 && fomo.avgPct < planned.avgPct) {
    notes.push({ id: 'mood', tone: 'burden', text: `'${fomo.label}' 매수 ${fomo.n}건의 평균 결과 ${fmt(fomo.avgPct)}%, '계획대로' ${planned.n}건은 ${fmt(planned.avgPct)}%입니다.` });
  }
  const strong = stats.byReason.filter((row) => row.n >= 3);
  if (strong.length >= 2) {
    const best = strong.reduce((a, b) => (a.avgPct > b.avgPct ? a : b));
    const worst = strong.reduce((a, b) => (a.avgPct < b.avgPct ? a : b));
    if (best.reason !== worst.reason) notes.push({ id: 'reason', tone: 'neutral', text: `매수 이유별로는 '${best.label}'(${best.n}건, 평균 ${fmt(best.avgPct)}%)가 가장 좋았고 '${worst.label}'(${worst.n}건, 평균 ${fmt(worst.avgPct)}%)가 가장 나빴습니다.` });
  }
  if (small) notes.push({ id: 'sample', tone: 'neutral', text: `끝난 거래가 매도 ${stats.n}건이라 위 비율은 경향이 아니라 지금까지의 기록입니다(${MIN_SAMPLE}건 이상부터 경향으로 읽습니다).` });
  return { stats, notes, small };
}

/** The reader's rules against the current book (weights in % of total assets incl. cash). Factual gaps only. */
export function rulesMirror(rules = {}, { weights = [], cashPct = null, losses = [], holdingCount = null } = {}) {
  const r = normalizeRules(rules);
  const rows = [];
  if (r.maxPositionPct != null) {
    const over = weights.filter((row) => row.pct > r.maxPositionPct);
    rows.push({ id: 'max-position', label: `한 종목 최대 ${r.maxPositionPct}%`, ok: weights.length ? over.length === 0 : null,
      text: !weights.length ? '평가액이 있는 보유 종목이 없습니다' : over.length ? `넘은 종목 ${over.map((row) => `${row.symbol} ${row.pct.toFixed(1)}%`).join(', ')}` : `가장 큰 종목 ${weights.reduce((a, b) => (a.pct > b.pct ? a : b)).symbol} ${Math.max(...weights.map((row) => row.pct)).toFixed(1)}%` });
  }
  if (r.minCashPct != null) rows.push({ id: 'min-cash', label: `현금 최소 ${r.minCashPct}%`, ok: cashPct == null ? null : cashPct >= r.minCashPct, text: cashPct == null ? '현금이 입력되지 않았습니다' : `지금 현금 ${cashPct.toFixed(1)}%` });
  if (r.maxPositions != null) { const count = holdingCount ?? weights.length; rows.push({ id: 'max-positions', label: `보유 종목 최대 ${r.maxPositions}개`, ok: count <= r.maxPositions, text: `지금 ${count}개` }); }
  if (r.stopLossPct != null) {
    const deep = losses.filter((row) => row.pnlPct <= -r.stopLossPct);
    rows.push({ id: 'stop-loss', label: `내 손절 비율 -${r.stopLossPct}%`, ok: losses.length ? deep.length === 0 : null,
      text: !losses.length ? '평가 손익이 있는 보유 종목이 없습니다' : deep.length ? `원칙보다 깊은 평가 손실 ${deep.map((row) => `${row.symbol} ${row.pnlPct.toFixed(1)}%`).join(', ')}` : '원칙보다 깊은 평가 손실 없음' });
  }
  return rows;
}

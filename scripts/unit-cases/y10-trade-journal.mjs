// Trade-journal semantics: what one sell, one day, one currency and one sample mean. Synthetic trades only.
// The trade-journal audit's counter-examples, an independent FIFO reference over 90 quantity/fee combinations, a split-invariance
// property (one economic trade split 1..10 ways reads the same), currency separation and a zero-denominator sweep.
// The panel is mounted on the fake DOM for the form fields, the coverage notice, paging and delete-by-position.
import { createFakeDocument } from '../lib/fake-dom.mjs';

const DAY = (offset) => new Date(Date.UTC(2026, 0, 2 + offset)).toISOString().slice(0, 10);

// Deterministic PRNG (mulberry32) so a failing case names a reproducible seed.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 trade-journal section ${id} threw: ${error.message}`); } };
  const J = await load('src/domain/portfolio/trade-journal.js');
  const { normalizeTrade, normalizeJournal, realizeTrades, journalStats, journalReview } = J;
  const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
  const trade = (id, date, side, qty, price, rest = {}) => ({ id, date, side, qty, price, symbol: 'AAPL', currency: 'USD', ...rest });
  const read = (raw, rules) => { const journal = normalizeJournal({ trades: raw, rules }); const realized = realizeTrades(journal.trades); return { journal, realized, review: journalReview(realized.closed, journal.rules) }; };

  // 1. A sell only partly matched is stated with its matched and unmatched quantities, not as an excluded sell.
  await section('1', async () => {
    const partial = [trade('b1', '2026-11-18', 'buy', 10, 100, { fee: 4, stop: 90 }), trade('b2', '2026-11-19', 'buy', 5, 120, { fee: 2 }),
      trade('s1', '2026-11-20', 'sell', 12, 130, { fee: 6 }), trade('s2', '2026-11-25', 'sell', 5, 90, { fee: 5 }), trade('s3', '2026-11-26', 'sell', 2, 95)];
    const { realized, review } = read(partial);
    [291, 18.2, -94.2].forEach((pnl, i) => ok(near(realized.closed[i]?.pnl, pnl), `v61.04 partial: FIFO lot ${i} keeps its audit P&L`, realized.closed[i]));
    ok(near(review.stats.pnlByCurrency.USD, 215), 'v61.04 partial: the realised total still holds the matched part of the partial sell', review.stats.pnlByCurrency);
    const by = Object.fromEntries((realized.sells || []).map((sell) => [sell.id, sell]));
    ok(by.s1?.status === 'full' && by.s2?.status === 'partial' && near(by.s2?.matchedQty, 3) && near(by.s2?.noBuyQty, 2) && by.s3?.status === 'none' && near(by.s3?.noBuyQty, 2),
      'v61.04 partial: each sell is full / partial (matched, unmatched) / none', realized.sells);
    const lines = J.sellCoverageLines?.(realized.sells) || [];
    ok(lines.join('|') === '2026-11-25 AAPL 매도 5주: 3주 손익 반영, 2주 제외(매수 기록 없음)|2026-11-26 AAPL 매도 2주: 손익 제외(매수 기록 없음)',
      'v61.04 partial: the notice is worded from the matched and unmatched quantities', lines);
  });

  // 2. Same-day order: a clock or the entry sequence orders one day; with neither, a sell only a same-day buy covers is
  // 순서 불명 and not closed. Old records (no time, no sequence) still read.
  await section('2', async () => {
    const venue = read([trade('morning-sell', '2026-11-18', 'sell', 1, 110, { executedAt: '2026-11-18T15:00:00Z' }), trade('evening-buy', '2026-11-18', 'buy', 1, 100, { executedAt: '2026-11-18T20:00:00Z' })]);
    ok(venue.journal.trades.map((row) => row.id).join() === 'morning-sell,evening-buy' && venue.journal.trades[0].time === '15:00:00', 'v61.04 same-day: an imported executedAt keeps the clock and the order', venue.journal.trades);
    ok(venue.realized.closed.length === 0 && venue.realized.sells?.[0]?.status === 'none' && near(venue.realized.sells?.[0]?.noBuyQty, 1) && venue.realized.open.length === 1,
      'v61.04 same-day: a sell timed before the buy is not a closed winning trade', venue.realized);
    const entered = read([trade('s', '2026-11-18', 'sell', 1, 110, { seq: 1 }), trade('b', '2026-11-18', 'buy', 1, 100, { seq: 2 })]);
    ok(entered.realized.closed.length === 0 && near(entered.realized.sells?.[0]?.ambiguousQty, 1) && entered.review.stats.n === 0,
      'v61.04 same-day: a sell only a later-entered same-day buy covers is 순서 불명, not closed', entered.realized);
    ok((J.sellCoverageLines?.(entered.realized.sells) || [])[0] === '2026-11-18 AAPL 매도 1주: 손익 제외(같은 날 매수와 순서 불명)', 'v61.04 same-day: the notice names 순서 불명', J.sellCoverageLines?.(entered.realized.sells));
    const legacy = read([trade('s', '2026-11-18', 'sell', 1, 110), trade('b', '2026-11-18', 'buy', 1, 100)]);
    ok(legacy.journal.trades.length === 2 && legacy.journal.trades.every((row) => row.time === null && row.seq === null) && legacy.realized.closed.length === 0 && near(legacy.realized.sells?.[0]?.ambiguousQty, 1),
      'v61.04 same-day: an old record without time or sequence reads, and its same-day order is unknown', legacy.realized);
    // The order decides: the same two records close when the buy was entered or timed first, and do not when not.
    const buyFirst = read([trade('b', '2026-11-18', 'buy', 1, 100, { seq: 1 }), trade('s', '2026-11-18', 'sell', 1, 110, { seq: 2 })]);
    const timed = read([trade('s', '2026-11-18', 'sell', 1, 110, { seq: 1, time: '10:00' }), trade('b', '2026-11-18', 'buy', 1, 100, { seq: 2, time: '09:30' })]);
    ok(buyFirst.realized.closed.length === 1 && timed.realized.closed.length === 1 && near(timed.realized.closed[0].pnl, 10) && buyFirst.realized.sells?.[0]?.status === 'full' && timed.realized.sells?.[0]?.status === 'full',
      'v61.04 same-day: an earlier-entered or earlier-timed buy closes the sell, stated full', [buyFirst.realized, timed.realized]);
    const covered = read([trade('old', '2026-11-17', 'buy', 1, 90), trade('s', '2026-11-18', 'sell', 1, 110), trade('b', '2026-11-18', 'buy', 1, 100)]);
    ok(covered.realized.closed.length === 1 && covered.realized.closed[0].buyId === 'old' && covered.realized.open[0]?.id === 'b' && covered.realized.sells?.[0]?.ambiguousQty === 0,
      'v61.04 same-day: a sell an older lot covers needs no same-day order and is not 순서 불명', covered.realized);
    ok(normalizeTrade({ ...trade('x', '2026-11-18', 'buy', 1, 100), time: '25:00' }).error === 'time', 'v61.04 same-day: an unreadable clock is an error, not dropped');
  });

  // 3. Currency: the form carries it; a currency is never summed into another.
  await section('3', async () => {
    const base = { symbol: 'AAPL', date: '2026-11-18', side: 'buy', qty: 1, price: 100 };
    ok([normalizeTrade({ ...base, currency: '' }).currency, normalizeTrade({ ...base, symbol: '005930.KS', currency: '' }).currency, normalizeTrade({ ...base, currency: 'JPY' }).currency].join() === 'USD,KRW,JPY'
      && normalizeTrade({ ...base, currency: 'JPY', time: '09:30' }).time === '09:30', 'v61.04 currency: default KRW for a Korean symbol, USD otherwise, a written code kept beside the clock');
    const crossed = read([trade('bu', '2026-11-18', 'buy', 1, 100), trade('sk', '2026-11-20', 'sell', 1, 131000, { currency: 'KRW' })]);
    ok(crossed.realized.closed.length === 0 && crossed.realized.sells?.[0]?.status === 'none', 'v61.04 currency: a KRW sell never closes a USD buy', crossed.realized);
    let cases = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const r = rng(seed);
      const rows = [];
      let id = 0;
      for (const currency of ['USD', 'KRW', 'JPY']) {
        for (let d = 0; d < 6; d += 1) rows.push(trade(`c${id += 1}`, DAY(d * 2), r() < 0.6 ? 'buy' : 'sell', 1 + Math.floor(r() * 9), 50 + Math.floor(r() * 100), { currency, fee: Math.floor(r() * 3) }));
      }
      const { realized, review } = read(rows);
      const expected = {};
      for (const row of realized.closed) expected[row.currency] = (expected[row.currency] || 0) + row.pnl;
      const keys = Object.keys(review.stats.pnlByCurrency).sort().join();
      // Every sell's coverage row and every decision stay in the sell's own currency.
      const good = keys === Object.keys(expected).sort().join() && Object.entries(expected).every(([c, v]) => near(review.stats.pnlByCurrency[c], v, 1e-6))
        && realized.closed.every((row) => row.currency === rows.find((t) => t.id === row.buyId).currency)
        && Array.isArray(realized.sells) && realized.sells.length === rows.filter((row) => row.side === 'sell').length && realized.sells.every((sell) => sell.currency === rows.find((t) => t.id === sell.id).currency)
        && review.stats.decisions.every((row) => row.currency === rows.find((t) => t.id === row.sellId).currency);
      ok(good, `v61.04 currency: seed ${seed} totals stay per currency`, { keys, expected, got: review.stats.pnlByCurrency });
      if (good) cases += 1;
    }
    ok(cases === 60, 'v61.04 currency: 60 mixed-currency journals keep every total in its currency', cases);
  });

  // 4. One sample definition for the win rate and the break-even rate (flats excluded from both).
  await section('4', async () => {
    const flat = read([trade('entry', '2026-11-18', 'buy', 4, 100), ...[110, 110, 80, 100].map((price, i) => trade(`exit-${i}`, `2026-11-${20 + i}`, 'sell', 1, price))]).review;
    ok(flat.stats.flats === 1 && flat.stats.decided === 3 && near(flat.stats.winRate, 200 / 3) && near(flat.stats.breakEvenRate, 200 / 3), 'v61.04 break-even: win rate and break-even rate share the flat-excluded denominator', flat.stats);
    const text = flat.notes.find((note) => note.id === 'payoff')?.text || '';
    ok(/승률 67%, 본전 승률 67%\(보합 1건 제외 3건 기준\)/.test(text), 'v61.04 break-even: the sentence states its sample', text);
    // Same denominator means: win rate >= break-even exactly when the mean of the non-flat decisions is >= 0.
    let checked = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const r = rng(1000 + seed);
      const closed = Array.from({ length: 2 + Math.floor(r() * 12) }, (_, i) => { const pct = r() < 0.15 ? 0 : Math.round((r() * 40 - 15) * 10) / 10; return { sellId: `s${i}`, qty: 1, cost: 100, pnl: pct, pnlPct: pct, currency: 'USD', holdDays: 1 }; });
      const stats = journalStats(closed);
      if (stats.payoff == null) continue;
      const decided = closed.filter((row) => row.pnl !== 0);
      const edge = decided.reduce((sum, row) => sum + row.pnlPct, 0) / decided.length;
      if (Math.abs(edge) < 1e-9) continue;
      const agrees = (stats.winRate >= stats.breakEvenRate) === (edge > 0);
      ok(agrees, `v61.04 break-even: seed ${seed} win rate vs break-even agrees with the sample's mean`, { stats, edge });
      if (agrees) checked += 1;
    }
    ok(checked >= 100, 'v61.04 break-even: at least 100 random samples agree', checked);
  });

  // 5. Sample unit: one closing sell is one trade. Splitting the buys 1..10 ways changes no statistic and no sentence.
  await section('5', async () => {
    const splittable = (n) => [...Array.from({ length: n }, (_, i) => trade(`b-${i}`, '2026-11-18', 'buy', 10 / n, 100)), trade('solo-sale', '2026-11-20', 'sell', 10, 101)];
    const one = read(splittable(1)).review;
    const ten = read(splittable(10)).review;
    ok(one.stats.n === 1 && ten.stats.n === 1 && one.small && ten.small, 'v61.04 sample: one sell against ten 1-share buys is one trade and still a small sample', [one.stats.n, ten.stats.n, ten.small]);
    const view = (out) => {
      const s = out.review.stats;
      const round = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
      return JSON.stringify({ n: s.n, wins: s.wins, losses: s.losses, flats: s.flats, decided: s.decided, winRate: round(s.winRate), be: round(s.breakEvenRate), aw: round(s.avgWinPct), al: round(s.avgLossPct),
        payoff: round(s.payoff), exp: round(s.expectancyPct), hw: s.holdWinDays, hl: s.holdLossDays, stop: s.stopKept, small: out.review.small,
        pnl: Object.fromEntries(Object.entries(s.pnlByCurrency).map(([c, v]) => [c, round(v)])),
        reason: s.byReason.map((row) => [row.reason, row.n, row.wins, round(row.avgPct)]), mood: s.byMood.map((row) => [row.mood, row.n, row.wins, round(row.avgPct)]),
        notes: out.review.notes.map((note) => note.text), coverage: J.sellCoverageLines?.(out.realized.sells) || [], open: round(out.realized.open.reduce((sum, lot) => sum + lot.qty, 0)) });
    };
    const reasons = Object.keys(J.TRADE_REASONS);
    const moods = [null, ...Object.keys(J.TRADE_MOODS)];
    let compared = 0;
    let journals = 0;
    for (let seed = 1; seed <= 120; seed += 1) {
      const r = rng(5000 + seed);
      const rows = [];
      let day = 0;
      for (const symbol of ['AAA', 'BBB', '005930.KS']) {
        let held = 0;
        for (let k = 0; k < 4 + Math.floor(r() * 8); k += 1) {
          day += 1;
          const sell = held > 0 && r() < 0.45;
          const qty = sell ? Math.max(1, Math.min(held + (r() < 0.15 ? 3 : 0), 1 + Math.floor(r() * held))) : 1 + Math.floor(r() * 20);
          const price = symbol.endsWith('.KS') ? 50000 + Math.floor(r() * 20000) : 50 + Math.floor(r() * 100);
          rows.push({ id: `${symbol}-${k}`, symbol, date: DAY(day), side: sell ? 'sell' : 'buy', qty, price, fee: Math.floor(r() * 4),
            reason: reasons[Math.floor(r() * reasons.length)], mood: moods[Math.floor(r() * moods.length)], stop: !sell && r() < 0.5 ? Math.round(price * 0.9) : null });
          held = Math.max(0, held + (sell ? -qty : qty));
        }
      }
      const rules = { stopLossPct: 8 };
      const base = view(read(rows, rules));
      journals += 1;
      for (let ways = 1; ways <= 10; ways += 1) {
        const split = rows.flatMap((row) => (row.side === 'buy' ? Array.from({ length: ways }, (_, j) => ({ ...row, id: `${row.id}.${j}`, qty: row.qty / ways, fee: row.fee / ways })) : [row]));
        const got = view(read(split, rules));
        ok(got === base, `v61.04 sample: seed ${seed} split ${ways} ways reads the same`, { base, got });
        if (got === base) compared += 1;
      }
    }
    ok(journals === 120 && compared === 1200, 'v61.04 sample: 120 journals x 10 splits all read the same', { journals, compared });
  });

  // 6. Zero denominators print no ratio; a tiny quantity is refused at entry with a reason, and a stored one is kept.
  await section('6', async () => {
    const zero = read([trade('wi', '2026-11-18', 'buy', 1, 10, { seq: 1 }), trade('li', '2026-11-18', 'buy', 1, 10, { seq: 2 }), trade('wo', '2026-11-18', 'sell', 1, 11, { seq: 3 }), trade('lo', '2026-11-23', 'sell', 1, 9, { seq: 4 })]).review;
    const hold = zero.notes.find((note) => note.id === 'hold-losers')?.text || '';
    ok(hold && !/배/.test(hold) && /0일/.test(hold), 'v61.04 zero: a 0-day median winner gets no ratio', hold);
    let swept = 0;
    for (let win = 0; win <= 4; win += 1) {
      for (let loss = 0; loss <= 15; loss += 1) {
        const closed = [{ sellId: 'w', qty: 1, cost: 100, pnl: 5, pnlPct: 5, currency: 'USD', holdDays: win }, { sellId: 'l', qty: 1, cost: 100, pnl: -10, pnlPct: -10, currency: 'USD', holdDays: loss }];
        const text = journalReview(closed, { stopLossPct: 5 }).notes.map((note) => note.text).join(' ');
        const clean = !/NaN|Infinity|0일\)?의 [\d.]+배/.test(text) && (win > 0 || !/배/.test(text));
        ok(clean, `v61.04 zero: hold ${win}/${loss} days prints no ratio over 0`, text);
        if (clean) swept += 1;
      }
    }
    const flatsOnly = journalReview([{ sellId: 'f', qty: 1, cost: 100, pnl: 0, pnlPct: 0, currency: 'USD', holdDays: 0 }]);
    ok(flatsOnly.stats.winRate === null && !flatsOnly.notes.some((note) => /NaN|Infinity/.test(note.text)), 'v61.04 zero: an all-flat record has no win rate', flatsOnly);
    ok(swept === 80, 'v61.04 zero: all 80 hold-day pairs print no ratio over 0', swept);
    ok(normalizeTrade({ ...trade('t', '2026-11-18', 'buy', 1e-13, 100) }, { entry: true }).error === 'qty-small', 'v61.04 tiny: the form refuses a quantity below its minimum with its own error');
    const tiny = read([trade('tb', '2026-11-18', 'buy', 1e-13, 100), trade('tb2', '2026-11-18', 'buy', 2e-13, 100), trade('ts', '2026-11-20', 'sell', 1e-13, 110)]).realized;
    ok(tiny.closed.length === 1 && tiny.open.length === 1 && near(tiny.open[0].qty, 2e-13, 1e-20) && tiny.sells?.[0]?.status === 'full', 'v61.04 tiny: a stored tiny quantity is matched and stays open, never dropped', tiny);
    ok(J.qtyText?.(1e-13) !== '0' && J.qtyText?.(2.5) === '2.5', 'v61.04 tiny: a tiny quantity never prints as 0', J.qtyText?.(1e-13));
  });

  // 7. Duplicate ids are renamed on read and counted; missing ids are the same on every read.
  await section('7', async () => {
    const intake = J.journalIntake?.({ trades: [trade('dup', '2026-11-18', 'buy', 1, 10), trade('dup', '2026-11-20', 'sell', 1, 11), { ...trade(null, '2026-11-21', 'buy', 1, 10), id: undefined }, { symbol: 'X' }] });
    ok(intake?.duplicateIds === 1 && intake?.dropped === 1 && new Set(intake.journal.trades.map((row) => row.id)).size === 3, 'v61.04 ids: a repeated id is renamed and counted, an unreadable record counted', intake);
    const again = J.journalIntake?.({ trades: [trade('dup', '2026-11-18', 'buy', 1, 10), trade('dup', '2026-11-20', 'sell', 1, 11), { ...trade(null, '2026-11-21', 'buy', 1, 10), id: undefined }] });
    const ids = (out) => out?.journal?.trades?.map((row) => row.id) || null;
    ok(ids(again) && JSON.stringify(ids(again)) === JSON.stringify(ids(intake)) && ids(again).includes('t3-20261121'), 'v61.04 ids: a missing id is derived from the record and the same on every read', [ids(intake), ids(again)]);
  });

  // 8. The FIFO reference: two buys of different quantities and one sell, 90 combinations computed independently.
  await section('8', async () => {
    let cases = 0;
    for (const q1 of [1, 2, 4]) {
      for (const q2 of [1, 3, 5]) {
        for (let s = 1; s <= 10; s += 1) {
          const { realized, review } = read([trade('one', '2026-11-18', 'buy', q1, 100, { fee: q1 * 2 }), trade('two', '2026-11-19', 'buy', q2, 120, { fee: q2 * 3 }), trade('three', '2026-11-20', 'sell', s, 130, { fee: s * 4 })]);
          // Per share: lot one costs 102 and lot two 123; the sale nets 126.
          const first = Math.min(q1, s);
          const second = Math.min(q2, Math.max(0, s - q1));
          const pnl = 24 * first + 3 * second;
          const sell = realized.sells?.[0];
          const status = first + second === s ? 'full' : 'partial';
          const good = near(realized.closed.reduce((sum, row) => sum + row.qty, 0), first + second) && near(realized.open.reduce((sum, row) => sum + row.qty, 0), q1 + q2 - first - second)
            && near(sell?.matchedQty, first + second) && near(sell?.noBuyQty, s - first - second) && sell?.status === status
            && near(review.stats.pnlByCurrency.USD, pnl, 1e-6) && review.stats.n === 1 && near(review.stats.decisions[0].pnlPct, pnl / (102 * first + 123 * second) * 100, 1e-6)
            && (status === 'full' ? (J.sellCoverageLines(realized.sells).length === 0) : J.sellCoverageLines(realized.sells)[0] === `2026-11-20 AAPL 매도 ${s}주: ${first + second}주 손익 반영, ${s - first - second}주 제외(매수 기록 없음)`);
          ok(good, `v61.04 FIFO reference q1=${q1} q2=${q2} s=${s}`, { sell, closed: realized.closed, stats: review.stats.pnlByCurrency });
          if (good) cases += 1;
        }
      }
    }
    ok(cases === 90, 'v61.04 FIFO reference: all 90 combinations match the independent computation', cases);
  });

  // 9. The panel on the fake DOM: currency and time fields, sequence on entry, the coverage notice, paging, delete by position.
  const panel = await load('src/ui/panels/portfolio-trade-journal.js');
  const mount = (trades) => {
      const { renderTradeJournal, installTradeJournal } = panel;
      let stored = { version: 1, trades, rules: {} };
      const writes = [];
      const root = { _aioPortfolioTrades: { read: () => stored, write: (value) => { stored = JSON.parse(JSON.stringify(value)); writes.push(stored); return { ok: true }; } } };
      const doc = createFakeDocument({ ids: ['pf-trades'] });
      renderTradeJournal({ documentRef: doc, root, surface: null });
      const dispose = installTradeJournal({ documentRef: doc, root });
      const host = doc.getElementById('pf-trades');
      const all = (node = host) => [node, ...(node.children || []).flatMap((child) => (child && typeof child === 'object' && child.nodeType === 1 ? all(child) : []))];
      const click = async (button) => { host.dispatchEvent({ type: 'click', target: button }); for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };
      return { doc, host, all, click, writes, stored: () => stored, dispose };
  };
  await section('9a', async () => {
    const form = mount([]);
    ok(!!form.doc.getElementById('pf-trade-time') && form.doc.getElementById('pf-trade-currency')?.tagName === 'SELECT' && form.doc.getElementById('pf-trade-currency').options[0]?.value === '', 'v61.04 panel: the form has an optional time and a currency defaulting from the symbol');
    const set = (id, value) => { const node = form.doc.getElementById(id); if (node) node.value = value; };
    set('pf-trade-date', '2026-11-18'); set('pf-trade-side', 'sell'); set('pf-trade-symbol', 'AAPL'); set('pf-trade-qty', '1'); set('pf-trade-price', '110'); set('pf-trade-currency', 'JPY'); set('pf-trade-time', '');
    await form.click(form.all().find((node) => node.dataset?.tradeAction === 'add'));
    set('pf-trade-date', '2026-11-18'); set('pf-trade-side', 'buy'); set('pf-trade-symbol', 'AAPL'); set('pf-trade-qty', '1'); set('pf-trade-price', '100'); set('pf-trade-currency', 'JPY');
    await form.click(form.all().find((node) => node.dataset?.tradeAction === 'add'));
    const saved = form.stored().trades;
    ok(saved.length === 2 && saved.every((row) => row.currency === 'JPY') && saved.map((row) => row.seq).join() === '1,2', 'v61.04 panel: an entry stores the chosen currency and the next sequence', saved);
    const text = form.all().map((node) => node.textContent).join(' ');
    ok(/순서 불명/.test(text) && !/끝난 거래\(매도 기준\)/.test(text), 'v61.04 panel: a sell entered before a same-day buy is 순서 불명, not a closed trade', text.slice(0, 400));
    set('pf-trade-symbol', 'AAPL'); set('pf-trade-qty', '1e-13'); set('pf-trade-price', '100');
    await form.click(form.all().find((node) => node.dataset?.tradeAction === 'add'));
    ok(form.stored().trades.length === 2 && /수량이 너무 작습니다/.test(form.doc.getElementById('pf-trade-status').textContent), 'v61.04 panel: a tiny quantity is refused with a plain reason', form.doc.getElementById('pf-trade-status').textContent);
    form.dispose();
  });
  await section('9b', async () => {
    const partial = mount([trade('b1', '2026-11-18', 'buy', 3, 100), trade('s2', '2026-11-25', 'sell', 5, 90)]);
    const partialText = partial.all().map((node) => node.textContent).join(' ');
    ok(partialText.includes('2026-11-25 AAPL 매도 5주: 3주 손익 반영, 2주 제외(매수 기록 없음)') && !/매도 1건은 손익 계산에서 뺐습니다/.test(partialText), 'v61.04 panel: the partial sell is worded from its quantities', partialText.slice(0, 400));
    partial.dispose();
  });
  await section('9c', async () => {
    const long = mount(Array.from({ length: 61 }, (_, i) => trade(`held-${i}`, DAY(i), 'buy', 1, 100)));
    const rows = () => long.all().filter((node) => node.className === 'pf-trade-row').length;
    const more = long.all().find((node) => node.dataset?.tradeAction === 'more');
    ok(rows() === 60 && !!more, 'v61.04 panel: 61 records show 60 rows and offer 더 보기', rows());
    if (more) await long.click(more);
    ok(rows() === 61 && long.all().some((node) => node.textContent === `${DAY(0)} 매수 AAPL 1주 @ $100`), 'v61.04 panel: 더 보기 reaches the 61st record', rows());
    long.dispose();
  });
  await section('9d', async () => {
    const dup = mount([trade('dup', '2026-11-18', 'buy', 1, 10), trade('dup', '2026-11-19', 'buy', 2, 10)]);
    const removes = dup.all().filter((node) => node.dataset?.tradeAction === 'remove');
    if (removes[0]) await dup.click(removes[0]);
    ok(dup.stored().trades.length === 1, 'v61.04 panel: deleting one of two records sharing an id deletes one', dup.stored().trades);
    dup.dispose();
  });
}

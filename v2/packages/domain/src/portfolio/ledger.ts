import {
  SUPPORTED_CURRENCIES,
  asIsoDay,
  isIsoDay,
  parseFiniteNumber,
  type CashBalance,
  type CurrencyCode,
  type FxLeg,
  type HoldingPosition,
  type IsoDay,
  type MarketCode,
  type PortfolioRules,
  type TradeMood,
  type TradeReason,
  type TradeRecord,
  type UserVaultBackupV2,
  V1VaultBackupRawSchema,
} from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

const DAY_MS = 86_400_000;
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const VALID_CURRENCIES = new Set<string>(SUPPORTED_CURRENCIES);
const VALID_REASONS = new Set<string>([
  'trend',
  'breakout',
  'pullback',
  'value',
  'earnings',
  'theme',
  'rebalance',
  'stop',
  'target',
  'other',
]);
const VALID_MOODS = new Set<string>(['plan', 'fomo', 'fear', 'revenge', 'bored']);

function residue(qty: number): number {
  return qty * THRESHOLDS.portfolio.residueFactor;
}

export function inferListingCurrency(symbol: string): CurrencyCode | null {
  const sym = symbol.trim().toUpperCase();
  if (/^\d{6}$/.test(sym)) return 'KRW';
  if (/\.(KS|KQ)$/i.test(sym)) return 'KRW';
  if (/\.T$/i.test(sym)) return 'JPY';
  if (/\.HK$/i.test(sym)) return 'HKD';
  if (/\.TW$/i.test(sym)) return 'TWD';
  if (/\.(?:[A-Z]{2,}|[F-Z])$/i.test(sym)) return null;
  return 'USD';
}

export function inferListingMarket(symbol: string): MarketCode | null {
  const sym = symbol.trim().toUpperCase();
  if (/^\d{6}$/.test(sym) || /\.(KS|KQ)$/i.test(sym)) return 'KR';
  if (/\.(?:[A-Z]{2,}|[F-Z])$/i.test(sym)) return null;
  return 'US';
}

export type NormalizeTradeResult =
  | { readonly ok: true; readonly trade: TradeRecord }
  | { readonly ok: false; readonly error: string };

export function normalizeTrade(
  input: Record<string, unknown>,
  options: { readonly fallbackId?: string; readonly strictEntry?: boolean } = {},
): NormalizeTradeResult {
  const rawSym = typeof input['symbol'] === 'string' ? input['symbol'].trim().toUpperCase().replace(/\s+/g, '') : '';
  if (!/^[A-Z0-9.\-^=]{1,15}$/.test(rawSym)) return { ok: false, error: 'symbol' };

  const rawDate = typeof input['date'] === 'string' ? input['date'].trim().slice(0, 10) : '';
  if (!isIsoDay(rawDate)) return { ok: false, error: 'date' };

  const rawSide = input['side'];
  if (rawSide !== 'buy' && rawSide !== 'sell') return { ok: false, error: 'side' };

  const qty = parseFiniteNumber(input['qty']);
  if (qty === null || !(qty > 0)) return { ok: false, error: 'qty' };
  if (options.strictEntry && qty < THRESHOLDS.portfolio.qtyMin) return { ok: false, error: 'qty_small' };

  const price = parseFiniteNumber(input['price']);
  if (price === null || !(price > 0)) return { ok: false, error: 'price' };

  const feeRaw = input['fee'];
  const feeEmpty = feeRaw === undefined || feeRaw === null || String(feeRaw).trim() === '';
  const fee = feeEmpty ? 0 : parseFiniteNumber(feeRaw);
  if (fee === null || fee < 0) return { ok: false, error: 'fee' };

  const currRaw = typeof input['currency'] === 'string' ? input['currency'].trim().toUpperCase() : '';
  let currency: CurrencyCode | null = null;
  if (currRaw !== '') {
    if (!VALID_CURRENCIES.has(currRaw)) return { ok: false, error: 'currency' };
    currency = currRaw as CurrencyCode;
  } else {
    currency = inferListingCurrency(rawSym);
    if (!currency) return { ok: false, error: 'currency' };
  }

  let time: string | null = null;
  const rawTime = input['time'];
  if (rawTime !== undefined && rawTime !== null && String(rawTime).trim() !== '') {
    const t = String(rawTime).trim();
    if (!CLOCK_RE.test(t)) return { ok: false, error: 'time' };
    time = t;
  } else if (typeof input['executedAt'] === 'string') {
    const at = input['executedAt'].trim();
    const match = /^T(\d{2}:\d{2}(?::\d{2})?)/.exec(at.slice(10));
    if (at.slice(0, 10) === rawDate && match?.[1] && CLOCK_RE.test(match[1])) {
      time = match[1];
    }
  }

  const seqNum = parseFiniteNumber(input['seq']);
  const seq = seqNum !== null && Number.isInteger(seqNum) && seqNum > 0 ? seqNum : null;
  const stopNum = parseFiniteNumber(input['stop']);
  const stop = stopNum !== null && stopNum > 0 ? stopNum : null;
  const targetNum = parseFiniteNumber(input['target']);
  const target = targetNum !== null && targetNum > 0 ? targetNum : null;

  const reasonRaw = typeof input['reason'] === 'string' ? input['reason'] : 'other';
  const reason: TradeReason = VALID_REASONS.has(reasonRaw) ? (reasonRaw as TradeReason) : 'other';
  const moodRaw = typeof input['mood'] === 'string' ? input['mood'] : '';
  const mood: TradeMood | null = VALID_MOODS.has(moodRaw) ? (moodRaw as TradeMood) : null;

  const rawId = typeof input['id'] === 'string' && input['id'].trim() !== '' ? input['id'].trim() : options.fallbackId;
  if (!rawId) return { ok: false, error: 'id' };

  const note = typeof input['note'] === 'string' ? input['note'].slice(0, 1000) : '';

  return {
    ok: true,
    trade: {
      id: rawId,
      date: rawDate,
      time,
      seq,
      symbol: rawSym,
      side: rawSide,
      qty,
      price,
      fee,
      currency,
      reason,
      mood,
      stop,
      target,
      note,
    },
  };
}

export function resolveFxRate(
  legs: readonly FxLeg[],
  from: CurrencyCode,
  to: CurrencyCode,
  asOfMs: number,
  maxAgeMs = THRESHOLDS.fx.legMaxAgeMs,
):
  | { readonly ok: true; readonly rate: number; readonly inverted: boolean; readonly leg: FxLeg | null }
  | { readonly ok: false; readonly reason: 'rate_not_declared' | 'rate_observed_after_cut' | 'rate_stale' } {
  if (from === to) return { ok: true, rate: 1, inverted: false, leg: null };
  if (!Number.isFinite(asOfMs)) return { ok: false, reason: 'rate_not_declared' };

  const candidates = legs
    .filter((leg) => (leg.from === from && leg.to === to) || (leg.from === to && leg.to === from))
    .map((leg) => ({ leg, ms: Date.parse(leg.observedAt), inverted: leg.from !== from }))
    .filter((item) => Number.isFinite(item.ms) && Number.isFinite(item.leg.rate) && item.leg.rate > 0)
    .sort((a, b) => b.ms - a.ms || Number(a.inverted) - Number(b.inverted));

  if (candidates.length === 0) return { ok: false, reason: 'rate_not_declared' };
  const usable = candidates.find((c) => c.ms <= asOfMs && asOfMs - c.ms <= maxAgeMs);
  if (!usable) {
    const past = candidates.find((c) => c.ms <= asOfMs);
    return { ok: false, reason: past ? 'rate_stale' : 'rate_observed_after_cut' };
  }
  return {
    ok: true,
    rate: usable.inverted ? 1 / usable.leg.rate : usable.leg.rate,
    inverted: usable.inverted,
    leg: usable.leg,
  };
}

export interface ClosedLot {
  readonly symbol: string;
  readonly currency: CurrencyCode;
  readonly qty: number;
  readonly openDate: IsoDay;
  readonly closeDate: IsoDay;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly cost: number;
  readonly proceeds: number;
  readonly pnl: number;
  readonly pnlPct: number | null;
  readonly holdDays: number;
  readonly buyId: string;
  readonly sellId: string;
}

export interface OpenLot {
  readonly id: string;
  readonly symbol: string;
  readonly currency: CurrencyCode;
  readonly openDate: IsoDay;
  readonly qty: number;
  readonly originalQty: number;
  readonly price: number;
  readonly feeAllocated: number;
  readonly unitCost: number;
}

export interface SellCoverage {
  readonly id: string;
  readonly symbol: string;
  readonly currency: CurrencyCode;
  readonly date: IsoDay;
  readonly qty: number;
  readonly matchedQty: number;
  readonly ambiguousQty: number;
  readonly noBuyQty: number;
  readonly status: 'full' | 'partial' | 'none';
}

export interface FifoLedgerResult {
  readonly closed: readonly ClosedLot[];
  readonly open: readonly OpenLot[];
  readonly sells: readonly SellCoverage[];
  readonly realizedPnlByCurrency: Readonly<Partial<Record<CurrencyCode, number>>>;
}

function clockToSeconds(clock: string | null): number | null {
  if (!clock) return null;
  const parts = clock.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const s = parts.length >= 3 ? Number(parts[2]) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
  return h * 3600 + m * 60 + s;
}

const sameDayBefore = (buy: TradeRecord, sell: TradeRecord): boolean => {
  const bt = clockToSeconds(buy.time);
  const st = clockToSeconds(sell.time);
  if (bt !== null && st !== null && bt !== st) return bt < st;
  return buy.seq !== null && sell.seq !== null ? buy.seq < sell.seq : false;
};

const sameDayAfter = (buy: TradeRecord, sell: TradeRecord): boolean => {
  const bt = clockToSeconds(buy.time);
  const st = clockToSeconds(sell.time);
  if (bt !== null && st !== null && bt !== st) return bt > st;
  return buy.seq !== null && sell.seq !== null ? buy.seq > sell.seq : false;
};

function tidy(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 1e9) / 1e9 : value;
}

export function tradesThrough(trades: readonly TradeRecord[], day: IsoDay) {
  return trades.filter(t => t.date <= day);
}

/**
 * Pure FIFO multi-currency realized P&L matcher.
 * - Isolated strictly per `symbol|currency` book (never mixes USD and KRW lots).
 * - Same-day ordering uses explicit `time`, then `seq`; unknown same-day order is marked `ambiguousQty`
 *   and never prematurely closes a lot.
 * - Partial sells report exact `matchedQty`, `ambiguousQty`, and `noBuyQty`.
 * - Zero-denominator guard on cost basis for `pnlPct`.
 */
export function realizeFifoTrades(trades: readonly TradeRecord[]): FifoLedgerResult {
  const books = new Map<string, Map<IsoDay, Array<{ trade: TradeRecord; index: number }>>>();
  trades.forEach((trade, index) => {
    const key = `${trade.symbol.trim().toUpperCase()}|${trade.currency}`;
    let days = books.get(key);
    if (!days) {
      days = new Map();
      books.set(key, days);
    }
    const list = days.get(trade.date) ?? [];
    list.push({ trade, index });
    days.set(trade.date, list);
  });

  const closed: ClosedLot[] = [];
  const open: OpenLot[] = [];
  const sells: SellCoverage[] = [];

  for (const days of books.values()) {
    interface QueueLot {
      readonly trade: TradeRecord;
      left: number;
    }
    const queue: QueueLot[] = [];
    const sortedDates = [...days.keys()].sort();

    for (const date of sortedDates) {
      const entries = days.get(date) ?? [];
      // A partial clock cannot put undated lots after every timed purchase.
      const timed = entries.filter(r => clockToSeconds(r.trade.time) !== null)
        .sort((a, b) => (a.trade.seq ?? 0) - (b.trade.seq ?? 0));
      const consistent = timed.every((r, i) => !i ||
        clockToSeconds(timed[i - 1]!.trade.time)! <= clockToSeconds(r.trade.time)!);
      const useSequence = consistent && entries.some(r => clockToSeconds(r.trade.time) === null) &&
        entries.every(r => r.trade.seq != null) && new Set(entries.map(r => r.trade.seq)).size === entries.length;
      const dayRows = entries.slice().sort((a, b) => {
        if (useSequence) return a.trade.seq! - b.trade.seq!;
        const at = clockToSeconds(a.trade.time) ?? Number.POSITIVE_INFINITY;
        const bt = clockToSeconds(b.trade.time) ?? Number.POSITIVE_INFINITY;
        if (at !== bt) return at - bt;
        const as = a.trade.seq ?? Number.POSITIVE_INFINITY;
        const bs = b.trade.seq ?? Number.POSITIVE_INFINITY;
        if (as !== bs) return as - bs;
        return a.index - b.index;
      });
      const pendingBuys = dayRows
        .filter((r) => r.trade.side === 'buy')
        .map((r) => ({ ...r, ambiguousLeft: r.trade.qty }));
      const daySells = dayRows.filter((r) => r.trade.side === 'sell');

      for (const { trade: sell } of daySells) {
        // Admit only same-day buys known to precede this sell.
        for (let i = 0; i < pendingBuys.length; ) {
          const buyRow = pendingBuys[i];
          if (buyRow && (useSequence ? buyRow.trade.seq! < sell.seq! : sameDayBefore(buyRow.trade, sell))) {
            queue.push({ trade: buyRow.trade, left: buyRow.trade.qty });
            pendingBuys.splice(i, 1);
          } else {
            i += 1;
          }
        }

        let left = sell.qty;
        let matchedQty = 0;
        while (left > residue(sell.qty) && queue.length > 0) {
          const lot = queue[0];
          if (!lot) break;
          const qty = Math.min(left, lot.left);
          const buyFee = lot.trade.fee * (qty / lot.trade.qty);
          const sellFee = sell.fee * (qty / sell.qty);
          const cost = lot.trade.price * qty + buyFee;
          const proceeds = sell.price * qty - sellFee;
          const holdDays = Math.max(
            0,
            Math.round(
              (Date.parse(`${sell.date}T00:00:00Z`) - Date.parse(`${lot.trade.date}T00:00:00Z`)) / DAY_MS,
            ),
          );
          closed.push({
            symbol: sell.symbol.toUpperCase(),
            currency: sell.currency,
            qty: tidy(qty),
            openDate: lot.trade.date,
            closeDate: sell.date,
            buyPrice: lot.trade.price,
            sellPrice: sell.price,
            cost: tidy(cost),
            proceeds: tidy(proceeds),
            pnl: tidy(proceeds - cost),
            pnlPct: cost > 0 ? tidy((proceeds / cost - 1) * 100) : null,
            holdDays,
            buyId: lot.trade.id,
            sellId: sell.id,
          });
          lot.left -= qty;
          left -= qty;
          matchedQty += qty;
          if (lot.left <= residue(lot.trade.qty)) queue.shift();
        }

        if (left <= residue(sell.qty)) {
          matchedQty = sell.qty;
          left = 0;
        }
        let ambRemaining = left;
        let ambiguousQtyRaw = 0;
        for (const row of pendingBuys) {
          if (ambRemaining <= 0) break;
          if ((useSequence ? row.trade.seq! > sell.seq! : sameDayAfter(row.trade, sell)) || row.ambiguousLeft <= 0) continue;
          const take = Math.min(ambRemaining, row.ambiguousLeft);
          row.ambiguousLeft = tidy(row.ambiguousLeft - take);
          ambRemaining = tidy(ambRemaining - take);
          ambiguousQtyRaw += take;
        }
        const ambiguousQty = tidy(ambiguousQtyRaw);
        const noBuyQty = tidy(Math.max(0, left - ambiguousQty));

        sells.push({
          id: sell.id,
          symbol: sell.symbol.toUpperCase(),
          currency: sell.currency,
          date: sell.date,
          qty: sell.qty,
          matchedQty: tidy(matchedQty),
          ambiguousQty,
          noBuyQty,
          status: left === 0 ? 'full' : matchedQty > residue(sell.qty) ? 'partial' : 'none',
        });
      }

      // Remaining buys enter inventory for future sessions.
      for (const row of pendingBuys) {
        queue.push({ trade: row.trade, left: row.trade.qty });
      }
    }

    for (const lot of queue) {
      if (lot.left > residue(lot.trade.qty)) {
        const feeAllocated = lot.trade.fee * (lot.left / lot.trade.qty);
        const totalCost = lot.trade.price * lot.left + feeAllocated;
        open.push({
          id: lot.trade.id,
          symbol: lot.trade.symbol.toUpperCase(),
          currency: lot.trade.currency,
          openDate: lot.trade.date,
          qty: tidy(lot.left),
          originalQty: lot.trade.qty,
          price: lot.trade.price,
          feeAllocated: tidy(feeAllocated),
          unitCost: lot.left > 0 ? totalCost / lot.left : 0,
        });
      }
    }
  }

  const realizedPnlByCurrency: Partial<Record<CurrencyCode, number>> = {};
  for (const lot of closed) {
    realizedPnlByCurrency[lot.currency] = tidy((realizedPnlByCurrency[lot.currency] ?? 0) + lot.pnl);
  }

  return { closed, open, sells, realizedPnlByCurrency };
}

export interface PriceQuoteInput {
  readonly price: number;
  readonly currency: CurrencyCode;
  readonly asOf: IsoDay;
}

/**
 * Computes open holding positions from FIFO open lots.
 * Never mixes currencies in marketValue/unrealizedPnl and never falls back to cost basis when price is missing.
 */
export function computeHoldings(
  openLots: readonly OpenLot[],
  prices: Readonly<Record<string, PriceQuoteInput | undefined>>,
): readonly HoldingPosition[] {
  const groups = new Map<string, OpenLot[]>();
  for (const lot of openLots) {
    const key = `${lot.symbol}|${lot.currency}`;
    const list = groups.get(key) ?? [];
    list.push(lot);
    groups.set(key, list);
  }

  const positions: HoldingPosition[] = [];
  for (const lots of groups.values()) {
    const first = lots[0];
    if (!first) continue;
    const qty = tidy(lots.reduce((sum, l) => sum + l.qty, 0));
    const costBasis = tidy(lots.reduce((sum, l) => sum + l.price * l.qty + l.feeAllocated, 0));
    const avgCost = qty > 0 ? costBasis / qty : null;
    const quote = prices[first.symbol];
    const quoteMatchesCurrency = quote !== undefined && quote.currency === first.currency && quote.price >= 0;
    const currentPrice = quoteMatchesCurrency ? quote.price : null;
    const marketValue = currentPrice !== null ? tidy(currentPrice * qty) : null;
    const unrealizedPnl = marketValue !== null ? tidy(marketValue - costBasis) : null;
    const unrealizedPnlPct =
      unrealizedPnl !== null && costBasis > 0 ? tidy((unrealizedPnl / costBasis) * 100) : null;

    positions.push({
      symbol: first.symbol,
      market: inferListingMarket(first.symbol),
      currency: first.currency,
      qty,
      avgCost,
      costBasis,
      currentPrice,
      marketValue,
      unrealizedPnl,
      unrealizedPnlPct,
      weightPct: null,
      asOf: quoteMatchesCurrency ? quote.asOf : null,
      openLotsCount: lots.length,
    });
  }

  return positions.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency));
}

export interface ConcentrationAlert {
  readonly kind: 'holding' | 'sector' | 'top3';
  readonly subject: string;
  readonly weightPct: number;
  readonly thresholdPct: number;
  readonly severity: 'watch' | 'over';
}

export interface ConcentrationResult {
  readonly status: 'ok' | 'partial' | 'unavailable';
  readonly baseCurrency: CurrencyCode;
  readonly totalValue: number;
  readonly topWeightPct: number;
  readonly top3WeightPct: number;
  readonly heldSymbols: readonly string[];
  readonly weights: Readonly<Record<string, number | null>>;
  readonly alerts: readonly ConcentrationAlert[];
}

/**
 * Portfolio concentration check in one declared base currency (using declared FX legs only).
 * Positions missing a live price or usable FX rate are held out (never valued at cost or rate 1).
 */
export function computeConcentration(
  positions: readonly HoldingPosition[],
  options: {
    readonly baseCurrency: CurrencyCode;
    readonly fxLegs: readonly FxLeg[];
    readonly asOfMs: number;
    readonly sectors?: Readonly<Record<string, string | null | undefined>>;
  },
): ConcentrationResult {
  const P = THRESHOLDS.portfolio;
  if (positions.length === 0) {
    return {
      status: 'unavailable',
      baseCurrency: options.baseCurrency,
      totalValue: 0,
      topWeightPct: 0,
      top3WeightPct: 0,
      heldSymbols: [],
      weights: {},
      alerts: [],
    };
  }

  const valued: Array<{ symbol: string; value: number }> = [];
  const heldSymbols: string[] = [];

  for (const pos of positions) {
    if (pos.marketValue === null || !Number.isFinite(pos.marketValue) || pos.marketValue < 0) {
      heldSymbols.push(pos.symbol);
      continue;
    }
    const fx = resolveFxRate(options.fxLegs, pos.currency, options.baseCurrency, options.asOfMs);
    if (!fx.ok) {
      heldSymbols.push(pos.symbol);
      continue;
    }
    valued.push({ symbol: pos.symbol, value: pos.marketValue * fx.rate });
  }

  const totalValue = valued.reduce((sum, item) => sum + item.value, 0);
  if (!(totalValue > 0)) {
    return {
      status: 'unavailable',
      baseCurrency: options.baseCurrency,
      totalValue: 0,
      topWeightPct: 0,
      top3WeightPct: 0,
      heldSymbols,
      weights: Object.fromEntries(positions.map((p) => [p.symbol, null])),
      alerts: [],
    };
  }

  const weights: Record<string, number | null> = {};
  for (const sym of heldSymbols) weights[sym] = null;

  const bySymbol = new Map<string, number>();
  for (const item of valued) {
    bySymbol.set(item.symbol, (bySymbol.get(item.symbol) ?? 0) + item.value);
  }

  const heldSet = new Set(heldSymbols);
  const weightEntries: Array<{ symbol: string; weightPct: number }> = [];
  for (const [symbol, value] of bySymbol.entries()) {
    const pct = (value / totalValue) * 100;
    if (!heldSet.has(symbol)) {
      weights[symbol] = Math.round(pct * 100) / 100;
    }
    weightEntries.push({ symbol, weightPct: pct });
  }
  weightEntries.sort((a, b) => b.weightPct - a.weightPct);

  const topWeightPct = weightEntries[0]?.weightPct ?? 0;
  const top3WeightPct = weightEntries.slice(0, 3).reduce((sum, item) => sum + item.weightPct, 0);
  const alerts: ConcentrationAlert[] = [];

  for (const entry of weightEntries) {
    if (entry.weightPct > P.holdingPct[2]) {
      alerts.push({ kind: 'holding', subject: entry.symbol, weightPct: round1(entry.weightPct), thresholdPct: P.holdingPct[2], severity: 'over' });
    } else if (entry.weightPct > P.holdingPct[1]) {
      alerts.push({ kind: 'holding', subject: entry.symbol, weightPct: round1(entry.weightPct), thresholdPct: P.holdingPct[1], severity: 'watch' });
    }
  }

  if (top3WeightPct > P.top3Over) {
    alerts.push({ kind: 'top3', subject: 'TOP3', weightPct: round1(top3WeightPct), thresholdPct: P.top3Over, severity: 'over' });
  }

  if (options.sectors) {
    const sectorMap = new Map<string, number>();
    for (const entry of weightEntries) {
      const sector = options.sectors[entry.symbol];
      if (!sector) continue;
      sectorMap.set(sector, (sectorMap.get(sector) ?? 0) + entry.weightPct);
    }
    for (const [sector, pct] of sectorMap.entries()) {
      if (pct > P.sectorOver) {
        alerts.push({ kind: 'sector', subject: sector, weightPct: round1(pct), thresholdPct: P.sectorOver, severity: 'over' });
      } else if (pct > P.sectorNear) {
        alerts.push({ kind: 'sector', subject: sector, weightPct: round1(pct), thresholdPct: P.sectorNear, severity: 'watch' });
      }
    }
  }

  return {
    status: heldSymbols.length > 0 ? 'partial' : 'ok',
    baseCurrency: options.baseCurrency,
    totalValue: tidy(totalValue),
    topWeightPct: round1(topWeightPct),
    top3WeightPct: round1(top3WeightPct),
    heldSymbols,
    weights,
    alerts,
  };
}

function normalizeRules(raw: Record<string, unknown> | undefined): PortfolioRules {
  if (!raw) return { maxPositionPct: null, minCashPct: null, stopLossPct: null, maxPositions: null };
  const pct = (key: string, max: number): number | null => {
    const n = parseFiniteNumber(raw[key]);
    return n !== null && n > 0 && n <= max ? n : null;
  };
  const count = parseFiniteNumber(raw['maxPositions']);
  return {
    maxPositionPct: pct('maxPositionPct', 100),
    minCashPct: pct('minCashPct', 100),
    stopLossPct: pct('stopLossPct', 90),
    maxPositions: count !== null && count >= 1 && count <= 200 ? Math.round(count) : null,
  };
}

export interface VaultMigrationResult {
  readonly ok: boolean;
  readonly backup: UserVaultBackupV2 | null;
  readonly droppedTrades: number;
  readonly duplicateIds: number;
  readonly warnings: readonly string[];
}

/** Migrates a legacy v1 JSON backup object into the validated UserVaultBackupV2 contract. */
export function migrateV1VaultBackup(
  rawInput: unknown,
  exportedAtIso = new Date().toISOString(),
): VaultMigrationResult {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      ok: false,
      backup: null,
      droppedTrades: 0,
      duplicateIds: 0,
      warnings: ['Invalid v1 backup JSON structure'],
    };
  }
  const rawRecord = rawInput as Record<string, unknown>;
  if (rawRecord['schemaVersion'] === 'aio-vault.v2') {
    return {
      ok: false,
      backup: null,
      droppedTrades: 0,
      duplicateIds: 0,
      warnings: ['Corrupted aio-vault.v2 backup cannot be downgraded via v1 migration'],
    };
  }
  const parsed = V1VaultBackupRawSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      backup: null,
      droppedTrades: 0,
      duplicateIds: 0,
      warnings: ['Invalid v1 backup JSON structure'],
    };
  }
  const root = parsed.data;
  const sections = root.contents ? { ...root, ...root.contents } : root;
  if (rawRecord['schemaVersion'] !== undefined ||
      (root.version !== undefined && ![1, '1', 'v1'].includes(root.version)) ||
      (root.format !== undefined && root.format !== 'aio-backup') ||
      ![sections.journal, sections.trades, sections.positions, sections.cash, sections.cashBalances,
        sections.fxLegs, sections.watchlist, sections.watchlists].some(value => value != null)) {
    return {
      ok: false,
      backup: null,
      droppedTrades: 0,
      duplicateIds: 0,
      warnings: ['Unrecognized backup JSON: no v1 backup fields found'],
    };
  }
  const data = root.contents ? { ...root, ...root.contents } : root;
  const warnings: string[] = [];
  const journalObj = data.journal && !Array.isArray(data.journal) ? data.journal : undefined;
  const tradesObj = data.trades && !Array.isArray(data.trades) ? data.trades : undefined;
  const rawTrades =
    (Array.isArray(data.trades) ? data.trades : undefined) ??
    tradesObj?.trades ??
    (Array.isArray(data.journal) ? data.journal : undefined) ??
    journalObj?.trades ??
    [];
  if (
    data.notes !== undefined &&
    ((Array.isArray(data.notes) && data.notes.length > 0) ||
      (!Array.isArray(data.notes) && Object.keys(data.notes).length > 0))
  ) {
    warnings.push('Legacy v1 notes field was skipped during v2 migration.');
  }
  const seenIds = new Set<string>();
  const trades: TradeRecord[] = [];
  let droppedTrades = 0;
  let duplicateIds = 0;

  rawTrades.forEach((item, index) => {
    const fallbackDate = typeof item['date'] === 'string' ? item['date'].replace(/[^0-9]/g, '') : 'unknown';
    const res = normalizeTrade(item, { fallbackId: `v1-${index + 1}-${fallbackDate}` });
    if (!res.ok) {
      droppedTrades += 1;
      warnings.push(`Dropped trade #${index + 1}: invalid ${res.error}`);
      return;
    }
    let id = res.trade.id;
    if (seenIds.has(id)) {
      duplicateIds += 1;
      let k = 2;
      while (seenIds.has(`${id}-${k}`)) k += 1;
      id = `${id}-${k}`;
    }
    seenIds.add(id);
    trades.push({ ...res.trade, id });
  });

  const cashBalances: CashBalance[] = [];
  const cashInput = data.cashBalances ?? data.cash;
  if (typeof cashInput === 'number' && Number.isFinite(cashInput) && cashInput >= 0) {
    cashBalances.push({ currency: 'USD', amount: cashInput, asOf: null });
  } else if (typeof cashInput === 'string') {
    const amt = parseFiniteNumber(cashInput);
    if (amt !== null && amt >= 0) cashBalances.push({ currency: 'USD', amount: amt, asOf: null });
  } else if (Array.isArray(cashInput)) {
    for (const entry of cashInput) {
      const asOf = entry['asOf'] == null ? null : asIsoDay(String(entry['asOf']));
      if (entry['asOf'] != null && !asOf) continue;
      const curr = typeof entry['currency'] === 'string' ? entry['currency'].toUpperCase() : '';
      const amt = parseFiniteNumber(entry['amount']);
      if (VALID_CURRENCIES.has(curr) && amt !== null && amt >= 0) {
        cashBalances.push({ currency: curr as CurrencyCode, amount: amt, asOf });
      }
    }
  } else if (cashInput && typeof cashInput === 'object') {
    for (const [k, v] of Object.entries(cashInput)) {
      const curr = k.toUpperCase();
      const amt = parseFiniteNumber(v);
      if (VALID_CURRENCIES.has(curr) && amt !== null && amt >= 0) {
        cashBalances.push({ currency: curr as CurrencyCode, amount: amt, asOf: null });
      }
    }
  }

  const fxLegs: FxLeg[] = [];
  for (const rawLeg of data.fxLegs ?? []) {
    const from = typeof rawLeg['from'] === 'string' ? rawLeg['from'].toUpperCase() : '';
    const to = typeof rawLeg['to'] === 'string' ? rawLeg['to'].toUpperCase() : '';
    const rate = parseFiniteNumber(rawLeg['rate']);
    const observedAt = typeof rawLeg['observedAt'] === 'string' ? rawLeg['observedAt'] : '';
    if (
      VALID_CURRENCIES.has(from) &&
      VALID_CURRENCIES.has(to) &&
      from !== to &&
      rate !== null &&
      rate > 0 &&
      Number.isFinite(Date.parse(observedAt))
    ) {
      fxLegs.push({
        from: from as CurrencyCode,
        to: to as CurrencyCode,
        rate,
        observedAt: new Date(Date.parse(observedAt)).toISOString() as FxLeg['observedAt'],
        source: typeof rawLeg['source'] === 'string' && rawLeg['source'].trim() ? rawLeg['source'].slice(0, 64) : 'v1-import',
      });
    }
  }

  const expectedCash = cashInput == null ? 0 : typeof cashInput === 'object' ? Object.keys(cashInput).length : 1;
  if (cashBalances.length !== expectedCash || new Set(cashBalances.map(c => c.currency)).size !== cashBalances.length
      || fxLegs.length !== (data.fxLegs?.length ?? 0)) {
    return { ok:false, backup:null, droppedTrades, duplicateIds,
      warnings:[...warnings, '통화별 현금이 중복되거나 현금·환율 기록이 유효하지 않아 복원을 보류했습니다.'] };
  }

  const watchlists: UserVaultBackupV2['watchlists'][number][] = [];
  if (Array.isArray(data.watchlists) && data.watchlists.length > 0) {
    const seenWl = new Set<string>();
    for (const wl of data.watchlists) {
      const id = typeof wl['id'] === 'string' && wl['id'].trim() ? wl['id'].trim().slice(0, 64) : `wl-${watchlists.length + 1}`;
      const name = typeof wl['name'] === 'string' && wl['name'].trim() ? wl['name'].trim().slice(0, 80) : '관심 종목';
      if (seenWl.has(id)) continue;
      seenWl.add(id);
      const rawTickers = Array.isArray(wl['tickers']) ? wl['tickers'] : Array.isArray(wl['symbols']) ? wl['symbols'] : [];
      const symbols = [
        ...new Set(
          rawTickers
            .map((t) => (typeof t === 'string' ? t : t && typeof t === 'object' && typeof (t as Record<string, unknown>)['sym'] === 'string' ? String((t as Record<string, unknown>)['sym']) : ''))
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        ),
      ];
      watchlists.push({
        id,
        name,
        symbols,
        createdAt: exportedAtIso as UserVaultBackupV2['exportedAt'],
        updatedAt: exportedAtIso as UserVaultBackupV2['exportedAt'],
      });
    }
  } else if (Array.isArray(data.watchlist) && data.watchlist.length > 0) {
    watchlists.push({
      id: 'default',
      name: '관심 종목',
      symbols: [...new Set(data.watchlist.map((s) => s.trim().toUpperCase()).filter(Boolean))],
      createdAt: exportedAtIso as UserVaultBackupV2['exportedAt'],
      updatedAt: exportedAtIso as UserVaultBackupV2['exportedAt'],
    });
  }

  if (data.positions && data.positions.length > 0 && rawTrades.length === 0) {
    const openingDay = (asIsoDay(exportedAtIso.slice(0, 10)) ?? '2026-01-01') as IsoDay;
    data.positions.forEach((pos, idx) => {
      const sym = typeof pos['ticker'] === 'string' ? pos['ticker'].trim().toUpperCase() : '';
      const qty = parseFiniteNumber(pos['qty']);
      const cost = parseFiniteNumber(pos['cost']);
      if (sym && qty !== null && qty > 0 && cost !== null && cost > 0) {
        const currRaw = typeof pos['costCurrency'] === 'string' ? pos['costCurrency'] : typeof pos['currency'] === 'string' ? pos['currency'] : undefined;
        const norm = normalizeTrade(
          {
            id: `v1-pos-${idx + 1}-${sym}`,
            date: openingDay,
            symbol: sym,
            side: 'buy',
            qty,
            price: cost,
            fee: 0,
            currency: currRaw,
            reason: 'other',
            note: typeof pos['memo'] === 'string' ? pos['memo'] : typeof pos['note'] === 'string' ? pos['note'] : 'v1 보유 스냅샷에서 이전',
          },
          { fallbackId: `v1-pos-${idx + 1}` },
        );
        if (norm.ok) {
          trades.push(norm.trade);
          return;
        }
      }
      droppedTrades += 1;
      warnings.push(`보유 기록 ${idx+1}의 종목·수량·원가·통화를 확인하세요.`);
    });
    if (trades.length > 0) {
      warnings.push('Migrated v1 snapshot positions without trade history into opening-lot buy records.');
    }
  }

  const backup: UserVaultBackupV2 = {
    schemaVersion: 'aio-vault.v2',
    exportedAt: exportedAtIso as UserVaultBackupV2['exportedAt'],
    trades,
    cashBalances,
    fxLegs,
    thesisNotes: [],
    watchlists,
    savedScreens: [],
    rules: normalizeRules(journalObj?.rules ?? tradesObj?.rules ?? data.rules),
  };

  if (!trades.length && !cashBalances.length && !fxLegs.length && !watchlists.some(w => w.symbols.length)) {
    return { ok: false, backup: null, droppedTrades, duplicateIds, warnings: [...warnings, '복원할 기록이 없습니다.'] };
  }
  return { ok: true, backup, droppedTrades, duplicateIds, warnings };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

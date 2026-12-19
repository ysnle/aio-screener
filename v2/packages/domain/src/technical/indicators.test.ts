import { describe, expect, it } from 'vitest';
import { asIsoDay, type OhlcvBar } from '@aio/contracts';
import {
  adrPctOf,
  atrWilder,
  classifyTrend,
  detectVcp,
  emaSeries,
  extensionBand,
  extensionInAdr,
  findSwingLevels,
  maOrder,
  range52Position,
  rsiWilder,
  smaSeries,
} from './indicators';

function makeBar(index: number, close: number, spread = 2, volume = 1000): OhlcvBar {
  const day = String((index % 28) + 1).padStart(2, '0');
  const month = String((Math.floor(index / 28) % 12) + 1).padStart(2, '0');
  const year = 2025 + Math.floor(index / 336);
  return {
    time: asIsoDay(`${year}-${month}-${day}`)!,
    open: close,
    high: close + spread / 2,
    low: Math.max(0.1, close - spread / 2),
    close,
    volume,
  };
}

describe('technical indicators', () => {
  it('propagates nulls strictly in SMA and EMA (never treats null as 0)', () => {
    expect(smaSeries([1, 2, null, 4], 2)).toEqual([null, 1.5, null, null]);
    expect(emaSeries([10, 20, null, 30], 2)).toEqual([null, 15, null, 25]);
  });

  it('returns neutral RSI 50 for a flat series (never 100)', () => {
    const flat = Array.from({ length: 20 }, () => 100);
    expect(rsiWilder(flat, 14)).toBe(50);

    const rising = Array.from({ length: 20 }, (_, i) => 100 + i);
    expect(rsiWilder(rising, 14)).toBe(100);
  });

  it('computes strict moving average order and ADR extension bands', () => {
    expect(maOrder([105, 100, 95, 90])).toBe('up');
    expect(maOrder([90, 95, 100, 105])).toBe('down');
    expect(maOrder([100, 100, 95, 90])).toBe('mixed'); // equal neighbors = mixed
    expect(maOrder([105, null, 95, 90])).toBeNull();

    expect(extensionInAdr(12, 3)).toBe(4);
    expect(extensionBand(1.5)).toBe('near-base');
    expect(extensionBand(3)).toBe('normal');
    expect(extensionBand(4.5)).toBe('extended');
    expect(extensionBand(8)).toBe('stretched');
    expect(extensionBand(-1)).toBe('below');
    expect(extensionBand(null)).toBe('unavailable');
  });

  it('buffers 50d/200d trend classification by ADR and recent 5-session breaks', () => {
    expect(classifyTrend({ vs50: 0.2, vs200: 10, adrPct: 2, ret5d: 0.5 })?.id).toBe('near50');
    expect(classifyTrend({ vs50: 6, vs200: 12, adrPct: 2, ret5d: -5 })?.id).toBe('up-shaken');
    expect(classifyTrend({ vs50: 6, vs200: 12, adrPct: 2, ret5d: 2 })?.id).toBe('up');
    expect(classifyTrend({ vs50: 6, vs200: 2, adrPct: 2, ret5d: 2 })?.phase).toBe('recovery');
    expect(classifyTrend({ vs50: -8, vs200: -2, adrPct: 2, ret5d: -1 })?.phase).toBe('breakdown');
  });

  it('computes ATR, ADR, 52W range fullYear flag, swing levels, and VCP safely', () => {
    const shortBars = Array.from({ length: 40 }, (_, i) => makeBar(i, 100 + i * 0.2));
    expect(atrWilder(shortBars, 14)).toBeGreaterThan(0);
    expect(adrPctOf(shortBars, 20)).toBeGreaterThan(0);
    expect(range52Position(shortBars)?.fullYear).toBe(false);
    expect(detectVcp(shortBars)).toBeNull(); // < 60 bars

    const yearBars = Array.from({ length: 260 }, (_, i) => makeBar(i, 50 + i * 0.4 + Math.sin(i / 4) * 5));
    expect(range52Position(yearBars)?.fullYear).toBe(true);
    const swings = findSwingLevels(yearBars, 3);
    expect(swings.highs.length).toBeGreaterThan(0);
    expect(swings.lows.length).toBeGreaterThan(0);
    const vcp = detectVcp(yearBars);
    expect(vcp).not.toBeNull();
  });
});

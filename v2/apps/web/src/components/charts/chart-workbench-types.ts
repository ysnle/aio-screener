import type { IsoDay, ObservationFact } from '@aio/contracts';

export type ChartRangeKey = '3M' | '6M' | '1Y' | '3Y' | '5Y' | 'MAX';
export type ChannelToolMode = 'none' | 'auto' | '3M' | '6M' | '1Y';
export type MaPeriod = 5 | 10 | 20 | 50 | 100 | 150 | 200;

export const ALL_MA_PERIODS: readonly MaPeriod[] = [5, 10, 20, 50, 100, 150, 200];
export const DEFAULT_MA_PERIODS: readonly MaPeriod[] = [20, 50, 200];
export const SHORT_MA_PERIODS: readonly MaPeriod[] = [5, 10, 20];
export const LONG_MA_PERIODS: readonly MaPeriod[] = [50, 150, 200];

export const MA_COLORS: Readonly<Record<MaPeriod, string>> = {
  5: '#eab308',
  10: '#f97316',
  20: '#2563eb',
  50: '#c2610c',
  100: '#0ea5e9',
  150: '#ec4899',
  200: '#7c3aed',
};

export interface ChartHoverReadout {
  readonly time: IsoDay;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number;
  readonly changePct: number | null;
  readonly rsi: number | null;
  readonly maValues: Partial<Record<MaPeriod, number>>;
}

export interface ChartAiContextPayload {
  readonly prompt: string;
  readonly extraFacts: readonly ObservationFact[];
  readonly extraContext: string;
}

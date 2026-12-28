import { describe, expect, it } from 'vitest';
import { asIsoDay, SNAPSHOT_SCHEMA_VERSION, type ColumnarHistory } from '@aio/contracts';
import { classifyMarketRegime } from '@aio/domain';
import { buildDailyBriefFacts, buildDeterministicSynthesis } from '../batch-ai';
import { buildCheckpoints } from './market-pulse-builder';
import { buildMarketRegimeContext } from './regime-inputs-builder';

const session = asIsoDay('2026-12-24')!;
const history: ColumnarHistory = {
  schemaVersion: SNAPSHOT_SCHEMA_VERSION, asOf: session,
  dates: [asIsoDay('2026-12-23')!, session], meta: {},
  series: { vix: [14, null], breadth50: [65, null], advanceRatio: [0.7, null] },
};
const input = {
  asOf: session,
  trend: { spxClose: null, sma50: null, sma200: null },
  breadth: { pctAbove50: 51 },
  volatility: { vix: 23, vix3m: 20 },
  credit: { asOf: session, hyOasBp: 310, hyDelta5dBp: 8, hyDelta20dBp: 2 },
  rates: { us10yDelta20dBp: null },
  leadership: { semisVsRsp5dPp: 2, advanceRatio: 0.3, distributionDays: 8 },
};
describe('market evidence from close through explanation', () => {
  it('keeps a percentage-point comparison in the same unit as its boundary', () => {
    const axis = classifyMarketRegime(input).axes.find(a => a.axis === 'leadership')!;
    expect(axis.state).toBe('neutral');
    expect(axis.unit).toBe('pp');
    expect(axis.threshold! - axis.value!).toBeCloseTo(axis.distanceToFlip!);
  });
  it('does not relabel a ratio as spot VIX or a five-session change as the spread level', () => {
    const marketRegime = classifyMarketRegime(input);
    const facts = buildDailyBriefFacts({ session, marketRegime, indexCards: [] });
    expect(facts.find(f => f.id === 'regime:volatility')?.label).toContain('VIX / VIX3M');
    expect(facts.find(f => f.id === 'regime:credit')?.label).toContain('5거래일 변화');
    const draft = buildDeterministicSynthesis({ session, marketRegime, facts, indexCards: [], generatedAt: '2026-12-24T21:00:00Z' });
    expect(draft.rejectedReasons).toEqual([]);
    expect(draft.status).toBe('verified');
    expect(draft.regimeNarrative).toContain('3개월 변동성 지수 대비 VIX 1.15');
    expect(draft.regimeNarrative).toContain('5거래일 변화 8bp');
    expect(draft.regimeNarrative).not.toContain('신용 스프레드 8bp');
    expect(draft.regimeNarrative).not.toContain(', VIX 1.15');
  });
  it('rejects future macro observations and never dates older equity inputs as this close', () => {
    const result = buildMarketRegimeContext({
      history, usSession: session, macroObj: {},
      v1MacroHistory: { series: {
        hyOas: { observations: [['2026-12-23', 3.1], ['2026-12-28', 6]] },
        dgs10: { observations: [['2026-12-23', 4.1], ['2026-12-28', 5.2]] },
      } },
    });
    expect(result.hyOasBp).toBe(310);
    expect(result.dgs10Latest?.date).toBe('2026-12-23');
    for (const id of ['volatility', 'breadth', 'leadership']) {
      expect(result.marketRegime.axes.find(a => a.axis === id)?.state).toBe('unknown');
    }
  });
});

it('keeps absent evidence out of passes, warnings and causal claims', () => {
  const rows = buildCheckpoints({
    session, history, calendarAhead: [],
    rallyTracking: { phase: 'confirmed', phaseLabel: '반등 확인', distributionDays: null,
      lastFtdDate: session, baseLowDate: session, asOf: session, summary: '', rallyDay: 5 },
    breadth: { indices: [] } as unknown as Parameters<typeof buildCheckpoints>[0]['breadth'],
    crossAsset: {} as Parameters<typeof buildCheckpoints>[0]['crossAsset'],
  });
  for (const id of ['cp-ftd', 'cp-dxy', 'cp-vix', 'cp-wti', 'cp-us10y', 'cp-event']) {
    expect(rows.find(r => r.id === id)?.status, id).toBe('missing');
  }
});

it('skips a US holiday observation when measuring five sessions of credit change', () => {
  const result = buildMarketRegimeContext({
    history, usSession: asIsoDay('2026-06-24')!, macroObj: {},
    v1MacroHistory: { series: { hyOas: { observations: [
      ...['05-26','05-27','05-28','05-29','06-01','06-02','06-03','06-04','06-05',
        '06-08','06-09','06-10','06-11','06-12','06-15'].map(d => ['2026-' + d, 2.70] as const),
      ['2026-06-16', 2.71], ['2026-06-17', 2.63], ['2026-06-18', 2.66],
      ['2026-06-19', 2.66], ['2026-06-22', 2.7], ['2026-06-23', 2.74], ['2026-06-24', 2.76],
    ] } } },
  });
  expect(result.marketRegime.axes.find(a => a.axis === 'credit')?.state).toBe('favorable');
});

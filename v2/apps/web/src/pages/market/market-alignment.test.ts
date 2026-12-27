import { describe, expect, it } from 'vitest';
import type { AxisAssessment, IsoDay } from '@aio/contracts';
import { computeTrendMacroAlignment } from './market-alignment';

const AS_OF = '2026-12-24' as IsoDay;

function makeAxis(axis: AxisAssessment['axis'], state: AxisAssessment['state']): AxisAssessment {
  return {
    axis,
    state,
    label: state === 'favorable' ? '양호' : state === 'burden' ? '부담' : state === 'neutral' ? '중립' : '없음',
    value: 50,
    unit: 'pct',
    threshold: 50,
    distanceToFlip: 0,
    decidedBy: 'test',
    asOf: AS_OF,
  };
}

describe('computeTrendMacroAlignment', () => {
  it('withholds a verdict without both groups', () => {
    expect(computeTrendMacroAlignment([]).kind).toBe('insufficient');
    expect(computeTrendMacroAlignment([makeAxis('credit', 'burden')]).kind).toBe('insufficient');
  });

  it('identifies aligned favorable when both price and macro groups are healthy', () => {
    const res = computeTrendMacroAlignment([
      makeAxis('trend', 'favorable'),
      makeAxis('breadth', 'favorable'),
      makeAxis('leadership', 'neutral'),
      makeAxis('rates', 'favorable'),
      makeAxis('credit', 'favorable'),
      makeAxis('volatility', 'neutral'),
    ]);
    expect(res.kind).toBe('aligned_favorable');
    expect(res.tone).toBe('good');
  });

  it('flags inflection caution when price holds up while macro axes carry burden', () => {
    const res = computeTrendMacroAlignment([
      makeAxis('trend', 'favorable'),
      makeAxis('breadth', 'favorable'),
      makeAxis('leadership', 'favorable'),
      makeAxis('rates', 'burden'),
      makeAxis('credit', 'neutral'),
      makeAxis('volatility', 'favorable'),
    ]);
    expect(res.kind).toBe('price_ahead_macro_burden');
    expect(res.tone).toBe('warn');
  });

  it('flags lagging price when macro axes are calm while price axes are burdened', () => {
    const res = computeTrendMacroAlignment([
      makeAxis('trend', 'burden'),
      makeAxis('breadth', 'burden'),
      makeAxis('leadership', 'neutral'),
      makeAxis('rates', 'favorable'),
      makeAxis('credit', 'favorable'),
      makeAxis('volatility', 'favorable'),
    ]);
    expect(res.kind).toBe('macro_calm_price_lagging');
    expect(res.tone).toBe('warn');
  });
});

import { it, expect } from 'vitest';
import { asIsoDay, type ColumnarHistory } from '@aio/contracts';
import { payrollWindows } from './use-market-metrics';

it('holds a carried previous average when its comparison month is older', () => {
  const now = asIsoDay('2026-11-01')!, prev = asIsoDay('2026-10-01')!;
  const point = (asOf: typeof now) => ({unit:'unknown' as const, label:'payrolls', source:'fixture',frequency:'monthly' as const,asOf});
  const sample: ColumnarHistory = {
    schemaVersion:'v2.0',asOf:asIsoDay('2026-11-02')!,dates:[prev,asIsoDay('2026-11-02')!],
    series:{payroll3m:[50,60],payrollPrior3m:[90,90]},
    meta:{payroll3m:point(now),payrollPrior3m:point(prev)},
  };
  expect(payrollWindows(sample)).toEqual({payroll3mAvgK:60,payrollPrior3mAvgK:null});
  expect(payrollWindows({...sample,meta:{...sample.meta,payrollPrior3m:point(now)}}))
    .toEqual({payroll3mAvgK:60,payrollPrior3mAvgK:90});
});

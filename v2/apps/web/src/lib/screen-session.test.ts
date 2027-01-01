import { expect, it } from 'vitest';
import { rankingIdentity } from './screen-session';

it('compares only identical rank inputs for the selected market', () => {
  const base = { modelVersion:'v1', snapshotId:'a' };
  const key = (us: ('value'|'quality')[]) => rankingIdentity({...base,activeFactors:{US:us,KR:[]}},'US');
  expect(key(['value','quality'])).toBe(key(['quality','value']));
  expect(key(['value','quality'])).not.toBe(key(['quality']));
  expect(rankingIdentity(base,'US')).not.toBe(rankingIdentity({...base,snapshotId:'b'},'US'));
});

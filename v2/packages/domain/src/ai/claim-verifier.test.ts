import { describe, expect, it } from 'vitest';
import { asIsoDay, ok, type ObservationFact } from '@aio/contracts';
import { verifyAiProse } from './claim-verifier';

const d = asIsoDay('2026-12-18')!;

const SAMPLE_FACTS: readonly ObservationFact[] = [
  { id: 'spx-close', label: 'S&P 500 종가', observation: ok(7301.33, { asOf: d, unit: 'index' }) },
  { id: 'spx-1d', label: 'S&P 500 일간 등락', observation: ok(-1.25, { asOf: d, unit: 'pct' }) },
  { id: 'hy-oas', label: 'HY OAS', observation: ok(420, { asOf: d, unit: 'bp' }) },
  { id: 'nvda-pe', label: 'NVDA PER', symbol: 'NVDA', observation: ok(35.2, { asOf: d, unit: 'multiple' }) },
  { id: 'nvda-price', label: 'NVDA 종가', symbol: 'NVDA', observation: ok(185.5, { asOf: d, unit: 'usd' }) },
  {
    id: 'hist-rally',
    label: '과거 21거래일 상승 비율',
    observation: ok(66, { asOf: d, unit: 'pct' }),
    isHistoricalRate: true,
    sampleSize: 45,
    baseRatePct: 62,
  },
  {
    id: 'tiny-sample',
    label: '소표본 비율',
    observation: ok(80, { asOf: d, unit: 'pct' }),
    isHistoricalRate: true,
    sampleSize: 6,
    baseRatePct: 62,
  },
];

describe('verifyAiProse (Invariants 1, 3, 4, 5)', () => {
  it('passes clean prose grounded strictly in cited Observation facts', () => {
    const prose = '2026-12-18 기준 S&P 500은 7,301.33(-1.25%)로 마감했고, 하이일드 스프레드는 420bp입니다. NVDA는 $185.50(35.2배) 수준입니다.';
    const res = verifyAiProse(prose, SAMPLE_FACTS);
    expect(res.verified).toBe(true);
    expect(res.rejectedIssues).toHaveLength(0);
  });

  it('catches hallucinated numbers including small drifts on index levels', () => {
    const res = verifyAiProse('S&P 500은 7,330.00으로 마감했고 매출은 4.8% 늘었습니다.', SAMPLE_FACTS);
    expect(res.verified).toBe(false);
    expect(res.rejectedIssues.map((i) => i.issue)).toContain('unmatched_number');
    expect(res.rejectedIssues.some((i) => i.claimText === '7,330.00')).toBe(true);
    expect(res.rejectedIssues.some((i) => i.claimText === '4.8%')).toBe(true);
  });

  it('catches unit mismatches and sign flips', () => {
    const unitMismatch = verifyAiProse('하이일드 스프레드는 420%입니다.', SAMPLE_FACTS);
    expect(unitMismatch.verified).toBe(false);
    expect(unitMismatch.rejectedIssues.some((i) => i.issue === 'unit_mismatch')).toBe(true);

    const signFlip = verifyAiProse('S&P 500이 +1.25% 올랐습니다.', SAMPLE_FACTS);
    expect(signFlip.verified).toBe(false);
    expect(signFlip.rejectedIssues.some((i) => i.issue === 'sign_mismatch')).toBe(true);
  });

  it('catches unmatched dates and unverified ticker symbols', () => {
    const res = verifyAiProse('2026-12-10에 TSLA가 급등했습니다.', SAMPLE_FACTS);
    expect(res.verified).toBe(false);
    expect(res.rejectedIssues.some((i) => i.issue === 'unmatched_date' && i.claimText === '2026-12-10')).toBe(true);
    expect(res.rejectedIssues.some((i) => i.issue === 'unmatched_symbol' && i.claimText === 'TSLA')).toBe(true);
  });

  it('blocks forbidden Korean and English trade-order directives', () => {
    const krOrder = verifyAiProse('NVDA 진입가 180달러, 손절가 165달러로 매수하세요.', SAMPLE_FACTS);
    expect(krOrder.verified).toBe(false);
    expect(krOrder.rejectedIssues.some((i) => i.issue === 'trade_order')).toBe(true);

    const enOrder = verifyAiProse('Buy at $180 with a stop loss at $165 and allocate 15% to NVDA.', SAMPLE_FACTS);
    expect(enOrder.verified).toBe(false);
    expect(enOrder.rejectedIssues.filter((i) => i.issue === 'trade_order').length).toBeGreaterThanOrEqual(2);
  });

  it('blocks invented % odds and small-sample rates while allowing verified historical rates (n >= 10)', () => {
    const invented = verifyAiProse('다음 달 상승 확률 72%로 보입니다.', SAMPLE_FACTS);
    expect(invented.verified).toBe(false);
    expect(invented.rejectedIssues.some((i) => i.issue === 'invented_odds')).toBe(true);

    const tiny = verifyAiProse('유사 국면 상승 확률 80%입니다.', SAMPLE_FACTS);
    expect(tiny.verified).toBe(false);
    expect(tiny.rejectedIssues.some((i) => i.issue === 'invented_odds')).toBe(true);

    const verifiedRate = verifyAiProse('과거 유사 사례에서 21거래일 상승 확률 66%였습니다.', SAMPLE_FACTS);
    expect(verifiedRate.verified).toBe(true);
  });

  it('handles KR .KS and dot-class tickers, scale suffixes, unsigned sign flips, and Korean conjugated sizing', () => {
    const extFacts: ObservationFact[] = [
      ...SAMPLE_FACTS,
      { id: 'sec-price', label: '삼성전자 종가', symbol: '005930.KS', observation: ok(58000, { asOf: d, unit: 'krw' }) },
      { id: 'brk-price', label: '버크셔 종가', symbol: 'BRK.B', observation: ok(462.5, { asOf: d, unit: 'usd' }) },
      {
        id: 'no-base-rate',
        label: '기준율 누락 비율',
        observation: ok(68, { asOf: d, unit: 'pct' }),
        isHistoricalRate: true,
        sampleSize: 25,
      },
    ];

    const validKr = verifyAiProse('2026-12-18 기준 005930.KS와 BRK.B는 각각 $462.50 수준입니다.', extFacts);
    expect(validKr.verified).toBe(true);

    // Scale suffix $185.5B must NOT match plain $185.5 price fact!
    const badScale = verifyAiProse('NVDA 매출은 $185.5B입니다.', extFacts);
    expect(badScale.verified).toBe(false);
    expect(badScale.rejectedIssues.some((i) => i.issue === 'unmatched_number')).toBe(true);

    // Unsigned directional sign flip: S&P 500 is -1.25% but prose claims 1.25% 상승
    const unsignedFlip = verifyAiProse('S&P 500은 1.25% 상승했습니다.', extFacts);
    expect(unsignedFlip.verified).toBe(false);
    expect(unsignedFlip.rejectedIssues.some((i) => i.issue === 'sign_mismatch')).toBe(true);

    // Conjugated Korean sizing order blocked; negated disclaimer allowed
    const sizingOrder = verifyAiProse('NVDA 비중을 15%로 늘려 두는 편이 좋습니다.', extFacts);
    expect(sizingOrder.verified).toBe(false);
    expect(sizingOrder.rejectedIssues.some((i) => i.issue === 'trade_order')).toBe(true);

    const negatedDisclaimer = verifyAiProse('현재 구간은 단정적인 매수 시점이 아닙니다.', extFacts);
    expect(negatedDisclaimer.rejectedIssues.some((i) => i.issue === 'trade_order')).toBe(false);

    // Historical rate missing baseRatePct must fail R698
    const missingBaseRate = verifyAiProse('유사 국면 상승 확률 68%입니다.', extFacts);
    expect(missingBaseRate.verified).toBe(false);
    expect(missingBaseRate.rejectedIssues.some((i) => i.issue === 'invented_odds')).toBe(true);
  });
});

it('binds each quoted close to the issuer in the clause', () => {
  const facts = [...SAMPLE_FACTS, { id: 'stock:MSFT:price', symbol: 'MSFT', label: 'MSFT 종가',
    observation: ok(461.84, { asOf: d, unit: 'usd' }) }];
  const daily = { id:'stock:NVDA:ret1d', symbol:'NVDA', label:'등락률', observation:ok(-1.23,{asOf:d,unit:'pct'}) };
  expect(verifyAiProse('NVDA 종가 $185.50 (-1.23%)', [...facts,daily]).verified).toBe(true);
  expect(verifyAiProse('NVDA 종가 $461.84, MSFT 종가 $185.50', facts).verified).toBe(false);
  expect(verifyAiProse('NVDA 종가 $185.50, MSFT 종가 $461.84', facts).verified).toBe(true);
});

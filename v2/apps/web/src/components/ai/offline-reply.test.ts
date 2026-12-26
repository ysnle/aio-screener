import { describe, expect, it } from 'vitest';
import type { DailyBrief, IsoDay, ScreenerStockRow } from '@aio/contracts';
import { buildVerifiedOfflineReply, findMentionedStock } from './offline-reply';

const STOCKS = [
  {
    symbol: 'NVDA',
    name: '엔비디아',
    market: 'US',
    asOf: '2026-12-24' as IsoDay,
    price: 141.83,
    ret1d: 0.72,
    ret1w: 2.1,
    ret1m: 5.4,
    ret3m: 11.2,
    vs50: 3.5,
    vs200: 18.4,
    rsi: 58,
    pe: 42.1,
    fpe: 31.0,
    opMargin: 62.3,
    rankPercentile: 94,
    sector: 'Technology',
    cautionFlags: [],
  },
] as unknown as ScreenerStockRow[];

const BRIEF = {
  session: '2026-12-24' as IsoDay,
  marketRegime: {
    verdict: '중립',
    counts: { favorable: 1, neutral: 5, burden: 0, unknown: 0 },
    axes: [{ axis: 'breadth', label: '중립', value: 54.8 }],
  },
  calendarAhead: [
    { date: '2026-12-31', market: 'KR', kind: 'holiday', importance: 'high', title: '한국 증시 휴장', timeKst: null, detail: '연말 휴장' },
  ],
  screenReadings: {},
  marketCommentary: null,
} as unknown as DailyBrief;

describe('offline-reply', () => {
  it('matches stocks by exact ticker word boundary or Korean name', () => {
    expect(findMentionedStock('NVDA 추세 어때?', STOCKS, null)?.symbol).toBe('NVDA');
    expect(findMentionedStock('엔비디아 최근 실적 요약해 줘', STOCKS, null)?.symbol).toBe('NVDA');
    expect(findMentionedStock('코스피 흐름 요약', STOCKS, null)).toBeNull();
  });

  it('returns verified stock snapshot summary when a stock is mentioned with analysis intent', () => {
    const reply = buildVerifiedOfflineReply({
      prompt: 'NVDA 주가 추세 요약해 줘',
      brief: BRIEF,
      stocks: STOCKS,
      activeSymbol: null,
      sectionHint: undefined,
      workspace: 'today',
    });
    expect(reply).not.toBeNull();
    expect(reply!.text).toContain('NVDA 엔비디아');
    expect(reply!.text).toContain('$141.83');
  });

  it('returns calendar summary for schedule queries and null when brief is absent', () => {
    const calReply = buildVerifiedOfflineReply({
      prompt: '다음 주 휴장 일정 알려 줘',
      brief: BRIEF,
      stocks: STOCKS,
      activeSymbol: null,
      sectionHint: undefined,
      workspace: 'today',
    });
    expect(calReply?.text).toContain('한국 증시 휴장');
    expect(
      buildVerifiedOfflineReply({
        prompt: '아무 질문',
        brief: null,
        stocks: STOCKS,
        activeSymbol: null,
        sectionHint: undefined,
        workspace: 'today',
      }),
    ).toBeNull();
  });
});

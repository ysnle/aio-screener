import { buildShareBriefText } from '@/lib/share-brief';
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
  indexCards: [{ symbol: '^GSPC', asOf: '2026-12-24', name: 'S&P 500', close: 7430.93, change1dPct: 0.71, change5dPct: -1.2, change20dPct: null }],
  calendarAhead: [
    { date: '2026-12-31', market: 'KR', kind: 'holiday', importance: 'high', title: '한국 증시 휴장', timeKst: null, detail: '연말 휴장' },
  ],
  screenReadings: {},
  marketCommentary: null,
} as unknown as DailyBrief;

describe('cross-market brief', () => {
  const brief: DailyBrief = {
    ...BRIEF, krSession: '2026-12-28' as IsoDay,
    calendarAhead: [
      { ...BRIEF.calendarAhead[0]!, date: '2026-12-25' as IsoDay, market: 'US', title: '지난 휴장' },
      ...BRIEF.calendarAhead,
    ],
    indexCards: [...BRIEF.indexCards, {
      ...BRIEF.indexCards[0]!, market: 'KR', name: 'KOSPI', symbol: '^KS11', asOf: '2026-12-23' as IsoDay,
    }],
    marketCommentary: { status: 'verified', oneLine: '검증 문장', paragraphs: ['검증 문장'] },
  };
  it('keeps both closing dates and marks an older quote when copied', () => {
    const text = buildShareBriefText(brief, Date.parse('2026-12-24T00:00Z'));
    expect(text).toContain('12/31 한국 증시 휴장');
    expect(buildShareBriefText(brief, Date.parse('2027-01-02T00:00Z'))).not.toContain('한국 증시 휴장');
    expect(text).toContain('미국 2026-12-24 · 한국 2026-12-28');
    expect(text).toContain('KOSPI (2026-12-23 관측)');
    expect(text).not.toContain('지난 휴장');
    expect(buildShareBriefText({ ...brief, krSession: null })).not.toContain('한국 2026-12-24');
  });
  it('keeps both closing dates on the offline market commentary', () => {
    const answer = buildVerifiedOfflineReply({
      prompt: '전체 정리', brief, stocks: STOCKS, workspace: 'today', sectionHint: undefined, activeSymbol: null,
    });
    expect(answer?.datedInText).toBe(true);
    expect(answer?.text).toContain('미국 2026-12-24 · 한국 2026-12-28');
  });
});

describe('offline-reply', () => {
  it('rechecks event deadlines even with the same cached brief', () => {
    const answer = (validUntil: number) => buildVerifiedOfflineReply({
      prompt: '최근 사건', stocks: STOCKS, workspace: 'market', sectionHint: 'news', activeSymbol: null,
      brief: { ...BRIEF, screenReadings: { news: { status: 'verified', text: 'event-text', eventKey: 'evt', validUntil } } },
    })?.text ?? '';
    expect(answer(Date.now() + 60_000)).toContain('event-text');
    expect(answer(1)).not.toContain('event-text');
    expect(answer(1)).toContain('최신 뉴스 해설을 확인할 수 없습니다');
  });
  it('uses the requested index, date and period, and never substitutes a missing change', () => {
    const reply = (prompt: string) => buildVerifiedOfflineReply({
      prompt, brief: BRIEF, stocks: STOCKS, workspace: 'today', sectionHint: undefined, activeSymbol: null,
    })!.text;
    expect(reply('직전 미국장 종가 기준 S&P 500 방향')).toContain('2026-12-24 종가 7,430.93 · 전 거래일 대비 0.71% 상승');
    expect(reply('S&P500 5거래일 수익률')).toContain('1.20% 하락');
    expect(reply('S&P 500 20일 등락')).toContain('변동률 미확인');
    expect(reply('S&P 500 25일 수익률')).not.toContain('1.20%');
    expect(reply('코스피 종가')).toContain('종가 자료가 없습니다');
    expect(reply('코스피 5거래일 수익률')).toContain('종가 자료가 없습니다');
    expect(reply('S&P 500 동일가중(RSP) 5거래일 수익률')).not.toContain('1.20%');
    expect(reply('S&P 500 12월 5일 종가')).not.toContain('1.20%');
    expect(reply('현재 시장 상태')).toContain('시장 폭');
  });
  it('matches stocks by exact ticker word boundary or Korean name', () => {
    expect(findMentionedStock('NVDA 추세 어때?', STOCKS, null)?.symbol).toBe('NVDA');
    expect(findMentionedStock('엔비디아 최근 실적 요약해 줘', STOCKS, null)?.symbol).toBe('NVDA');
    const rows = [['AI', 'C3.ai'], ['RSI','Rush Street'], ['041510.KQ','SM'], ['TSM','TSMC']].map(
      ([symbol, name]) => ({ ...STOCKS[0]!, symbol: symbol!, name: name! }),
    );
    expect(findMentionedStock('TSM의 AI 가치사슬', rows, null)?.symbol).toBe('TSM');
    expect(findMentionedStock('TSMC의 RSI는?', rows, null)?.symbol).toBe('TSM');
    expect(findMentionedStock('대만반도체 실적', rows, null)?.symbol).toBe('TSM');
    expect(findMentionedStock('AI 공급망과 RSI', rows, null)).toBeNull();
    expect(findMentionedStock('비교 $AI(종가)', rows, null)?.symbol).toBe('AI');
    expect(findMentionedStock('$AI 실적', rows, null)?.symbol).toBe('AI');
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
      nowMs: Date.parse('2026-12-26T00:00Z'),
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

it('distinguishes absent checkpoint evidence and labels earlier Treasury observations', () => {
  const common = { threshold: '기준', linkTo: '/market', category: '금리' };
  const reply = buildVerifiedOfflineReply({
    prompt: '오늘 핵심 체크포인트와 반등 지속 조건을 설명해 줘', sectionHint: 'checkpoints',
    stocks: [], workspace: 'market', activeSymbol: null,
    brief: { ...BRIEF, checkpoints: [
      { ...common, id: 'cp-ftd', label: '반등 확인', currentValue: '—', status: 'missing', detail: '자료 부족' },
      { ...common, id: 'cp-us10y', label: '금리', currentValue: '4.8%', status: 'watch', detail: '2026-12-23 관측' },
    ] },
  });
  expect(reply?.text).toContain('[없음] 반등 확인');
  expect(reply?.text).toContain('[경계] 금리');
  expect(reply?.text).toContain('2026-12-23 관측');
});

it('uses the actual FX date and does not manufacture a one-year range', () => {
  const reply = buildVerifiedOfflineReply({
    prompt: '달러 환율', sectionHint: 'fxbond', stocks: [], workspace: 'market', activeSymbol: null,
    brief: { ...BRIEF, globalFxBoard: {
      currencies: [{ id: 'dxy', label: '달러 인덱스', asOf: '2026-12-23' as IsoDay, value: 103.1, decimals: 2,
        range1yPct: null, range1yMin: null, range1yMax: null, isNearExtreme: 'mid',
        chg5dPct: null, chg20dPct: 0, chg60dPct: null, sparkline: [], note: '' }],
      sovereignRates: [], centralBankHeadlines: [], usJpSpreadBp: null, usKrSpreadBp: null, summary: '',
    } },
  });
  expect(reply?.text).not.toContain('undefined');
  expect(reply?.text).toContain('2026-12-23');
  expect(reply?.text).toContain('0.00%');
});

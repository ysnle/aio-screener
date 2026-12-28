import { kstWallClock } from '@aio/domain';
import { calendarDay, upcomingHighlights } from './brief-calendar';
import type { DailyBrief } from '@aio/contracts';
import { formatMarketCloses, formatShortDate } from './format';

export function buildShareBriefText(brief: DailyBrief, now = Date.now()): string {
  const spx = brief.indexCards.find((c) => c.symbol === '^GSPC');
  const ndx = brief.indexCards.find((c) => c.symbol === '^NDX');
  const kospi = brief.indexCards.find((c) => c.symbol === '^KS11');
  const fmtMove = (c: typeof spx) => {
    if (!c) return null;
    const chg = c.change1dPct;
    const sign = chg !== null && chg > 0 ? '+' : '';
    const session = c.market === 'KR' ? brief.krSession : brief.session;
    const observed = c.asOf === session ? '' : ' (' + c.asOf + ' 관측)';
    return `${c.name}${observed} ${c.close.toLocaleString('en-US', { maximumFractionDigits: c.market === 'KR' ? 0 : 1 })} (${chg !== null ? `${sign}${chg.toFixed(2)}%` : '—'})`;
  };

  const lines: string[] = [];
  lines.push(`[AIO 아침 브리핑 · ${formatMarketCloses(brief)}]`);
  lines.push(
    `■ 시장 상태: ${brief.marketRegime.verdict} (양호 ${brief.marketRegime.counts.favorable} · 중립 ${brief.marketRegime.counts.neutral} · 부담 ${brief.marketRegime.counts.burden})`,
  );

  const idxLine = [fmtMove(spx), fmtMove(ndx), fmtMove(kospi)].filter(Boolean).join(' | ');
  if (idxLine) lines.push(`■ 주요 지수: ${idxLine}`);

  const headline =
    (brief.marketCommentary?.status === 'verified' ? brief.marketCommentary.oneLine : null) ??
    (brief.batchAiSynthesis.status === 'verified' ? brief.batchAiSynthesis.headline : null);
  if (headline) lines.push(`■ 한 줄 진단: ${headline}`);

  const picks = (brief.aioPicks ?? []).slice(0, 3);
  if (picks.length > 0) {
    lines.push('■ 이번 주 핵심 소식 (AIO PICK)');
    picks.forEach((p, idx) => {
      lines.push(`  ${idx + 1}. ${p.headline}`);
    });
  }

  const today = kstWallClock(now).date;
  const nextEv = upcomingHighlights(brief.calendarAhead, calendarDay(brief, today))[0];
  if (nextEv) {
    lines.push(`■ 주요 일정: ${formatShortDate(nextEv.date)} ${nextEv.title}${nextEv.timeKst ? ` (${nextEv.timeKst})` : ''}`);
  }

  const shareUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://ysnle.github.io/aio-screener/';
  lines.push(`자세히 보기: ${shareUrl}`);
  return lines.join('\n');
}

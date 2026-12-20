import type { CatalystItem } from '@aio/contracts';
import { nyWallClock, resolveMarketCalendarSession } from '@aio/domain';

// Describe only the timestamp we have. A publication does not date the move in its headline.
export function catalystLabel(item: Pick<CatalystItem, 'publishedAt' | 'timeBasis'>): string {
  const { publishedAt, timeBasis } = item;
  if (!publishedAt || !timeBasis || timeBasis === 'unknown') return '시각 미확정';
  const ms = Date.parse(publishedAt);
  if (!Number.isFinite(ms)) return '시각 미확정';
  const { date, minute } = nyWallClock(ms);
  const clock = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
  const day = resolveMarketCalendarSession('US', date);
  const basis = timeBasis === 'article' ? '기사 발행' : timeBasis === 'sec-acceptance' ? 'SEC 접수' : '원장 기록';
  const stamp = basis + ' ' + date + ' ' + clock + ' 뉴욕';
  if (day.status !== 'open') return stamp + (day.status === 'closed' ? ' · 미국 휴장일' : ' · 거래일 미확정');
  if (clock < day.open) return stamp + ' · 장전';
  if (clock < day.close) return stamp + ' · 정규장 중';
  if (clock === day.close && ms % 60_000 === 0) return stamp + ' · 정규장 마감 시각';
  return stamp + (timeBasis === 'sec-acceptance' ? ' · 장 마감 후 · 당일 종가는 접수 전' : ' · 장 마감 후');
}

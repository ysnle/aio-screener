import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Newspaper,
  Plus,
  Share2,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import type {
  DailyBrief,
  NewsArchiveSnapshot,
  ScreenerStockRow,
  TrendKeywordItem,
} from '@aio/contracts';
import { kstWallClock, realizeFifoTrades } from '@aio/domain';
import { computeDDay, formatFullDate, formatShortDate } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface MorningBriefStripProps {
  readonly brief: DailyBrief;
  readonly newsArchive: NewsArchiveSnapshot | null;
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly screenDiff: {
    readonly name: string;
    readonly passed: number;
    readonly enteredCount: number | null;
    readonly leftCount: number | null;
  } | null;
  readonly onSelectTrendKeyword: (query: string) => void;
  readonly onOpenMyNews: () => void;
}

const US_STARTER_PACK = ['NVDA', 'MSFT', 'AAPL', 'AVGO', 'AMZN'] as const;
const KR_STARTER_PACK = ['005930.KS', '000660.KS', '005380.KS'] as const;

function buildShareBriefText(brief: DailyBrief): string {
  const spx = brief.indexCards.find((c) => c.symbol === '^GSPC');
  const ndx = brief.indexCards.find((c) => c.symbol === '^NDX');
  const kospi = brief.indexCards.find((c) => c.symbol === '^KS11');
  const fmtMove = (c: typeof spx) => {
    if (!c) return null;
    const chg = c.change1dPct;
    const sign = chg !== null && chg > 0 ? '+' : '';
    return `${c.name} ${c.close.toLocaleString('en-US', { maximumFractionDigits: c.market === 'KR' ? 0 : 1 })} (${chg !== null ? `${sign}${chg.toFixed(2)}%` : '—'})`;
  };

  const lines: string[] = [];
  lines.push(`[AIO 아침 브리핑 · ${formatFullDate(brief.session)}]`);
  lines.push(
    `■ 시장 상태: ${brief.marketRegime.verdict} (양호 ${brief.marketRegime.counts.favorable} · 중립 ${brief.marketRegime.counts.neutral} · 부담 ${brief.marketRegime.counts.burden})`,
  );

  const idxLine = [fmtMove(spx), fmtMove(ndx), fmtMove(kospi)].filter(Boolean).join(' | ');
  if (idxLine) lines.push(`■ 주요 지수: ${idxLine}`);

  const headline =
    brief.marketCommentary?.oneLine ?? brief.batchAiSynthesis.headline ?? null;
  if (headline) lines.push(`■ 한 줄 진단: ${headline}`);

  const picks = (brief.aioPicks ?? []).slice(0, 3);
  if (picks.length > 0) {
    lines.push('■ 이번 주 핵심 소식 (AIO PICK)');
    picks.forEach((p, idx) => {
      lines.push(`  ${idx + 1}. ${p.headline}`);
    });
  }

  const nextEv = brief.calendarAhead.find(
    (e) => e.date > brief.session && (e.kind === 'central_bank' || e.kind === 'macro' || e.kind === 'holiday'),
  );
  if (nextEv) {
    lines.push(`■ 다음 주요 일정: ${formatShortDate(nextEv.date)} ${nextEv.title}${nextEv.timeKst ? ` (${nextEv.timeKst})` : ''}`);
  }

  const shareUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://ysnle.github.io/aio-screener/';
  lines.push(`자세히 보기: ${shareUrl}`);
  return lines.join('\n');
}

export function MorningBriefStrip({
  brief,
  newsArchive,
  rowsBySymbol,
  screenDiff,
  onSelectTrendKeyword,
  onOpenMyNews,
}: MorningBriefStripProps) {
  const watchlists = useVaultStore((s) => s.watchlists);
  const trades = useVaultStore((s) => s.trades);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);

  const [trendsExpanded, setTrendsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const trends: readonly TrendKeywordItem[] =
    brief.trendKeywords && brief.trendKeywords.length > 0
      ? brief.trendKeywords
      : (newsArchive?.trendKeywords ?? []);

  const mySymbols = useMemo(() => {
    const set = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) set.add(sym.trim().toUpperCase());
    }
    if (trades.length > 0) {
      const fifo = realizeFifoTrades(trades);
      for (const lot of fifo.open) set.add(lot.symbol.trim().toUpperCase());
    }
    return Array.from(set);
  }, [trades, watchlists]);

  const myPulse = useMemo(() => {
    if (mySymbols.length === 0) return null;
    const rows = mySymbols
      .map((sym) => rowsBySymbol.get(sym))
      .filter((r): r is ScreenerStockRow => Boolean(r));
    let up = 0;
    let down = 0;
    let best: ScreenerStockRow | null = null;
    let worst: ScreenerStockRow | null = null;
    for (const r of rows) {
      if (r.ret1d === null) continue;
      if (r.ret1d > 0) up += 1;
      else if (r.ret1d < 0) down += 1;
      if (!best || (best.ret1d ?? -Infinity) < r.ret1d) best = r;
      if (!worst || (worst.ret1d ?? Infinity) > r.ret1d) worst = r;
    }

    const symSet = new Set(mySymbols);
    const todayKst = kstWallClock(Date.now()).date;
    const floorDay = todayKst >= brief.session ? todayKst : brief.session;
    const nextEarnings = brief.calendarAhead
      .filter((e) => e.kind === 'earnings' && e.symbol && symSet.has(e.symbol.toUpperCase()) && e.date >= floorDay)
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

    const myNewsCount = (newsArchive?.items ?? []).filter((it) =>
      it.symbols.some((s) => symSet.has(s.toUpperCase())),
    ).length;

    return {
      total: mySymbols.length,
      up,
      down,
      best,
      worst,
      nextEarnings,
      nextEarningsDDay: nextEarnings ? computeDDay(nextEarnings.date, floorDay) : null,
      myNewsCount,
    };
  }, [brief.calendarAhead, brief.session, mySymbols, newsArchive?.items, rowsBySymbol]);

  const handleCopyBrief = async () => {
    const text = buildShareBriefText(brief);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const applyStarterPack = (symbols: readonly string[]) => {
    const existing = new Set(mySymbols);
    for (const sym of symbols) {
      if (!existing.has(sym)) toggleWatchSymbol(sym);
    }
  };

  const maxTrendCount = trends[0]?.count ?? 1;

  return (
    <section
      className="aio-card overflow-hidden p-3.5 sm:p-4"
      aria-label="아침 30초 브리핑 및 주간 화두"
    >
      {/* Top Row: Weekly Trend Context Strip + 1-Click Share Copy */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent)]">
            <Flame className="h-3 w-3" aria-hidden="true" />
            최근 7일 화두
          </span>
          {trends.slice(0, 5).map((t) => (
            <button
              key={t.keyword}
              type="button"
              onClick={() => onSelectTrendKeyword(t.query)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <span className="tabular font-mono text-[10.5px] font-bold text-[var(--accent)]">{t.rank}</span>
              <span>{t.keyword}</span>
              <span className="tabular text-[10.5px] text-[var(--text-muted)]">{t.count}</span>
            </button>
          ))}
          {trends.length > 5 ? (
            <button
              type="button"
              onClick={() => setTrendsExpanded((v) => !v)}
              aria-expanded={trendsExpanded}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-[var(--radius-pill)] border border-transparent bg-transparent px-2 py-0.5 text-[11.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              전체 {trends.length}개
              {trendsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void handleCopyBrief()}
          className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 text-[11.5px] font-semibold transition-colors ${
            copied
              ? 'border-[var(--status-good-border)] bg-[var(--status-good-bg)] text-[var(--status-good)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
          }`}
          title="카카오톡·텔레그램에 붙여넣기 좋은 아침 브리핑 텍스트를 복사합니다"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
          <span>{copied ? '요약 복사됨' : '아침 요약 복사'}</span>
        </button>
      </div>

      {/* Expandable Top-10 Trend Context Matrix */}
      {trendsExpanded && trends.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 border-b border-[var(--border-subtle)] py-3 sm:grid-cols-2">
          {trends.map((t) => {
            const pct = Math.max(8, Math.round((t.count / maxTrendCount) * 100));
            return (
              <div
                key={t.keyword}
                className="flex items-center justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectTrendKeyword(t.query)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left"
                >
                  <span className="tabular w-4 shrink-0 font-mono text-[11px] font-bold text-[var(--accent)]">
                    {t.rank}
                  </span>
                  <span className="w-[104px] shrink-0 truncate text-[12px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]">
                    {t.keyword}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]/75"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="tabular w-8 shrink-0 text-right font-mono text-[11px] text-[var(--text-muted)]">
                    {t.count}건
                  </span>
                </button>
                {t.linkedSymbols.length > 0 ? (
                  <div className="hidden shrink-0 items-center gap-1 md:flex">
                    {t.linkedSymbols.slice(0, 2).map((sym) => (
                      <Link
                        key={sym}
                        to={`/stock/${encodeURIComponent(sym)}`}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                      >
                        {sym.replace('.KS', '')}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Bottom Row: Personalized 30-Second Morning Check */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 text-[12px]">
        {myPulse ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Star className="h-3.5 w-3.5 fill-[var(--status-warn)] text-[var(--status-warn)]" aria-hidden="true" />
              내 종목 {myPulse.total}개
              <span className="tabular font-normal text-[var(--text-secondary)]">
                (상승 <strong className="text-dir-up">{myPulse.up}</strong> · 하락{' '}
                <strong className="text-dir-down">{myPulse.down}</strong>)
              </span>
            </span>

            {myPulse.best && myPulse.best.ret1d !== null ? (
              <Link
                to={`/stock/${encodeURIComponent(myPulse.best.symbol)}`}
                className="inline-flex items-center gap-1 text-[var(--text-secondary)] no-underline hover:text-[var(--accent)]"
              >
                <span>최강</span>
                <strong className="font-mono text-[var(--text-primary)]">{myPulse.best.symbol}</strong>
                <SignedPctText value={myPulse.best.ret1d} className="text-[11.5px] font-semibold" />
              </Link>
            ) : null}

            {myPulse.worst && myPulse.worst.symbol !== myPulse.best?.symbol && myPulse.worst.ret1d !== null ? (
              <Link
                to={`/stock/${encodeURIComponent(myPulse.worst.symbol)}`}
                className="inline-flex items-center gap-1 text-[var(--text-secondary)] no-underline hover:text-[var(--accent)]"
              >
                <span>최약</span>
                <strong className="font-mono text-[var(--text-primary)]">{myPulse.worst.symbol}</strong>
                <SignedPctText value={myPulse.worst.ret1d} className="text-[11.5px] font-semibold" />
              </Link>
            ) : null}

            {myPulse.myNewsCount > 0 ? (
              <button
                type="button"
                onClick={onOpenMyNews}
                className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--accent)] hover:underline"
              >
                <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                관련 7일 뉴스 {myPulse.myNewsCount}건 →
              </button>
            ) : null}

            {myPulse.nextEarnings ? (
              <Link
                to={`/stock/${encodeURIComponent(myPulse.nextEarnings.symbol ?? '')}`}
                className="inline-flex items-center gap-1 text-[var(--text-secondary)] no-underline hover:text-[var(--accent)]"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[var(--status-warn)]" aria-hidden="true" />
                <span>
                  다음 실적 <strong className="font-mono text-[var(--text-primary)]">{myPulse.nextEarnings.symbol}</strong>{' '}
                  <StatusBadge tone="warn" className="px-1.5 py-0 text-[10px]">
                    {myPulse.nextEarningsDDay}
                  </StatusBadge>
                </span>
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Star className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              내 아침 30초 브리핑
            </span>
            <span className="text-[11.5px]">관심 종목을 담아두면 매일 간밤 등락·관련 뉴스·실적 D-Day를 여기에 모아드립니다.</span>
            <button
              type="button"
              onClick={() => applyStarterPack(US_STARTER_PACK)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3 w-3" />
              미국 빅테크 5 담기
            </button>
            <button
              type="button"
              onClick={() => applyStarterPack(KR_STARTER_PACK)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3 w-3" />
              한국 대표 3 담기
            </button>
          </div>
        )}

        {screenDiff ? (
          <Link
            to="/screener?diff=entered"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-0.5 text-[11.5px] text-[var(--text-secondary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <SlidersHorizontal className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            <span className="font-medium text-[var(--text-primary)]">{screenDiff.name}</span>
            <span className="tabular">
              통과 <strong>{screenDiff.passed}</strong>
              {screenDiff.enteredCount !== null ? ` · 신규 +${screenDiff.enteredCount}` : ''}
              {screenDiff.leftCount !== null ? ` · 이탈 -${screenDiff.leftCount}` : ''}
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}

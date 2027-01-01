import { calendarDay, upcomingHighlights } from '@/lib/brief-calendar';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, ChevronRight, NotebookPen, SlidersHorizontal } from 'lucide-react';
import { kstWallClock } from '@aio/domain';
import type { DailyBrief } from '@aio/contracts';
import { formatShortDate, formatNumber } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { SignedPctText, StatusBadge, verdictToTone } from './StatusBadge';
import { SparklineSvg } from './charts/SparklineSvg';
import '@/styles/briefing.css';

const periods = [
  ['change1dPct', '1일'], ['change5dPct', '5일'], ['change20dPct', '20일'], ['pctFrom52wHigh', '52주 고점 대비'],
] as const;
const benchmarks = ['^GSPC', '^NDX', '^SOX', '^RUT', '^KS11', '^KQ11'] as const;

function jump(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ block: 'start' });
}

function BenchmarkComparison({ brief }: { brief: DailyBrief }) {
  const [params, setParams] = useSearchParams();
  const [field, label] = periods.find(([key]) => params.get('horizon') === key) ?? periods[0];
  const series = benchmarks.map(symbol => brief.indexCards.find(c => c.symbol === symbol));
  const limit = Math.max(0, ...series.map(card => Math.abs(card?.[field] ?? 0)));
  const date = (session: string | null | undefined) => session ? formatShortDate(session) + ' 종가' : '종가 없음';
  return (
    <section className="bench" aria-label="주요 글로벌 지수">
      <div className="bench-heading">
        <h3>지수 비교</h3>
        <div role="group" aria-label="지수 등락 기준">
          {periods.map(([key, title]) => (
            <button type="button" key={key} aria-pressed={key === field} onClick={() => {
              const next = new URLSearchParams(params);
              if (key === periods[0][0]) next.delete('horizon');
              else next.set('horizon', key);
              setParams(next, { replace: true });
            }}>{title}</button>
          ))}
        </div>
      </div>
      <div className="bench-head bench-grid" aria-live="polite">
        <span>지수</span><span>종가</span><span className="bench-path">20일 추이</span>
        <span className="bench-scale"><span>−</span>0<span>+</span></span>
        <span>{field === 'pctFrom52wHigh' ? '고점 대비' : label + ' 등락'}</span>
      </div>
      {series.map((card, i) => {
        const symbol = benchmarks[i]!;
        const kr = i >= 4;
        const change = card?.[field] ?? null;
        const positive = change !== null && change > 0;
        const width = limit > 0 && change !== null ? Math.abs(change) * 50 / limit : 0;
        const live = kr && card ? brief.liveSessionPulse?.quotes.find(q => q.id === symbol && q.asOf > card.asOf) : null;
        return (
          <Link key={symbol} to={'/market?tab=indices&index=' + encodeURIComponent(symbol)} className="bench-line" title="지수 차트 보기">
            <div className="bench-grid">
              <strong>{card?.name ?? symbol}</strong>
              <span className="tabular">{card ? formatNumber(card.close, 2) : '없음'}</span>
              <span className="bench-path"><SparklineSvg values={card?.sparkline ?? []} width={66} height={26} baseline="first" trendValue={card?.change20dPct ?? null} /></span>
              <span className="bench-track" aria-hidden="true">
                {change !== null && <i style={{ width: width + '%', [positive ? 'left' : 'right']: '50%', background: positive ? 'var(--dir-up)' : 'var(--dir-down)' }} />}
              </span>
              {change === null ? <span>없음</span> : <SignedPctText value={change} decimals={2} className="font-semibold" />}
            </div>
            {card && card.asOf !== (kr ? brief.krSession : brief.session) && <small>기준일 다름 · {date(card.asOf)}</small>}
            {live && <small>한국 {formatShortDate(live.asOf)} {live.statusLabel} · {formatNumber(live.value, 2)} <SignedPctText value={live.changePct} /></small>}
          </Link>
        );
      })}
      <div className="bench-dates">미국 {date(brief.session)} · 한국 {date(brief.krSession)}</div>
    </section>
  );
}

interface LeadProps {
  brief: DailyBrief;
  headline: string;
  reason: string;
  now: number;
  screen: { name: string; count: number | null; path: string } | null;
}

export function BriefingLead({ brief, headline, reason, now, screen }: LeadProps) {
  const setPreview = useVaultStore(s => s.setExamplePreview);
  const notes = useVaultStore(s => s.thesisNotes);
  const today = kstWallClock(now).date;
  const pending = notes.filter(n => n.status === 'active' && n.nextCheckDate && n.nextCheckDate <= today);
  const upcoming = upcomingHighlights(brief.calendarAhead, calendarDay(brief, today))[0];
  const { verdict } = brief.marketRegime;
  return (
    <div className="aio-card briefing-lead">
      <div className="briefing-overview">
        <section className="briefing-story" data-public-analysis="">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={verdictToTone(verdict)}>시장 상태 · {verdict}</StatusBadge>
            <span className="text-xs text-[var(--text-muted)]">미국 {formatShortDate(brief.session)} 마감</span>
          </div>
          <h2>{headline}</h2>
          <p>{reason}</p>
          <div className="briefing-links">
            <Link to="/market">판단 근거 <ArrowRight size={15} aria-hidden="true" /></Link>
            <button type="button" onClick={() => jump('brief-news')}>주요 보도</button>
            <Link to="/market?tab=sentiment">시장 심리</Link>
          </div>
        </section>
        <BenchmarkComparison brief={brief} />
      </div>
      <nav aria-label="브리핑에서 이어보기" className="briefing-next">
        <button type="button" onClick={() => jump('brief-calendar')}>
          <CalendarDays aria-hidden="true" />
          <span>주요 일정<strong>{upcoming ? formatShortDate(upcoming.date) + '　' + upcoming.title : '주간 달력 보기'}</strong></span>
          <ChevronRight aria-hidden="true" />
        </button>
        <Link to={screen?.path ?? '/screener'}>
          <SlidersHorizontal aria-hidden="true" />
          <span>스크리너<strong>{screen ? screen.name + ' · ' + (screen.count === null ? '판정 보류' : screen.count + '종목 통과') : '조건별 종목 찾기'}</strong></span>
          <ChevronRight aria-hidden="true" />
        </Link>
        <Link to="/portfolio?tab=theses" onClick={() => setPreview(false)}>
          <NotebookPen aria-hidden="true" />
          <span>내 투자 기록<strong>{pending.length ? '점검일이 된 논지 ' + pending.length + '건' : notes.length ? '저장한 논지 ' + notes.length + '건' : '관심 종목과 투자 이유'}</strong></span>
          <ChevronRight aria-hidden="true" />
        </Link>
      </nav>
    </div>
  );
}

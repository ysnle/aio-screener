import { useEffect, useState } from 'react';
import { adaptQuotes, quoteEndpoint, readQuotes, resolveFastQuotesEndpoint } from '../data/fast-quotes';

const explicitEndpoint = quoteEndpoint(import.meta.env.VITE_QUOTES_WORKER_URL);
const labels = new Map([
  ['^GSPC', 'S&P 500'],
  ['^IXIC', '나스닥 종합'],
  ['^VIX', 'VIX'],
  ['^KS11', '코스피'],
  ['^KQ11', '코스닥'],
  ['KRW=X', '달러당 원화'],
]);
const clock = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

// Keep only the validated snapshot in this tab. Re-grade it against the clock on return.
let last: { raw: unknown; next: number } | undefined;
export function QuoteStrip() {
  const [endpoint, setEndpoint] = useState<string | null>(explicitEndpoint);
  const [rows, setRows] = useState<ReturnType<typeof adaptQuotes> | null>();

  useEffect(() => {
    if (explicitEndpoint) return;
    let alive = true;
    void resolveFastQuotesEndpoint().then((url) => {
      if (alive && url) setEndpoint(url);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!endpoint) return;
    let disposed = false;
    let pending = false;
    async function load(url: string) {
      if (disposed || pending || document.hidden) return;
      if (last && Date.now() < last.next) {
        try { setRows(adaptQuotes(last.raw, Date.now())); } catch { setRows(null); }
        return;
      }
      setRows(undefined);
      const next = Date.now() + 300_000;
      pending = true;
      try {
        const raw = await readQuotes(url);
        if (disposed) return;
        const parsed = adaptQuotes(raw, Date.now());
        last = { raw, next };
        setRows(parsed);
      } catch {
        if (disposed) return;
        last = { raw: null, next };
        setRows(null);
      } finally {
        pending = false;
      }
    }
    const refresh = () => { void load(endpoint); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    refresh();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      disposed = true;
    };
  }, [endpoint]);
  if (!endpoint) return null;
  const visible = rows?.filter(q => labels.has(q.id));
  return (
    <section aria-label="주요 시세" className="mb-4 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div className="mb-2 text-xs text-[var(--text-secondary)]">주요 실시간·지연 시세 · Yahoo Finance · 한국 시간 · 종가 판정에 미반영</div>
      {visible && !visible.some(q => q.value !== null) ? (
        <p className="m-0 text-sm text-[var(--text-secondary)]">시세 없음 · 최근 24시간 이내의 유효한 시세가 없어 직전 거래일 종가 기준으로 분석을 표시합니다.</p>
      ) : !visible ? <p className="m-0 text-sm">{rows === null ? '시세 없음 · 기존 종가 자료는 그대로 표시합니다.' : '시세 확인 중'}</p> :
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {visible.map(q => (
            <div key={q.id} className="text-xs">
              {labels.get(q.id)} · {q.status}
              <strong className="block text-base tabular-nums">{q.value?.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) ?? '—'}</strong>
              {q.value !== null && q.observedAt && <time dateTime={q.observedAt}>{clock.format(Date.parse(q.observedAt))}</time>}
            </div>
          ))}
        </div>}
    </section>
  );
}

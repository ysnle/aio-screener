import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { StockDossier } from '@aio/contracts';

type Research = NonNullable<StockDossier['research']>;
const groups = [['suppliers', '구매·조달'], ['buyers', '판매·수요'], ['partners', '협업·의존'], ['rivals', '경쟁 시장']] as const;
const button = 'cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-[13px] hover:border-[var(--accent)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-bold aria-pressed:text-[var(--accent)]';

export function BusinessLinks({ notes }: { notes: Research }) {
  const [kind, setKind] = useState('');
  const [symbol, setSymbol] = useState('');
  const options = groups.map(([key, label]) => ({ key, label, rows: notes.links?.filter(r => r.kind === key) ?? [] }))
    .filter(g => g.rows.length);
  const active = options.find(g => g.key === kind) ?? options[0];
  const row = active?.rows.find(r => r.symbol === symbol) ?? active?.rows[0];
  if (!active || !row) return null;
  return (
    <section aria-label="연결 기업 탐색" className="aio-card min-w-0 space-y-3 p-4 text-[14px] leading-relaxed [overflow-wrap:anywhere] sm:p-5">
      <h3 className="m-0 text-[16px] font-bold">사업으로 연결된 기업</h3>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="기업 관계 선택">
        {options.map(g => <button key={g.key} className={button} type="button" aria-pressed={g === active}
          onClick={() => { setKind(g.key); setSymbol(''); }}>{g.label} {g.rows.length}</button>)}
      </div>
      <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto py-1" role="group" aria-label="연결 기업 선택">
        {active.rows.map(r => <button type="button" key={r.symbol} aria-label={r.symbol + ' ' + r.name} aria-pressed={r === row}
          onClick={() => setSymbol(r.symbol)} className={button + ' font-mono'}>{r.symbol.endsWith('.KS') || r.symbol.endsWith('.KQ') ? r.name : r.symbol}</button>)}
      </div>
      <div className="space-y-2 rounded-xl bg-[var(--bg-subtle)] p-3" aria-live="polite">
        <Link className="font-bold text-[var(--accent)]" to={'/stock/' + encodeURIComponent(row.symbol)}>{row.name} 기업 분석 →</Link>
        <p className="m-0 mt-2">{row.context}</p>
        <details className="text-[13px]">
          <summary className="cursor-pointer text-[var(--accent)]">{row.by} 조사 · {row.asOf} 근거 {row.sources.length}건</summary>
          {row.sources.map((source, i) => <a key={i} className="mt-1 block py-1 text-[var(--accent)]" href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>)}
        </details>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-secondary)]">조사 자료에서 함께 언급된 기업입니다. 업종 사례나 보도에 따른 추정도 포함하며 현재 계약이나 개별 거래액을 뜻하지 않습니다.</p>
    </section>
  );
}

import { useState } from 'react';
import type { StockDossier } from '@aio/contracts';

const topics = [
  ['moneyFlow', '수익 구조'], ['moat', '경쟁 우위'], ['design', '설계와 개발'], ['make', '생산 방식'], ['sell', '고객과 판매'],
  ['competition', '경쟁 구도'], ['strategy', '성장 전략'], ['governance', '경영과 주주환원'],
  ['bull', '낙관론'], ['bear', '반론'],
] as const;
const financialTopics = [['earnings', '실적의 배경'], ['useOfCash', '자본 배분']] as const;

export function CompanyResearch({ dossier, financial = false }: { dossier: StockDossier; financial?: boolean }) {
  const [selected, select] = useState('');
  const notes = dossier.research;
  if (!notes) return null;
  const options = (financial ? financialTopics : topics).filter(([key]) => notes.sections.some((s) => s.key === key));
  const active = options.find(([key]) => key === selected) ?? options[0];
  const section = notes.sections.find((s) => s.key === active?.[0]);
  if (!active || !section) return null;

  return (
    <section className="aio-card min-w-0 space-y-3 p-4 sm:p-5" aria-label={financial ? '실적 해설' : '기업 리서치'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-bold">{financial ? '실적과 현금 사용' : '기업을 보는 관점'}</h3>
        <span className="text-[12px] text-[var(--text-muted)]">{notes.asOf} 조사 당시 해석</span>
      </div>
      {!financial && notes.question && <p className="m-0 text-[15px] font-semibold leading-relaxed text-[var(--accent)]">{notes.question}</p>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="분석 관점 선택">
        {options.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={active[0] === key} onClick={() => select(key)}
            className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-transparent px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:border-[var(--accent)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-bold aria-pressed:text-[var(--accent)]">{label}</button>
        ))}
      </div>
      <div aria-live="polite">
        <p className="m-0 max-w-[78ch] text-[14px] leading-[1.85] [overflow-wrap:anywhere]">{section.text}</p>
        <details className="mt-3 border-t border-[var(--border-subtle)] pt-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
          <summary className="cursor-pointer font-medium text-[var(--accent)]">
            {active[1]} 근거 {section.references.length}건{notes.caveats.length ? ' · 조사 한계와 미확인 항목' : ''}
          </summary>
          <ul className="space-y-1 pl-4">
            {notes.sources.filter((source) => section.references.includes(source.id)).map((source) =>
              <li key={source.id}><a className="text-[var(--accent)] [overflow-wrap:anywhere]" href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a></li>)}
          </ul>
          {notes.caveats.length > 0 && <><strong>기업 조사 전체에 적용되는 유의점</strong>
            <ul className="mb-0 space-y-1 pl-4">{notes.caveats.map((line, i) => <li key={i}>{line}</li>)}</ul></>}
        </details>
      </div>
    </section>
  );
}

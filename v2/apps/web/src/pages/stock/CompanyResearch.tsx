import { useState } from 'react';
import type { StockDossier } from '@aio/contracts';

type Notes = NonNullable<StockDossier['research']>;
type Detail = NonNullable<Notes['details']>[number];
type Topic = { label: string; sections: [string, string][]; groups: [Detail['group'], string][] };

const overview: Topic[] = [
  { label: '수익 구조', sections: [['moneyFlow', '돈을 버는 방식'], ['sell', '고객과 판매']],
    groups: [['payments', '누가 누구에게 무엇을 지불하나'], ['pricing', '가격 결정력과 고객 의존도'], ['customers', '주요 고객과 수요처']] },
  { label: '제품과 경쟁', sections: [['moat', '경쟁 우위'], ['competition', '경쟁 구도'], ['design', '설계와 개발'], ['make', '생산 방식']],
    groups: [['rivals', '시장별 경쟁사와 위치'], ['partners', '조달처와 협력사']] },
  { label: '전략과 경영', sections: [['strategy', '성장 전략'], ['governance', '경영과 주주환원']],
    groups: [['roadmap', '조사 당시 계획과 일정']] },
  { label: '핵심 쟁점', sections: [['bull', '낙관하는 근거'], ['bear', '반대쪽에서 보는 위험']],
    groups: [['drivers', '숫자 뒤의 배경']] },
];
const financialTopics: Topic[] = [
  { label: '실적의 배경', sections: [['earnings', '실적 해석']], groups: [['metrics', '업종 핵심 지표'], ['segments', '사업별 실적과 구성 · 항목별 기준 확인']] },
  { label: '자본 배분', sections: [['useOfCash', '현금을 쓰는 곳']], groups: [] },
  { label: '당시 회사 전망', sections: [], groups: [['guidance', '회사가 제시한 전망 · 확정 실적과 다를 수 있습니다']] },
];

function Sources({ notes, ids }: { notes: Notes; ids: string[] }) {
  return (
    <details className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
      <summary className="w-fit cursor-pointer py-1 font-medium text-[var(--accent)]">근거 {ids.length}건</summary>
      <ul className="my-1 space-y-1 pl-4">
        {notes.sources.filter(s => ids.includes(s.id)).map(s => (
          <li key={s.id}><a className="text-[var(--accent)]" href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>
        ))}
      </ul>
    </details>
  );
}

export function CompanyResearch({ dossier, financial = false }: { dossier: StockDossier; financial?: boolean }) {
  const [selected, select] = useState('');
  const notes = dossier.research;
  if (!notes) return null;
  const options = (financial ? financialTopics : overview).map(topic => ({
    label: topic.label,
    articles: topic.sections.flatMap(([key, title]) => {
      if (key === 'moneyFlow' && notes.sections.some(s => s.key === 'aiChain' && s.insight)) return [];
      const section = notes.sections.find(s => s.key === key);
      return section ? [{ ...section, title }] : [];
    }),
    groups: topic.groups.map(([group, title]) => ({
      group, title, rows: notes.details?.filter(d => d.group === group) ?? [],
    })).filter(g => g.rows.length),
  })).filter(t => t.articles.length || t.groups.length);
  const active = options.find(t => t.label === selected) ?? options[0];
  if (!active) return null;

  return (
    <section className="aio-card min-w-0 space-y-3 p-4 [overflow-wrap:anywhere] sm:p-5" aria-label={financial ? '실적 해설' : '기업 리서치'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[16px] font-bold">{financial ? '실적과 현금 사용' : '기업을 보는 관점'}</h3>
        <span className="text-[12px] text-[var(--text-secondary)]">{notes.asOf} 조사 당시 해석</span>
      </div>
      {!financial && notes.question && <p className="m-0 text-[15px] font-semibold leading-relaxed text-[var(--accent)]">{notes.question}</p>}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 sm:flex" role="group" aria-label="분석 관점 선택">
        {options.map(({ label }) => (
          <button key={label} type="button" aria-pressed={active.label === label} onClick={() => select(label)}
            className="min-h-10 flex-1 cursor-pointer rounded-lg border border-transparent bg-transparent px-1 py-2 text-[13px] text-[var(--text-secondary)] hover:text-[var(--accent)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-bold aria-pressed:text-[var(--accent)]">{label}</button>
        ))}
      </div>
      <div key={active.label} className="space-y-3 text-[14px] leading-[1.8]">
        {active.articles.map(({ key, title, text, references }, i) => {
          const body = <><p className="m-0 max-w-[85ch]">{text}</p><Sources notes={notes} ids={references} /></>;
          return !i || key === 'bear' ? (
            <div key={key}><h4 className="m-0 mb-1 text-[14px]">{title}</h4>{body}</div>
          ) : (
            <details key={key} className="border-t border-[var(--border-subtle)] pt-2">
              <summary className="cursor-pointer py-1 font-semibold">{title}</summary>{body}
            </details>
          );
        })}
        {active.groups.map(({ group, title, rows }, i) => (
          <details key={group} open={!i} className="rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 sm:px-4">
            <summary className="cursor-pointer py-1.5 font-semibold">{title}</summary>
            <ol className="m-0 list-none divide-y divide-[var(--border-subtle)] p-0">
              {rows.map((row, index) => (
                <li key={index} className="py-2">
                  <div className="font-semibold text-[var(--accent)]">{row.label}</div>
                  <div className="max-w-[85ch]">{row.body}</div>
                  {(group !== 'payments' || !rows.every(r => r.references.join() === rows[0]?.references.join())) &&
                    <Sources notes={notes} ids={row.references} />}
                </li>
              ))}
            </ol>
            {group === 'payments' && rows[0] && rows.every(r => r.references.join() === rows[0]?.references.join()) &&
              <Sources notes={notes} ids={rows[0].references} />}
          </details>
        ))}
      </div>
      {notes.caveats.length > 0 && (
        <details className="border-t border-[var(--border-subtle)] pt-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          <summary className="cursor-pointer">조사 한계와 미확인 항목</summary>
          <ul className="mb-0 space-y-1 pl-4">{notes.caveats.map((line, i) => <li key={i}>{line}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

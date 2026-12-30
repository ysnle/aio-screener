import { ArrowRight, Factory, UsersRound, Boxes } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StockDossier } from '@aio/contracts';
import { valueChainLayerKo } from '@/lib/format';
import { issuerGuide } from './issuer-guide';
import { industryLens } from './industry-lens';

const terms = [
  ['파운드리', '반도체 설계 회사의 주문을 받아 칩을 대신 생산하는 사업입니다.'],
  ['웨이퍼', '반도체 회로를 새기는 얇은 원판입니다. 한 장에서 여러 개의 칩이 나옵니다.'],
  ['패키징', '칩을 보호하고 서로 전기적으로 연결해 하나의 제품으로 만드는 과정입니다.'],
  ['데이터센터', '서버와 저장장치, 전력·냉각 시설을 모아 연산을 제공하는 곳입니다.'],
  ['HPC', '고성능 컴퓨팅. AI 외에도 과학 계산 등 대규모 연산이 포함됩니다.'],
  ['HBM', '여러 층으로 쌓아 데이터를 빠르게 주고받는 메모리입니다.'],
  ['ASIC', '특정 작업을 위해 맞춤 설계한 칩입니다.'],
  ['GPU', '여러 연산을 동시에 처리해 그래픽과 AI 계산에 쓰는 칩입니다.'],
  ['EUV', '극자외선으로 웨이퍼에 미세한 회로를 그리는 기술입니다.'],
  ['수율', '생산한 물량 중 품질 기준을 통과한 비율입니다.'],
  ['추론', '훈련된 모델이 새 입력에 답을 내는 과정입니다.'],
  ['ARR', '현재 반복 계약의 연간 환산액입니다.'],
  ['CAPEX', '공장이나 서버 등 장기 자산을 확보하는 데 쓰는 돈입니다.'],
  ['가동률', '생산 능력 중 실제로 사용하고 있는 비율입니다.'],
] as const;

const link = 'text-[var(--accent)] underline-offset-4 hover:underline';

export function ValueChain({ dossier: d, openFinancials }: { dossier: StockDossier; openFinancials: () => void }) {
  const research = d.research;
  const section = research?.sections.find(s => s.key === 'aiChain');
  const insight = section?.insight;
  const sources = research?.sources.filter(s => section?.references.includes(s.id)) ?? [];
  const { upstream, downstream, layer } = d.valueChain;
  const guide = issuerGuide(d);
  const lens = guide ? [d.name, guide.supply, guide.demand, guide.ai, guide.check] as const
    : industryLens(d.profile.sic, d.krIssuer?.industry);
  const specific = insight && sources.length > 0;
  if (!specific && !lens) return null;

  const nodes = specific ? [
    [Boxes, '공급과 선행 조건', upstream],
    [Factory, d.name, [insight.position || section!.text]],
    [UsersRound, layer === 'ai-adopter' ? '활용처와 효과' : '고객과 수요', downstream],
  ] as const : [
    [Boxes, '공급 요인', [lens![1]]],
    [Factory, guide?.name ?? '업종', [guide?.summary ?? lens![0]]],
    [UsersRound, '수요 요인', [lens![2]]],
  ] as const;

  const market = research?.details?.find(r => r.group === 'rivals');
  const business = research?.sections.find(s => s.key === 'moneyFlow');
  const basis = new Set([...(market?.references ?? []), ...(business?.references ?? [])]);
  const visible = nodes.map(([Icon, title, lines], index) => ({ Icon, title, lines, index })).filter(n => n.lines.length);
  const content = [business?.text, market?.label, ...visible.flatMap(n => n.lines), ...(specific ? [insight.exposure, insight.upside, insight.risk] : lens!)].join(' ').toUpperCase();
  const concepts = terms.filter(([term]) => content.includes(term));
  const layout = visible.length === 3 ? 'md:grid-cols-[1fr_1.16fr_1fr]' : visible.length === 2 ? 'md:grid-cols-2' : '';

  return (
    <section className="aio-card min-w-0 p-4 sm:p-5 [overflow-wrap:anywhere]" aria-label="가치사슬과 AI">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="m-0 text-[17px] font-bold">{specific ? '사업 구조와 AI의 영향' : guide ? '사업 구조와 확인할 변수' : lens![0] + ' 업종을 읽는 기준'}</h3>
        <span className="text-[12px] text-[var(--text-secondary)]">
          {specific ? research?.asOf + ' 기업 조사' : guide ? guide.asOf + ' 사업 요약' : (d.krIssuer?.industry ? 'KRX ' + d.krIssuer.asOf : 'SEC 업종 ' + d.profile.sic) + ' · 업종 일반론'}
        </span>
      </header>
      {specific && (market || business) && <div className="mb-4 grid grid-cols-1 gap-4 text-[14px] leading-relaxed md:grid-cols-2 md:gap-6">
        {business && <div><h4 className="m-0 font-semibold text-[var(--accent)]">돈을 버는 방식</h4><p className="m-0 mt-1">{business.text}</p></div>}
        <div>{market && <><h4 className="m-0 font-semibold text-[var(--accent)]">시장 내 위치 · {market.label}</h4>
          <p className="m-0 mt-1">{market.body}</p></>}
          <details className="mt-2 text-[12px] text-[var(--text-secondary)]">
            <summary className="cursor-pointer">사업·시장 근거와 해석 기준</summary>
            시장 내 위치는 조사 당시의 해석입니다. 시장점유율은 표시된 기간과 시장 범위에 한정됩니다.
            {research?.sources.filter(s => basis.has(s.id)).map(s => <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className={'mt-1 block ' + link}>{s.title} ↗</a>)}
          </details>
        </div>
      </div>}
      <div className={'grid gap-2 md:gap-6 ' + layout}>
        {visible.map(({ Icon, title, lines, index: i }, step) => (
          <div key={i} className={'relative rounded-xl px-4 py-3 ' + (i === 1 ? 'bg-[var(--accent-soft)]' : 'bg-[var(--bg-subtle)]')}>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--accent)]">
              <Icon size={16} aria-hidden="true" />{title}
              {specific && layer && i === 1 && <Link className={link + ' text-xs font-medium'} to="/library?tab=atlas">{valueChainLayerKo(layer)} ↗</Link>}
            </div>
            <ul className="m-0 mt-1.5 list-none space-y-1 p-0 text-[13px] leading-relaxed">
              {lines.map((line, j) => <li key={j}>{line}</li>)}
            </ul>
            {step < visible.length - 1 ? <ArrowRight aria-hidden="true" size={16} className="absolute top-1/2 -right-5 hidden -translate-y-1/2 text-[var(--text-muted)] md:block" /> : null}
          </div>
        ))}
      </div>
      {specific && insight.exposure && <p className="m-0 mt-4 text-[14px] leading-relaxed">
        <strong className="mr-2 text-[var(--accent)]">AI 관련 지표와 공시 범위</strong>{insight.exposure}
        {/ARR|수주|주문잔고/i.test(insight.exposure) && <span className="mt-1 block text-[13px] text-[var(--text-secondary)]">수주액이나 연환산 반복 매출(ARR)은 해당 기간에 인식한 매출과 다릅니다.</span>}
      </p>}
      <div className="mt-4 grid gap-4 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-2 md:gap-6">
        {(specific ? [['성장으로 이어지는 조건', insight.upside], ['제약과 위험', insight.risk]]
          : [[guide ? 'AI와의 연결 가설' : 'AI 도입과 수요 변화', lens![3]], ['실적에서 확인할 변화', lens![4]]]).map(([title, text]) => text && (
          <div key={title}>
            <h4 className="m-0 text-sm font-bold">{title}</h4>
            <p className="m-0 mt-1 text-[14px] leading-relaxed text-[var(--text-secondary)]">{text}</p>
          </div>
        ))}
      </div>
      {specific && research?.watch?.[0] && <details className="mt-4 rounded-xl bg-[var(--bg-subtle)] px-4 py-3 text-[14px] leading-relaxed">
        <summary className="cursor-pointer font-semibold">실적에서 추적할 지표 · {research.watch[0].name} 등 {research.watch.length}개</summary>
        <dl className="mb-0 space-y-2">{research.watch.map(({ name, why }, i) => (
          <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" key={i}>
            <dt className="font-semibold">{name}</dt><dd className="m-0 text-[var(--text-secondary)]">{why}</dd>
          </div>
        ))}</dl>
      </details>}
      {concepts.length > 0 && <details className="mt-4 text-[13px]">
        <summary className={'cursor-pointer ' + link}>핵심 용어 · {concepts.map(([term]) => term).join(' · ')}</summary>
        <dl className="mb-0 grid gap-2 rounded-lg bg-[var(--bg-subtle)] p-3 leading-relaxed sm:grid-cols-2">
          {concepts.map(([term, definition]) => <div key={term} className="grid grid-cols-[4rem_1fr]">
            <dt className="font-bold">{term}</dt><dd className="m-0">{definition}</dd>
          </div>)}
        </dl>
      </details>}
      <footer className="mt-4 flex flex-wrap items-start justify-between gap-3 text-[13px]">
        {specific ? <details className="min-w-0 flex-1">
          <summary className={'cursor-pointer font-semibold ' + link}>해석과 조사 근거 {sources.length}건</summary>
          {section?.text !== insight.position && <p className="max-w-[82ch] leading-relaxed">{section?.text}</p>}
          <ul className="space-y-1 pl-4">
            {sources.map(s => <li key={s.id}><a className={link} href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>)}
          </ul>
          {research?.caveats.map((line, i) => <p key={i} className="my-1 leading-relaxed text-[var(--text-secondary)]">{line}</p>)}
        </details> : guide ? <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          <a className={link} href={guide.url} target="_blank" rel="noreferrer">{guide.source} ↗</a>
          <span className="text-[var(--text-muted)]">AI 관련 해석은 사업 구조를 바탕으로 한 가설입니다.</span>
        </div> : <span className="text-[var(--text-muted)]">이 회사의 거래처와 AI 매출은 별도 확인이 필요합니다.</span>}
        <button type="button" onClick={openFinancials} className={'cursor-pointer border-0 bg-transparent p-0 font-semibold ' + link}>실적과 공시로 확인 →</button>
      </footer>
    </section>
  );
}

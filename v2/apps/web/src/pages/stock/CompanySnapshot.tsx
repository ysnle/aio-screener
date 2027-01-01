import { issuerGuide, newerAnnualNote } from './issuer-guide';
import { isListedProduct } from './EvidenceLens';
import type { CurrencyCode, FinancialPeriod, ScreenerStockRow, StockDossier } from '@aio/contracts';
import { formatCompactMoney } from '@/lib/format';
import type { FundamentalCard, StockTechnicals } from './stock-metrics';

type Metric = readonly [string, string, string?];
const pct = (n: number) => (n > 0 ? '+' : '') + n.toFixed(1) + '%';
const money = (n: number, currency: CurrencyCode = 'USD') => formatCompactMoney(n, currency);
const fcf = (p?: FinancialPeriod) => p?.operatingCashFlow != null && p.capex != null ? p.operatingCashFlow - p.capex : null;

function Figures({ items }: { items: Metric[] }) {
  if (!items.length) return null;
  return (
    <dl className="m-0 mt-2 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(125px,1fr))]">
      {items.map(([label, value, detail]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12px] font-medium text-[var(--text-secondary)]">{label}</dt>
          <dd className="m-0 mt-1 text-[clamp(16px,2vw,21px)] font-bold leading-tight tracking-tight tabular">{value}</dd>
          {detail && <dd className="m-0 mt-1 text-[12px] text-[var(--text-secondary)]">{detail}</dd>}
        </div>
      ))}
    </dl>
  );
}

function periodFigures(p: FinancialPeriod, previous?: FinancialPeriod) {
  const items: Metric[] = [];
  const change = (value: number, base?: number | null) => {
    if (!previous || !base || base <= 0) return;
    const gap = (Date.parse(p.periodEnd) - Date.parse(previous.periodEnd)) / 86400000;
    if (gap < 350 || gap > 380) return;
    return '전년 대비 ' + pct((value / base - 1) * 100);
  };
  if (p.revenue != null) items.push(['매출', money(p.revenue), change(p.revenue, previous?.revenue)]);
  if (p.operatingIncome != null) items.push(['영업이익', money(p.operatingIncome), change(p.operatingIncome, previous?.operatingIncome)]);
  if (p.netIncome != null) items.push(['순이익', money(p.netIncome), change(p.netIncome, previous?.netIncome)]);
  const cash = fcf(p);
  if (cash != null) items.push(['잉여현금흐름', money(cash), change(cash, fcf(previous))]);
  if (p.revenue != null && p.revenue > 0 && p.netIncome != null) items.push(['순이익률', (100 * p.netIncome / p.revenue).toFixed(1) + '%']);
  return items;
}

export function CompanySnapshot({ dossier, row, cards, tech, openFinancials }: {
  dossier: StockDossier;
  row: ScreenerStockRow | null;
  cards: readonly FundamentalCard[];
  tech?: StockTechnicals | null;
  openFinancials?: () => void;
}) {
  const { annual, quarterly, reportingBasis, reported, monthlySales: sales, anomalies } = dossier.financials;
  const filing = dossier.krIssuer?.statement;
  const fund = isListedProduct(dossier);
  const latest = annual.at(-1);
  const q = quarterly.at(-1);
  const consensus = dossier.consensus;
  const basis = reportingBasis === 'unknown' ? '' : ' · ' + reportingBasis;
  const market: Metric[] = [];
  if (row?.fpe != null && row.fpe > 0) market.push(['선행 PER', row.fpe.toFixed(1) + '배']);
  if (consensus?.fwdEps != null) market.push(['향후 4분기 예상 EPS', '$' + consensus.fwdEps.toFixed(2), consensus.asOf + ' 추정']);
  if (consensus?.impliedGrowthPct != null) market.push(['예상 EPS 성장률', pct(consensus.impliedGrowthPct)]);
  if (dossier.financials.scaleVerified && row?.pe != null && row.pe > 0) market.push(['후행 PER', row.pe.toFixed(1) + '배']);
  if (dossier.financials.scaleVerified && row?.pb != null && row.pb > 0) market.push(['PBR', row.pb.toFixed(2) + '배']);
  const heldRevenue = anomalies.includes('revenue_subtotal') || anomalies.includes('revenue_scale');
  const secondary: Metric[] = [];
  if (!heldRevenue && !latest && !reported && row?.fundamentalPeriodEnd) {
    for (const [label, value] of [['매출 성장률', row.revGrowth], ['순이익률', row.netMargin], ['ROE', row.roe],
      ['영업이익률', row.opMargin], ['잉여현금흐름률', row.fcfMargin]] as const) {
      if (value != null) secondary.push([label, value.toFixed(1) + '%']);
    }
  }
  const native: Metric[] = [];
  const nativeCurr = (reported?.currency ?? 'USD') as CurrencyCode;
  if (reported?.revenue != null) native.push(['매출', money(reported.revenue, nativeCurr)]);
  if (reported?.netIncome != null) native.push(['순이익', money(reported.netIncome, nativeCurr)]);
  if (reported?.equity != null) native.push(['자기자본', money(reported.equity, nativeCurr)]);
  if (latest && dossier.referenceOnly && row?.fundamentalPeriodEnd === latest.periodEnd) {
    if (row.roe != null) secondary.push(['ROE', row.roe.toFixed(1) + '%']);
    if (!heldRevenue && row.revGrowth != null) secondary.push(['매출 성장률', pct(row.revGrowth)]);
  }
  const monthly: Metric[] = [];
  if (sales) {
    monthly.push(['월매출', money(sales.revenueTwd, 'TWD')]);
    if (sales.yoyPct != null) monthly.push(['전년 동월 대비', pct(sales.yoyPct)]);
    if (sales.momPct != null) monthly.push(['전월 대비', pct(sales.momPct)]);
    if (sales.ytdYoyPct != null) monthly.push(['연초 누적 전년 대비', pct(sales.ytdYoyPct)]);
  }
  if (latest?.equity != null && dossier.referenceOnly) secondary.push(['자기자본', money(latest.equity, 'USD')]);
  const quarters = q ? periodFigures(q, quarterly.at(-5)) : [];
  const facts = latest ? periodFigures(latest, annual.at(-2)) : [];
  const lines: [string, Metric[]][] = [];
  if (filing) {
    const values: Metric[] = [];
    for (const [label, value] of [['매출', filing.revenue], ['영업이익', filing.operatingIncome], ['순이익', filing.netIncome],
      ['총자산', filing.assets], ['부채총계', filing.liabilities], ['자기자본', filing.equity]] as const) {
      if (value != null) values.push([label, money(value, 'KRW')]);
    }
    lines.push([filing.periodEnd + ' 연간 연결 실적 · 원화 (KRW) · DART', openFinancials ? values.slice(0, 3) : values]);
  }
  if (sales) lines.push([sales.month + ' 월간 실적 · 대만달러 (TWD) · TWSE ' + sales.tableDate, monthly]);
  if (latest && secondary.length) facts.push(...secondary);
  if (latest && facts.length) lines.push([latest.periodEnd + ' 연간 실적 · USD' + basis + (anomalies.includes('stale_statement') ? ' · 과거 자료' : ''), facts]);
  if (q && quarters.length && (!openFinancials || !facts.length)) lines.push([q.periodEnd + ' 분기 실적 · USD' + basis, quarters]);
  if (secondary.length && !latest) lines.push([row?.fundamentalPeriodEnd + ' 재무 요약 · 참고', secondary]);
  if (market.length) lines.push([dossier.asOf + ' 종가 기준 · 가치평가와 시장 예상', market]);
  if (reported && native.length && (!openFinancials || !lines.length)) {
    lines.push([reported.periodEnd + ' 연간 공시 · ' + reported.currency + basis + (reported.stale ? ' · 과거 자료' : ' · 참고'), native]);
  }
  if (openFinancials && lines.length) {
    // Overview keeps operating results and valuation on one row. Full periods live in Financials.
    const [first, items] = lines[0]!;
    if (facts.length && !sales) {
      lines.splice(0, lines.length, [first, items.filter(([name]) => name !== '영업이익' || items.length < 5)]);
    } else if (sales) {
      lines.splice(1);
    }
  }
  const kr = dossier.market === 'KR';
  const guide = issuerGuide(dossier);
  const annualNote = !openFinancials && reported && newerAnnualNote(dossier.symbol, dossier.profile.secCik,
    reported.currency, [reported.periodEnd, latest?.periodEnd ?? ''].sort().at(-1)!);
  const localListing = /\.(T|TW)$/.test(dossier.symbol);
  const source = kr ? 'https://dart.fss.or.kr/dsab002/main.do?autoSearch=true&textCrpNm=' + encodeURIComponent(dossier.symbol.split('.')[0]!)
    : 'https://www.sec.gov/edgar/browse/?CIK=' + encodeURIComponent(dossier.symbol);
  const noReport = !filing && !latest && !reported && !sales && !quarters.length;
  return (
    <section className="aio-card min-w-0 overflow-hidden" aria-label="종목 핵심 요약">
      {openFinancials && <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5">
        <h2 className="m-0 text-[16px] font-bold">{dossier.name} · 기업 개요</h2>
        <button type="button" onClick={openFinancials} className="cursor-pointer border-0 bg-transparent text-[13px] font-semibold text-[var(--accent)]">재무·공시 보기 →</button>
      </div>}
      {guide?.report && guide.period === latest?.periodEnd && <p className="m-0 px-4 pt-3 text-[14px] leading-relaxed sm:px-5">
        <a className="mr-2 font-semibold text-[var(--accent)]" href={guide.url} target="_blank" rel="noreferrer">{guide.source} ↗</a>{guide.report}
      </p>}
      {openFinancials && dossier.research && <p className="m-0 max-w-[90ch] px-4 pt-2 text-[14px] leading-relaxed text-[var(--text-secondary)] sm:px-5">
        {dossier.profile.summary} <small>({dossier.research.asOf} 조사)</small>
      </p>}
      {openFinancials && !dossier.research && dossier.krIssuer && (
        <p className="m-0 px-4 pt-2 text-sm leading-relaxed sm:px-5">{dossier.krIssuer.industry} · {dossier.krIssuer.products} <small>KRX {dossier.krIssuer.asOf}</small></p>
      )}
      {dossier.referenceOnly && <p className="m-0 px-4 pt-2 text-[13px] text-[var(--text-secondary)] sm:px-5">
        확장 종목 · {dossier.profile.industry || dossier.name} · 기본 스크리너 순위에서 제외
      </p>}
      {!openFinancials && <p className="m-0 px-4 pt-3 text-[13px] leading-relaxed text-[var(--text-secondary)] sm:px-5">
        공시와 조사 자료는 각 항목의 날짜 기준입니다. {dossier.reverseDcfInputs.state === 'ready' && '아래 역 DCF는 가정을 바꿀 때마다 다시 계산합니다.'}
      </p>}
      {annualNote && <aside className="space-y-2 px-4 py-4 text-[14px] leading-relaxed sm:px-5" aria-label="연차보고서 대조">
        <h3 className="m-0 text-[15px] font-bold">{annualNote.end} 연간 실적 · {annualNote.currency}</h3>
        <p className="m-0 max-w-[90ch]">{annualNote.text}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--text-secondary)]">
          <a className="text-[var(--accent)]" href={annualNote.issuer} target="_blank" rel="noreferrer">회사 연차보고서 ↗</a>
          <a className="text-[var(--accent)]" href={annualNote.filing} target="_blank" rel="noreferrer">SEC 제출 연결재무제표 ↗</a>
          <span>{annualNote.checked} 원문 대조 · 가치평가 계산에서 제외</span>
        </div>
      </aside>}
      {lines.map(([title, items], i) => (
        <div key={title} className={'space-y-3 p-4 sm:px-5 ' + (i ? 'border-t border-[var(--border-subtle)]' : openFinancials ? '' : 'bg-[var(--accent-soft)]')}>
          <h3 className="m-0 text-[13px] font-semibold text-[var(--accent)]">{title}</h3>
          <Figures items={items} />
        </div>
      ))}
      <div className="flex flex-wrap items-center empty:hidden gap-x-5 gap-y-2 bg-[var(--bg-subtle)] px-4 py-3 text-[13px] leading-relaxed text-[var(--text-secondary)] sm:px-5">
        {filing && <a className="text-[var(--accent)]" href={'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + filing.receipt} target="_blank" rel="noreferrer">DART 사업보고서 ↗ · {filing.asOf} 확인</a>}
        {dossier.krIssuer && <a className="text-[var(--accent)]" href="https://kind.krx.co.kr/corpgeneral/corpList.do?method=loadInitPage" target="_blank" rel="noreferrer">KRX 상장법인 목록 ↗</a>}
        {anomalies.includes('revenue_scale') && <span>공시 데이터에서 연간·분기 단위가 맞지 않아 검증되지 않은 매출과 관련 비율을 보류했습니다.</span>}
        {anomalies.includes('revenue_subtotal') && <span>공시에서 매출과 순이익의 범위가 다를 수 있어 자동 집계한 매출과 관련 비율을 보류했습니다.</span>}
        {noReport && <span>{fund ? '상장지수상품은 기업 손익과 역DCF 대신 기초자산과 운용 구조를 확인합니다.' : kr ? '한국 상장 종목의 재무제표는 아직 연결되지 않았습니다.' : '연결된 기업 재무제표가 없습니다.'}</span>}
        {latest && !dossier.referenceOnly && !anomalies.includes('stale_statement') && cards.filter((c) =>
          c.id === 'health' ? c.value !== '확인 대기' : c.id === 'profitability' ? c.value !== '자료 없음' : dossier.reverseDcfInputs.state === 'ready'
        ).map((c) => <span key={c.id}><span>{c.title}</span> <strong className="text-[var(--text-primary)]">{c.value}</strong></span>)}
        {openFinancials && (facts.length > 0 || sales) && market[0] && <span>{market[0][0]} <strong className="text-[var(--text-primary)]">{market[0][1]}</strong></span>}
        {tech?.trend && <span>기술적 위치 <strong className="text-[var(--text-primary)]">{tech.trend.label}</strong></span>}
        {!openFinancials && (reported || anomalies.some((s) => s.startsWith('foreign_'))) &&
          <span>미국 상장 주식과 공시의 주식 단위·통화 환산을 확인하기 전까지 역DCF 계산을 보류합니다.</span>}
        {!openFinancials && latest && !dossier.referenceOnly && !reported && !anomalies.some((s) => s.startsWith('foreign_')) && dossier.reverseDcfInputs.state !== 'ready' &&
          <span>{anomalies.includes('stale_statement') ? '과거 실적이므로 역DCF 계산을 보류했습니다.' : dossier.reverseDcfInputs.reason}</span>}
        {!openFinancials && dossier.symbol === 'TSM' && <>
          <a className="text-[var(--accent)]" target="_blank" rel="noreferrer" href="https://investor.tsmc.com/english/quarterly-results/2026/q3">TSMC 2026년 3분기 실적 ↗</a>
          <a className="text-[var(--accent)]" target="_blank" rel="noreferrer" href="https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/0001628280-26-025362-index.htm">2025년 20-F 원문 ↗</a>
        </>}
        {guide && !openFinancials && !(guide.report && guide.period === latest?.periodEnd) && <a href={guide.url} className="text-[var(--accent)]" target="_blank" rel="noreferrer">{guide.source} ↗</a>}
        {!localListing && (!openFinancials || noReport) && <a className="font-medium text-[var(--accent)]" href={source} target="_blank" rel="noreferrer">{kr ? 'DART 공시 검색' : 'SEC 공시 검색'} ↗</a>}
      </div>
    </section>
  );
}

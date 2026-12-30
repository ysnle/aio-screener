import { Link } from 'react-router-dom';
import type { StockDossier } from '@aio/contracts';

const money = (n: number) => new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 2 }).format(n);
const pct = (n: number) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(n) + '%';

function Figures({ values }: { values: [string, string][] }) {
  return <dl className="m-0 grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-subtle)] p-3 sm:flex sm:flex-wrap sm:gap-x-8">
    {values.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-[12px] text-[var(--text-secondary)]">{label}</dt>
      <dd className="m-0 mt-1 text-[17px] font-bold tabular">{value}</dd>
    </div>)}
  </dl>;
}

export function EarningsQuality({ dossier }: { dossier: StockDossier }) {
  const { trailing: t, annual, scaleVerified, anomalies } = dossier.financials;
  const fy = annual.at(-1);
  const operating = dossier.profile.financialKind === 'operating';
  const cash = operating && scaleVerified && fy?.operatingCashFlow != null && fy.capex != null && fy.capex >= 0
    ? { end: fy.periodEnd, inflow: fy.operatingCashFlow, capex: fy.capex, free: fy.operatingCashFlow - fy.capex } : null;
  if (!cash && !t) return null;

  const values: [string, string][] = [];
  if (t) {
    values.push(['매출', money(t.revenue)], ['순이익', money(t.netIncome)]);
    if (t.revenueYoy != null) values.push(['매출 증감', pct(t.revenueYoy)]);
    if (t.margin != null) {
      values.push(['순이익률', t.margin.toFixed(1) + '%']);
      if (t.priorMargin != null) values.push(['이익률 변화', pct(t.margin - t.priorMargin) + 'p']);
    }
  }
  const wc = operating && t?.workingCapital;
  const moves: string[] = [];
  if (wc) {
    moves.push('매출 ' + pct(wc.revenue));
    if (wc.inventory != null) moves.push('재고 ' + pct(wc.inventory));
    if (wc.receivables != null) moves.push('매출채권 ' + pct(wc.receivables));
  }
  const historical = t && (anomalies.includes('stale_statement') || Date.parse(dossier.asOf) - Date.parse(t.through) > 180 * 86400000);
  return (
    <section className="aio-card min-w-0 space-y-4 p-4 text-[14px] leading-relaxed [overflow-wrap:anywhere] sm:p-5" aria-label="이익의 질">
      {t && <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <h3 className="m-0 text-[16px] font-bold">연속 4개 분기 실적</h3>
          <span className="text-[12px] text-[var(--text-secondary)]">SEC · {t.through} 종료 · USD{historical ? ' · 과거 자료' : ''}</span>
        </div>
        <Figures values={values} />
        <p className="m-0 text-[13px] text-[var(--text-secondary)]">4개 분기를 합산한 1년 실적으로 계절 영향을 줄여 봅니다. 증감은 그 직전 4개 분기와 비교합니다.{t.hasDerived && ' 연간 실적에서 앞 세 분기를 뺀 값이 포함됩니다.'}</p>
        {t.comparison && t.revenueYoy != null && t.margin != null && <div className="space-y-1 border-t border-[var(--border-subtle)] pt-3">
          <h4 className="m-0 text-[14px]">같은 업종 {t.comparison.count}개사 중앙값과 비교</h4>
          <p className="m-0">매출 성장률은 업종 대비 <strong>{pct(t.revenueYoy - t.comparison.growth)}p</strong>, 순이익률은 <strong>{pct(t.margin - t.comparison.margin)}p</strong>입니다.</p>
          <details className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            <summary className="cursor-pointer py-1 text-[var(--accent)]">업종 중앙값과 매출 규모가 가까운 기업 보기</summary>
            <p className="my-1">매출 성장률 {pct(t.comparison.growth)} · 순이익률 {t.comparison.margin.toFixed(1)}%. 미국 SEC 업종 코드 {dossier.profile.sic}와 회계 기준이 같고 결산 분기 말이 35일 이내인 기업 중 두 지표가 모두 있는 기업을 비교합니다. 같은 회사의 다른 주식은 중복 집계하지 않습니다.</p>
            <div className="flex flex-wrap gap-3">{t.comparison.examples.map(symbol => (
              <Link className="py-1 font-bold text-[var(--accent)]" key={symbol} to={'/stock/' + encodeURIComponent(symbol) + '?tab=financials'}>{symbol} →</Link>
            ))}</div>
          </details>
        </div>}
        {t.unusual.length > 0 && <p className="m-0 border-l-2 border-[var(--accent)] pl-3">
          {t.unusual.join(', ')} 분기의 순이익률이 다른 분기 중앙값의 1.5배 이상이고 8%p 이상 높습니다. 본업의 개선인지 일시적인 이익인지 공시에서 구분해야 합니다.
        </p>}
        {wc && <div className="pt-1">
          <strong className="text-[var(--accent)]">마지막 분기 · 전년 동기 대비</strong>
          <p className="m-0 mt-1 font-semibold tabular">{moves.join('　')}</p>
          <p className="m-0 mt-1 text-[13px] text-[var(--text-secondary)]">재고와 매출채권은 분기 말 잔액입니다. 매출보다 빠르게 늘면 재고가 팔리거나 외상 대금이 들어오기까지 현금이 더 묶일 수 있습니다.</p>
        </div>}
      </div>}
      {cash && <div className="space-y-2">
        <h3 className="m-0 text-[15px]">설비투자 후 남은 현금 <small className="font-normal text-[var(--text-secondary)]">· {cash.end} 연간 · USD</small></h3>
        <Figures values={[[ '영업현금흐름', money(cash.inflow)], ['차감할 설비투자', money(cash.capex)], ['잉여현금흐름', money(cash.free)]]} />
        <p className="m-0 text-[13px] text-[var(--text-secondary)]">
          {cash.inflow < 0 ? '영업 단계에서 이미 현금이 순유출됐습니다.' : cash.free < 0
            ? '설비투자액이 영업으로 들어온 현금을 넘어섰습니다. 일시적인 증설인지 확인하세요.'
            : '영업현금흐름에서 설비투자를 뺀 금액입니다. 배당과 자사주 매입은 차감하기 전입니다.'}
          {fy?.rd != null && fy.rd >= 0 && fy.revenue != null && fy.revenue > 0 &&
            ' 이 해의 연구개발비는 매출의 ' + (100 * fy.rd / fy.revenue).toFixed(1) + '%입니다. 설비투자와 구분해 봅니다.'}
        </p>
      </div>}
    </section>
  );
}

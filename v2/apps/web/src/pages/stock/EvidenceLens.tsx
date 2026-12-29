import { issuerGuide } from './issuer-guide';
import { industryLens } from './industry-lens';
import type { ScreenerStockRow, StockDossier } from '@aio/contracts';

export function isListedProduct(d: StockDossier) {
  return d.profile.sector === 'ETF' || /^(?:XLB|XLC|XLE|XLF|XLI|XLP|XLRE|XLU|XLV|XLY)$/.test(d.symbol);
}

function productLens(symbol: string) {
  if (/^(AGG|BND|SHY|TLT|TIP|HYG|LQD)$/.test(symbol)) return [
    '채권 가격과 이자 수익', '금리가 변할 때 가격이 얼마나 움직이는지는 보유 채권의 듀레이션과 함께 봅니다.',
    /^(HYG|LQD)$/.test(symbol) ? '국채와의 금리 차가 벌어지면 시장 금리 하락 효과가 상쇄될 수 있습니다.' : '분배금이 포함된 수익률과 가격 변화는 다를 수 있습니다. 보유 만기 구성과 분배 기준일을 확인하세요.',
  ];
  if (/^(UVXY|VXX|USO|BITO)$/.test(symbol)) return [
    '선물 계약과 교체 비용', '선물 만기를 바꿀 때 다음 계약의 가격이 더 높으면 기초자산이 올라도 상품 수익이 그만큼 늘지 않을 수 있습니다.',
    '보유 계약의 만기와 월물 간 가격 차, 일일 배율 적용 여부를 함께 확인하세요.',
  ];
  if (/^(GLD|SLV|IBIT)$/.test(symbol)) return [
    '기초자산의 가격과 추적 차이', '기초자산의 등락과 상품 가격을 같은 시간대에 비교합니다.',
    '거래시간 차이와 운용 비용, 순자산가치 대비 시장 가격의 괴리가 수익률 차이를 만들 수 있습니다.',
  ];
  return ['편입 자산과 집중도', '상위 보유 종목 몇 개에 상승이 집중됐는지, 편입 종목 전반으로 확산됐는지 살펴봅니다.',
    '지역·업종 비중과 리밸런싱 기준이 비슷한 상품에서 비용과 추적 차이를 비교해야 운용 효과를 구분할 수 있습니다.'];
}

function industryQuestion(d: StockDossier) {
  const sector = [d.profile.sector, d.profile.industry, d.krIssuer?.industry, d.krIssuer?.products].join(' ');
  if (/은행|금융|보험|증권|Financial|Banks|Insurance/i.test(sector)) return '금리 변화가 이자 수익에 미치는 영향과 부실 위험을 나눠 봅니다. 충당금과 자본 여력이 함께 개선됐는지가 중요합니다.';
  if (/반도체|메모리|Semiconductor/i.test(sector)) return '매출 증가가 판매 단가 회복과 출하량 증가 중 어디서 왔는지 구분하고, 재고와 설비투자가 수요보다 빠르게 늘지 않는지 확인하세요.';
  if (/전력|조선|방산|건설|장비|기계|Industrial|Equipment|Machinery/i.test(sector)) return '수주가 매출로 이어지는 속도와 계약 원가를 봅니다. 매출이 늘어도 원재료비와 납기 부담이 커지면 현금 회수가 늦어질 수 있습니다.';
  if (/의약|바이오|제약|Healthcare|Pharma|의료|Medical/i.test(sector)) return '반복되는 제품 매출과 일회성 계약금을 구분합니다. 연구개발비와 현금 소진 속도, 다음 인허가 일정이 함께 바뀌는지 살펴봅니다.';
  if (/유통|화장품|식품|음료|Consumer|Retail/i.test(sector)) return '가격 인상과 실제 판매량 증가를 구분합니다. 매출이 늘 때 할인 판매, 재고와 원재료 부담도 커졌는지 살펴봅니다.';
  if (/소프트웨어|플랫폼|게임|IT서비스|Software/i.test(sector)) return '신규 고객 유입과 기존 고객의 반복 결제를 구분합니다. 판촉비가 줄어도 매출과 이용률이 유지되는지 확인하세요.';
  return null;
}

const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(1);

export function EvidenceLens({ dossier: d, row }: { dossier: StockDossier; row: ScreenerStockRow | null }) {
  const fund = isListedProduct(d);
  const [heading, mechanism, risk] = productLens(d.symbol);
  const series = d.financials.quarterly;
  const last = series.at(-1);
  const prior = last && series.find(p => {
    const days = (Date.parse(last.periodEnd) - Date.parse(p.periodEnd)) / 86400000;
    return days >= 350 && days <= 380;
  });
  const kr = d.krIssuer?.statement;
  const industry = issuerGuide(d) || industryLens(d.profile.sic, d.krIssuer?.industry) ? null : industryQuestion(d);
  let comparison = '';
  if (last?.revenue && last.revenue > 0 && prior?.revenue && prior.revenue > 0 && last.netIncome != null && prior.netIncome != null) {
    const growth = 100 * (last.revenue / prior.revenue - 1);
    const marginMove = 100 * (last.netIncome / last.revenue - prior.netIncome / prior.revenue);
    comparison = last.periodEnd + ' 분기 매출은 전년 동기 대비 ' + signed(growth) + '%, 순이익률 변화는 ' + signed(marginMove) + '%p입니다. ' +
      (growth > 0 && marginMove < 0 ? '매출은 늘었지만 매출 한 단위에서 남은 이익은 줄었습니다. 비용과 일회성 손익을 나눠 볼 필요가 있습니다.'
        : growth < 0 && marginMove > 0 ? '매출 감소 속에서 이익률이 개선됐습니다. 비용 절감이 이어질 수 있는지 확인하세요.'
          : '순이익에는 영업 외 손익도 포함되므로 본업의 변화는 영업이익과 함께 봅니다.');
  } else if (kr?.revenue && kr.revenue > 0 && kr.operatingIncome != null) {
    comparison = kr.periodEnd + ' 연결 영업이익률은 ' + (100 * kr.operatingIncome / kr.revenue).toFixed(1) + '%입니다. ' +
      (kr.netIncome != null && (kr.operatingIncome < 0) !== (kr.netIncome < 0) ? '영업손익과 순손익의 방향이 다릅니다. 금융비용과 일회성 손익을 확인하세요.' : '한 해의 이익률만으로 개선 추세를 판단하기는 어렵습니다.');
  }
  if (!fund && !comparison && !industry) return null;
  return (
    <section className="aio-card space-y-3 p-4 sm:p-5">
      <h3 className="m-0 text-[15px] font-bold">{fund ? heading : '실적을 읽는 기준'}</h3>
      {fund && row && <div className="flex flex-wrap gap-3 text-[13px] tabular">
        {([['1개월', row.ret1m], ['3개월', row.ret3m], ['12개월', row.ret12m], ['52주 고점 대비', row.pctFrom52wHigh]] as const)
          .map(([title, value]) => value != null && <span key={title}>{title} <strong>{signed(value)}%</strong></span>)}
      </div>}
      {(fund || comparison) && <p className="m-0 text-[14px] leading-relaxed">{fund ? mechanism : comparison}</p>}
      {(fund || industry) && <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
        <strong>{fund ? '상품 구조 확인' : '업종별 확인 사항'}</strong>
        <p className="m-0 mt-1">{fund ? risk : industry}</p>
      </div>}
    </section>
  );
}

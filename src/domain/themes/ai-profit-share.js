// 테마와 섹터 › AI 공급망: the profit-share baseline of the AI stack — each layer's annualised revenue × its gross margin,
// as one share of the stack's gross profit. One static estimate, not a series this app computes: an outside analysis
// (bookmark 2039409644431663147, reread 2026-11-28: "The Economics of Generative AI: Two Years Later", the author's
// estimates as of 2026-04, with the semiconductor share two years earlier). Static figures carry their source and date;
// nothing here is re-derived from company filings, and no state word is read from it (one point, no rule).
import { claim, say } from '../shared/claim.js';

export const AI_PROFIT_SHARE = Object.freeze({
  asOf: '2026-04-01',
  asOfLabel: '2026년 4월',
  priorLabel: '2년 전',
  source: Object.freeze({ id: '2039409644431663147', title: 'The Economics of Generative AI: Two Years Later', kind: '외부 분석의 추정치' }),
  // revenueBn: annualised revenue (USD billions, approximate); grossMarginPct: the author's gross margin; sharePct: the
  // layer's share of the stack's gross profit as the author states it (225/40/20B → 79/14/7%).
  layers: Object.freeze([
    Object.freeze({ id: 'semis', name: '반도체', revenueBn: 300, grossMarginPct: 73, sharePct: 79, priorSharePct: 87 }),
    Object.freeze({ id: 'infra', name: '인프라', revenueBn: 75, grossMarginPct: 55, sharePct: 14 }),
    Object.freeze({ id: 'apps', name: '앱', revenueBn: 60, grossMarginPct: 33, sharePct: 7 })
  ]),
  // The comparison stack the article reads against: the cloud stack, where applications keep most of the gross profit.
  cloud: Object.freeze({ appsSharePct: 70, semisSharePct: 6 })
});

const share = (subject, value, label) => claim({ subject, measure: 'profitShare', asOf: AI_PROFIT_SHARE.asOf, figures: [{ value, unit: 'share', basis: 'grossProfitShare', label }] });

/** The baseline line: '반도체 79%(2년 전 87%) · 인프라 14% · 앱 7%', its figures claims on the static estimate. */
export function aiProfitShareSaid(base = AI_PROFIT_SHARE) {
  const [semis, infra, apps] = base.layers;
  return say(`${semis.name} {s}({prior} {s0}) · ${infra.name} {i} · ${apps.name} {a}`, { prior: base.priorLabel,
    s: share('ai-stack:semis', semis.sharePct, `${semis.name}`), s0: share('ai-stack:semis-prior', semis.priorSharePct, `${base.priorLabel} ${semis.name}`),
    i: share('ai-stack:infra', infra.sharePct, infra.name), a: share('ai-stack:apps', apps.sharePct, apps.name) });
}

/** The same baseline as one AI fact line (static, dated, an outside estimate). */
export const aiProfitShareFactLine = (base = AI_PROFIT_SHARE) => `AI 스택 총이익 몫 기준선(${base.asOfLabel} ${base.source.kind}, 정적): ${aiProfitShareSaid(base).text}`;

/** The method line for the card's fold: how the shares are formed, by whom and when. */
export function aiProfitShareMethod(base = AI_PROFIT_SHARE) {
  // USD billions × 10 = 억 달러 (300 → 3,000억 달러).
  const parts = base.layers.map((layer) => `${layer.name} 약 ${(layer.revenueBn * 10).toLocaleString('en-US')}억 달러 × ${layer.grossMarginPct}%`);
  return `이익 몫 기준선: 층별 연환산 매출 × 총이익률(${parts.join(', ')})을 층 전체 총이익에 대한 비중으로 나타낸 ${base.asOfLabel} ${base.source.kind}입니다. 비교 기준인 클라우드 스택에서는 앱이 총이익의 약 ${base.cloud.appsSharePct}%, 반도체가 약 ${base.cloud.semisSharePct}%를 가져갑니다. 회사 공시로 다시 계산하지 않았고, 한 시점의 추정이라 상태어를 붙이지 않습니다.`;
}

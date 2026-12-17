// The market-mover list on its own, so the KOSPI pull's news matcher (src/domain/market/day/korea-pull.js)
// does not load the brief parser and selectors in event-briefs.js, which re-exports it.

// The fixed list. `newsNames` are the exact names a headline uses (src/domain/market/day/korea-pull.js
// matches them by the shared keyword rule). `irDomains` limit the call-summary search to the company's own pages plus wires.
// CIKs are not listed: the producer resolves them from SEC company_tickers.json by exact ticker. Korean names resolve
// through DART by corp code, and the producer checks the filing names the same company before using it.
// v59.44 (owner 2026-10-29/30, news weighting): `tier` 1 is the index-moving core (the largest US weights and the two
// Korean memory makers) that 오늘 shows as full cards. The researched company-story names
// (public-data/company-profiles/index.json) outside this list are added by the producer with their AI-chain layer; see
// briefTier in event-briefs.js for how the layer and the price move weigh them.
export const MARKET_MOVERS = Object.freeze([
  { sym: 'MSFT', tier: 1, nameKo: '마이크로소프트', newsNames: ['Microsoft'], irDomains: ['microsoft.com'] },
  { sym: 'GOOGL', tier: 1, nameKo: '알파벳', newsNames: ['Alphabet', 'Google'], irDomains: ['abc.xyz'] },
  { sym: 'AMZN', tier: 1, nameKo: '아마존', newsNames: ['Amazon'], irDomains: ['aboutamazon.com', 'amazon.com'] },
  { sym: 'META', tier: 1, nameKo: '메타', newsNames: ['Meta Platforms', 'Meta'], irDomains: ['atmeta.com', 'meta.com'] },
  { sym: 'AAPL', tier: 1, nameKo: '애플', newsNames: ['Apple'], irDomains: ['apple.com'] },
  { sym: 'NVDA', tier: 1, nameKo: '엔비디아', newsNames: ['Nvidia'], irDomains: ['nvidia.com'] },
  { sym: 'AVGO', tier: 1, nameKo: '브로드컴', newsNames: ['Broadcom'], irDomains: ['broadcom.com'] },
  { sym: 'TSM', tier: 1, nameKo: 'TSMC', newsNames: ['TSMC'], irDomains: ['tsmc.com'], foreignIssuer: true },
  { sym: 'ORCL', tier: 2, nameKo: '오라클', newsNames: ['Oracle'], irDomains: ['oracle.com'] },
  { sym: 'TSLA', tier: 1, nameKo: '테슬라', newsNames: ['Tesla'], irDomains: ['tesla.com'] },
  { sym: 'MU', tier: 2, nameKo: '마이크론', newsNames: ['Micron'], irDomains: ['micron.com'],
    aheadScenarios: ['매출과 다음 분기 마진 전망이 함께 높아지면 HBM 판매 증가와 원가 절감 중 어느 쪽이 마진 개선을 이끄는지 확인합니다.', '매출이 늘어도 마진 전망이 낮아지면 판매 가격 하락이나 생산 비용 증가가 이익을 제한할 수 있습니다.'],
    aheadWhy: '마이크론은 AI용 고대역폭 메모리(HBM) 수요가 실제 이익으로 이어지는지 매출과 다음 분기 매출총이익률 전망을 함께 봅니다.' },
  // Marvell's custom-chip guidance is read as the hyperscalers' AI spending one step down the chain. `aheadWhy` is the
  // week-ahead line of a mover whose report answers a question of its own.
  { sym: 'MRVL', tier: 2, nameKo: '마벨', newsNames: ['Marvell'], irDomains: ['marvell.com'],
    aheadWhy: '맞춤형 AI 칩 가이던스가 빅테크 설비투자가 이어지는지를 공급망 한 단계 아래에서 보여 줍니다.' },
  // ServiceNow's report moves enterprise-software names the same way the hyperscalers move AI hardware.
  { sym: 'NOW', tier: 2, nameKo: '서비스나우', newsNames: ['ServiceNow'], irDomains: ['servicenow.com'] },
  { sym: '000660.KS', tier: 1, nameKo: 'SK하이닉스', market: 'KR', dartCorpCode: '00164779', dartName: 'SK하이닉스', newsNames: ['SK Hynix', 'SK하이닉스', '하이닉스'], irDomains: ['skhynix.com'] },
  { sym: '005930.KS', tier: 1, nameKo: '삼성전자', market: 'KR', dartCorpCode: '00126380', dartName: '삼성전자', newsNames: ['Samsung Electronics', '삼성전자'], irDomains: ['samsung.com'] }
].map(Object.freeze));

export const MOVER_BY_SYMBOL = Object.freeze(Object.fromEntries(MARKET_MOVERS.map((row) => [row.sym, row])));

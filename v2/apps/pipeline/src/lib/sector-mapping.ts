/**
 * Deterministic official-code sector mappers for V2 screener snapshots.
 *
 * - US extended equities: mirrors `src/domain/fundamental/sic-sector.js`
 *   (`sic-to-universe-sector.v2`), leaving blank-check SPACs (SIC 6770) and
 *   unclassifiable 9xxx codes honestly null.
 * - KR equities without curated `krStockDb[code].sector`: maps official KRX
 *   KSIC `krIssuers.companies[symbol].industry` strings to concise Korean
 *   sector labels matching the existing `krStockDb` vocabulary.
 */

const US_SIC_RANGES: readonly (readonly [number, number, string | null])[] = [
  [100, 999, 'Consumer Defensive'],
  [1000, 1099, 'Materials'],
  [1200, 1399, 'Energy'],
  [1400, 1499, 'Materials'],
  [1531, 1531, 'Consumer'],
  [1500, 1799, 'Industrials'],
  [2000, 2199, 'Consumer Defensive'],
  [2200, 2399, 'Consumer'],
  [2400, 2499, 'Materials'],
  [2500, 2599, 'Consumer'],
  [2600, 2699, 'Materials'],
  [2700, 2799, 'Communication Services'],
  [2833, 2836, 'Healthcare'],
  [2840, 2844, 'Consumer Defensive'],
  [2800, 2899, 'Materials'],
  [2900, 2999, 'Energy'],
  [3000, 3099, 'Materials'],
  [3100, 3199, 'Consumer'],
  [3200, 3399, 'Materials'],
  [3400, 3499, 'Industrials'],
  [3533, 3533, 'Energy'],
  [3570, 3579, 'Technology'],
  [3500, 3599, 'Industrials'],
  [3630, 3639, 'Consumer'],
  [3651, 3652, 'Consumer'],
  [3660, 3679, 'Technology'],
  [3600, 3699, 'Industrials'],
  [3710, 3716, 'Consumer'],
  [3750, 3751, 'Consumer'],
  [3700, 3799, 'Industrials'],
  [3826, 3826, 'Healthcare'],
  [3820, 3829, 'Technology'],
  [3840, 3851, 'Healthcare'],
  [3860, 3869, 'Technology'],
  [3870, 3873, 'Consumer'],
  [3800, 3899, 'Industrials'],
  [3900, 3999, 'Consumer'],
  [4000, 4799, 'Industrials'],
  [4800, 4899, 'Communication Services'],
  [4950, 4959, 'Industrials'],
  [4900, 4999, 'Utilities'],
  [5120, 5129, 'Healthcare'],
  [5140, 5149, 'Consumer Defensive'],
  [5000, 5199, 'Industrials'],
  [5400, 5499, 'Consumer Defensive'],
  [5912, 5912, 'Consumer Defensive'],
  [5200, 5999, 'Consumer'],
  [6770, 6770, null],
  [6798, 6798, 'Real Estate'],
  [6500, 6553, 'Real Estate'],
  [6000, 6799, 'Financials'],
  [7370, 7379, 'Technology'],
  [7310, 7319, 'Communication Services'],
  [7300, 7399, 'Industrials'],
  [7800, 7899, 'Communication Services'],
  [7000, 7999, 'Consumer'],
  [8000, 8099, 'Healthcare'],
  [8200, 8299, 'Consumer'],
  [8100, 8999, 'Industrials'],
];

/** Canonical US universe sector key from an official 4-digit SEC SIC code, or null if unmapped / SPAC (6770). */
export function sectorFromSic(sic: string | number | null | undefined): string | null {
  const code = Number(String(sic ?? '').trim());
  if (!Number.isInteger(code) || code <= 0) return null;
  for (const [from, to, sector] of US_SIC_RANGES) {
    if (code >= from && code <= to) return sector;
  }
  return null;
}

const KR_INDUSTRY_RULES: readonly (readonly [RegExp, string])[] = [
  [/반도체/, '반도체'],
  [/일차전지|이차전지|축전지/, '2차전지'],
  [/전자부품|디스플레이/, '전자부품'],
  [/전동기|발전기|전기 변환|배전반/, '전력기기'],
  [/전기업|가스\s*제조|증기/, '전력'],
  [/통신|방송/, '통신'],
  [/소프트웨어|컴퓨터\s*프로그래밍|시스템\s*통합|자료처리|정보서비스/, 'IT서비스'],
  [/의약품|기초\s*의약물질/, '제약'],
  [/자연과학.*연구개발|의학.*연구개발|의료용품/, '바이오'],
  [/의료용\s*기기/, '의료기기'],
  [/보험업/, '보험'],
  [/증권|금융\s*지원|신탁|자산운용/, '증권'],
  [/은행|저축기관|기타\s*금융업|여신금융/, '금융'],
  [/선박|보트\s*건조/, '조선'],
  [/항공기|우주선|무기|총포탄/, '방산'],
  [/항공\s*여객|항공\s*화물/, '항공'],
  [/해상\s*운송|화물\s*운송|물류/, '물류'],
  [/자동차/, '자동차'],
  [/특수\s*목적용\s*기계/, '반도체장비'],
  [/일반\s*목적용\s*기계|기계\s*제조/, '기계'],
  [/측정.*정밀기기|광학기기/, '정밀기기'],
  [/건축기술|엔지니어링|토목|건물\s*건설/, '건설'],
  [/석유\s*정제/, '정유'],
  [/화학물질|화학제품|플라스틱|고무/, '화학'],
  [/비철금속|철강|1차\s*금속/, '소재'],
  [/비금속\s*광물/, '소재'],
  [/식품|음료|담배/, '식품'],
  [/화장품|비누/, '뷰티'],
  [/상품\s*중개|종합\s*상품\s*도매/, '유통'],
  [/소매업|백화점|편의점/, '유통'],
  [/영화|오디오|게임|엔터테인먼트|창작/, '엔터'],
  [/개인\s*서비스|생활용품/, '소비재'],
];

/** Deterministic Korean sector fallback from official KRX KSIC industry strings when curated `krStockDb` lacks a sector. */
export function mapKrIndustryToSector(industry: string | null | undefined): string | null {
  const s = typeof industry === 'string' ? industry.trim() : '';
  if (!s) return null;
  for (const [pattern, sector] of KR_INDUSTRY_RULES) {
    if (pattern.test(s)) return sector;
  }
  return null;
}

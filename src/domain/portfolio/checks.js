// P1418 (owner request 2026-10-03, open-source comparison): a portfolio 점검 list in the manner of
// Ghostfolio's X-ray rules (apps/api/src/models/rules, defaults in rule-settings.ts), reimplemented on
// this screener's surface model. Only rules with a published default flag anything:
//   · single holding: the existing 10/15/25% concentration tiers (domain/portfolio/concentration.js)
//   · single currency: Ghostfolio CurrencyClusterRiskCurrentInvestment thresholdMax 0.5
//   · single account (not tracked here) and fees (no fee ledger) are reported as not measured.
// Region, asset type, sector and cash are shown as shares with no verdict — Ghostfolio's regional
// and asset-class bands are target allocations from world market-cap weights, which would be advice.
// All shares use the surface's base-currency values; a holding without a value is excluded
// and counted, never treated as zero.
import { holdingListingKey, listingCurrency, listingRegion } from './fx.js';
import { concentrationPenaltyForWeight } from './concentration.js';
import { holdingBand, holdingTierText, HOLDING_BAND_BASIS, sectorBand, SECTOR_LINE_PCT, SECTOR_BAND_NOTE, HOLDING_LINE_PCT, HOLDING_REFERENCE_PCT } from './concentration-bands.js';
import { RULES } from '../rules/thresholds.js';
import { readNumber as finite, thresholdText } from '../shared/number.js';
import { sectorLabel } from '../screener/sector-label.js';
import { compareStableText } from '../knowledge/order.js';

export const PORTFOLIO_CHECKS_MODEL_VERSION = 'portfolio-checks.v1';
export const SINGLE_CURRENCY_MAX = RULES.portfolio.currencyMax;
/** The state word each check status prints on the 점검 card and in the chat's holdings facts. */
export const CHECK_STATE_WORD = Object.freeze({ ok: '양호', attention: '주의', info: '참고', unknown: '측정 안 함' });

/**
 * The type and sector lookups the 점검 card passes to derivePortfolioChecks, from the screener universe rows and the
 * on-demand listing reader (root._aioOnDemandSymbol). The page and the chat build them here so both read one result.
 */
export function checkLookups(universe = [], onDemandSymbol = null) {
  const list = Array.isArray(universe) ? universe : [];
  const rowOf = (symbol) => list.find((row) => String(row?.sym || '').toUpperCase() === symbol) || null;
  return {
    // Sector ETFs (XLE …) carry index 'ETF' with their real sector; broad ETFs carry sector 'ETF'.
    // An out-of-universe US listing takes its type from the listing directory / chart instrument type.
    assetTypeOf: (symbol) => { const row = rowOf(symbol); if (row) return row.index === 'ETF' || row.sector === 'ETF' ? 'ETF' : '개별 주식'; if (listingCurrency(symbol) === 'KRW') return '개별 주식'; const record = typeof onDemandSymbol === 'function' ? onDemandSymbol(symbol) : null; return record?.status === 'ready' ? (record.etf ? 'ETF' : '개별 주식') : null; },
    sectorOf: (symbol) => { const row = rowOf(symbol); return row ? (row.sector === 'ETF' ? '광범위 ETF' : row.sector) : null; }
  };
}

/** Why the checks are held when the book's currencies cannot be put in one unit; null when they are not held for that. */
export function checksHoldText(result, surface = null) {
  return { 'currency-unconverted': surface?.baseChoiceConverts ? '원화와 달러 종목이 섞여 있고 기준 통화를 고르지 않아 비중을 한 통화로 맞추지 않았습니다. 포트폴리오 설정에서 기준 통화를 고르면 원/달러 종가로 환산합니다.' : '통화가 다른 종목이 섞여 있고 환율이 선언되지 않아, 비중을 한 통화로 맞출 수 없습니다. 포트폴리오 설정에서 기준 통화와 환율을 선언하세요.',
    'currency-unknown': '시세 통화를 알 수 없는 종목이 있어 비중을 한 통화로 맞출 수 없습니다. 그 종목의 시세 통화를 입력하세요.' }[result?.reason] || null;
}

function shares(entries, total) {
  const map = new Map();
  for (const [key, value] of entries) map.set(key, (map.get(key) || 0) + value);
  // Equal values tie-break by name, so the top holding does not depend on row order.
  return [...map.entries()].map(([name, value]) => ({ name, value, pct: total > 0 ? value / total * 100 : null })).sort((a, b) => b.value - a.value || compareStableText(a.name, b.name));
}

/**
 * @param {{ surface: object, assetTypeOf?: (symbol:string)=>('ETF'|'주식'|null), sectorOf?: (symbol:string)=>string|null }} input
 */
export function derivePortfolioChecks({ surface = null, assetTypeOf = () => null, sectorOf = () => null } = {}) {
  const rows = Array.isArray(surface?.rows) ? surface.rows : [];
  // Shares need one unit: a currency mix without a declared rate is held, not summed.
  if (surface?.currencyState === 'mixed-without-conversion') {
    return Object.freeze({ model: PORTFOLIO_CHECKS_MODEL_VERSION, status: 'unavailable', reason: surface.currencyHeldReason === 'unknown-unit' ? 'currency-unknown' : 'currency-unconverted', excluded: rows.length, checks: Object.freeze([]), breakdowns: Object.freeze({}) });
  }
  const valued = rows.filter((row) => finite(row?.value) != null && finite(row.value) > 0);
  const excluded = rows.length - valued.length;
  const invested = valued.reduce((sum, row) => sum + finite(row.value), 0);
  // The hero showed the entered cash while this card said '미입력' — the card derived cash from
  // totalAssets, which is null whenever one holding is unpriced. Read the same surface.cash the hero reads.
  const cash = finite(surface?.cash);
  // Cash is a list of balances; `cashHeld` says one of them had no rate into the total's unit.
  const cashHeld = cash == null && (surface?.cashHeld === true || finite(surface?.cashEntered) > 0);
  const totalKnown = finite(surface?.totalAssets) > 0;
  if (!valued.length || !(invested > 0)) {
    return Object.freeze({ model: PORTFOLIO_CHECKS_MODEL_VERSION, status: 'unavailable', reason: rows.length ? 'no-valued-holdings' : 'no-holdings', excluded, checks: Object.freeze([]), breakdowns: Object.freeze({}) });
  }
  const symbolOf = (row) => String(row.symbol || row.ticker || '').toUpperCase();
  // Type, sector, currency and region are looked up by the resolved listing (005930.KS); the holding is named by its code.
  const keyOf = holdingListingKey;
  const currencyOf = (row) => String(row.convertedFrom || row.currency || '').toUpperCase() || listingCurrency(keyOf(row)) || '통화 미확인';
  const byHolding = shares(valued.map((row) => [symbolOf(row), finite(row.value)]), invested);
  const byCurrency = shares(valued.map((row) => [currencyOf(row), finite(row.value)]), invested);
  const byRegion = shares(valued.map((row) => [listingRegion(keyOf(row)), finite(row.value)]), invested);
  const byType = shares(valued.map((row) => [assetTypeOf(keyOf(row)) || '미분류', finite(row.value)]), invested);
  // The sector card printed 'Technology 38%' beside Korean labels everywhere else.
  const bySector = shares(valued.map((row) => { const name = sectorOf(keyOf(row)) || row.sector || ''; return [name ? sectorLabel(name) : '미분류', finite(row.value)]; }), invested);
  const top = byHolding[0];
  const topCurrency = byCurrency[0];
  const baseCurrency = String(surface?.baseCurrency || '').toUpperCase() || null;
  const holdingTier = concentrationPenaltyForWeight(top.pct);
  // With most holdings unpriced, 'QQQ 100%' is an artefact of the missing prices, not a fact.
  const shareHeld = excluded > 0 && excluded >= valued.length;
  const heldNote = `가격을 못 가져온 종목이 ${excluded}개라 아직 판단하지 않았어요(가격을 확인한 ${valued.length}종목만 계산하면 ${top.name} ${top.pct.toFixed(0)}%).`;
  // Expert review #18: the 10/15/25% tiers are this app's own bands, not a published standard —
  // labelled '내부 구간'; 10~25% is shown for reference and only above 25% reads '주의'.
  // A broad index ETF (QQQ, SPY) is many companies — 40% of it is not '한 종목' risk; it is named instead.
  const topIsEtf = assetTypeOf(top.name) === 'ETF';
  const checks = [
    { id: 'single-holding', label: '한 종목 쏠림', value: shareHeld ? '판정 보류' : `${top.name} ${thresholdText(top.pct, [HOLDING_REFERENCE_PCT, HOLDING_LINE_PCT], { unit: '%' })}`,
      status: shareHeld ? 'unknown' : holdingBand(top.pct) === 'attention' && topIsEtf ? 'info' : holdingBand(top.pct),
      detail: shareHeld ? heldNote : holdingBand(top.pct) === 'attention' && topIsEtf ? `가장 큰 보유가 ETF(${top.name})라 한 회사 쏠림은 아닙니다 — 그 ETF가 담은 지수·업종의 쏠림은 섹터 구성으로 확인합니다.` : holdingTierText(top.pct),
      basis: `내부 구간: ${HOLDING_BAND_BASIS}`, tier: holdingTier },
    { id: 'single-currency', label: '한 통화 쏠림', value: `${topCurrency.name} ${thresholdText(topCurrency.pct, [SINGLE_CURRENCY_MAX * 100], { unit: '%' })}`,
      // X10: this is the valuation (listing) currency mix. Translation risk exists only against a
      // different base currency; the companies' own revenue/cost FX exposure is not measured here.
      // Holding the base currency itself carries no translation risk, so a KRW-base 70% KRW mix is information.
      status: topCurrency.pct / 100 > SINGLE_CURRENCY_MAX ? (byCurrency.length === 1 || (baseCurrency && topCurrency.name === baseCurrency) ? 'info' : 'attention') : 'ok',
      detail: (byCurrency.length === 1
        ? (baseCurrency && topCurrency.name === baseCurrency
          ? `모든 종목이 기준 통화(${baseCurrency})로 평가돼 환산에 따른 환율 효과는 없습니다`
          : `모든 종목이 ${topCurrency.name}로 평가됩니다${baseCurrency ? ` — 기준 통화(${baseCurrency})로 환산할 때 환율 변동이 평가액 전체에 같은 방향으로 작용합니다` : ' — 기준 통화를 선언하면 환산 효과를 따로 봅니다'}`)
        : topCurrency.pct / 100 > SINGLE_CURRENCY_MAX
          ? `${topCurrency.name} 평가 자산이 절반을 넘습니다${baseCurrency && topCurrency.name !== baseCurrency ? ` — 기준 통화(${baseCurrency})로 환산한 평가액이 환율에 크게 움직입니다` : ''}`
          : '평가 통화가 한쪽으로 절반 이상 쏠리지 않았습니다') + '. 기업 매출·원가에서 생기는 환노출은 이 계산에 들어 있지 않습니다.',
      // #25: product names stay off the body text — the reference rides in `source` (rendered as a hover title).
      basis: '기준: 한 통화 50% 초과(공개 포트폴리오 도구 기본값)', source: 'Ghostfolio CurrencyClusterRiskCurrentInvestment 기본값 0.5, 2026-10-03 확인' },
    { id: 'region', label: '상장 지역 비중', value: byRegion.map((row) => `${row.name} ${row.pct.toFixed(0)}%`).join(', '), status: 'info',
      detail: '판정하지 않는 참고 비중입니다. 세계 주식 시가총액에서 북미 비중은 약 65~69%로 쓰입니다(2026-10-03 확인한 공개 포트폴리오 도구의 기본 비교 구간).', basis: '상장 시장 기준(거래소 접미사)', source: 'Ghostfolio 지역 비교 구간(rule-settings), 2026-10-03 확인' },
    { id: 'asset-type', label: '개별 주식 / ETF', value: byType.map((row) => `${row.name} ${row.pct.toFixed(0)}%`).join(', '), status: 'info',
      detail: 'ETF 비중이 높을수록 개별 기업 위험은 분산되지만, 같은 지수를 겹쳐 담으면 실제 분산은 줄어듭니다.', basis: '스크리너 분류 기준' },
    { id: 'sector', label: '섹터 비중', value: bySector.slice(0, 3).map((row) => `${row.name} ${thresholdText(row.pct, [SECTOR_LINE_PCT], { digits: 0, unit: '%' })}`).join(', '), status: 'info',
      // One sector line for this card and the criteria list beside it (concentration-bands.js); this card read its own 50%.
      detail: sectorBand(bySector[0].pct) === 'over' ? `${bySector[0].name} 섹터가 점검선 ${SECTOR_LINE_PCT}%를 넘습니다 — 업종 전체가 함께 움직일 때 영향이 큽니다.` : `한 섹터가 점검선 ${SECTOR_LINE_PCT}%를 넘지 않습니다.`, basis: SECTOR_BAND_NOTE },
    { id: 'cash', label: '현금 비중', value: cashHeld ? '환산 보류' : cash == null ? '미입력' : totalKnown ? `${(cash / finite(surface.totalAssets) * 100).toFixed(0)}%` : '비중 보류', status: cash != null && totalKnown ? 'info' : 'unknown',
      detail: cashHeld && surface?.cashInvalidCount > 0 ? `읽을 수 없는 현금 잔액 ${surface.cashInvalidCount}건이 있어 현금 합계를 계산하지 않았어요.` : cashHeld ? `${(surface?.cashConversion?.held || []).map((code) => ({ KRW: '원화', USD: '달러' }[code] || code)).join('·')} 현금을 합계 통화로 바꿀 환율이 없어, 합산하거나 비중을 계산하지 않았어요.`.trim() : cash != null && !totalKnown ? '현금은 입력됐지만 가격을 못 가져온 보유 종목이 있어 전체 대비 비중은 아직 계산하지 않았어요.' : cash != null ? '급락 때 추가 매수 여력과 생활 비상금은 별개입니다 — 비상금은 이 계좌 밖에 따로 두는 것이 일반적입니다.' : '현금을 입력하면 투자금 대비 현금 비중이 계산됩니다.', basis: '포트폴리오 설정의 현금' },
    { id: 'fees', label: '수수료 비율', value: '측정 안 함', status: 'unknown', detail: '거래 수수료 원장이 없어 계산하지 않습니다(공개 포트폴리오 도구 기준: 투자액의 1% 초과 시 주의).', basis: '원장 필요', source: 'Ghostfolio 수수료 규칙 기본값, 2026-10-03 확인' }
  ];
  return Object.freeze({
    model: PORTFOLIO_CHECKS_MODEL_VERSION,
    status: 'current',
    currency: surface?.valuationCurrency || null,
    excluded,
    invested,
    checks: Object.freeze(checks.map((check) => Object.freeze(check))),
    breakdowns: Object.freeze({ holdings: byHolding, currencies: byCurrency, regions: byRegion, types: byType, sectors: bySector })
  });
}

/**
 * 포트폴리오 얼굴의 위험 한 문장 (DESIGN §4: 위험 한 줄을 얼굴에), from the 점검 result above and the same bands. A book the
 * checks hold for its currencies is read per currency: the sector count over every holding and the largest holding inside
 * the largest currency ("달러 보유 안에서 CRM 63%"). Null without a holding.
 * @param {{ surface: object, checks?: object|null, sectorOf?: (symbol:string)=>string|null }} input
 * @returns {{ text: string, tone: 'attention'|'ok' }|null}
 */
export function portfolioRiskLine({ surface = null, checks = null, sectorOf = () => null } = {}) {
  const rows = Array.isArray(surface?.rows) ? surface.rows : [];
  if (!rows.length) return null;
  const symbolOf = (row) => String(row.symbol || row.ticker || '').toUpperCase();
  const parts = [];
  // The sector the most holdings share, by count (an unpriced holding still has its sector).
  const sectors = shares(rows.map((row) => { const name = sectorOf(holdingListingKey(row)) || row.sector || ''; return [name ? sectorLabel(name) : '', 1]; }).filter(([name]) => name), rows.length);
  const sector = sectors[0];
  if (rows.length >= 2 && sector && sector.value === rows.length) parts.push(`${rows.length}종목 모두 ${sector.name} 섹터라 업종이 함께 움직이면 한꺼번에 흔들립니다`);
  else if (rows.length >= 3 && sector && sector.pct > SECTOR_LINE_PCT) parts.push(`${rows.length}종목 중 ${sector.value}종목이 ${sector.name} 섹터입니다`);
  let top = null, scope = '';
  if (checks?.status === 'current') top = checks.breakdowns.holdings[0];
  else {
    const valued = rows.filter((row) => finite(row?.value) > 0);
    const currencyOf = (row) => String(row.convertedFrom || row.currency || '').toUpperCase() || listingCurrency(holdingListingKey(row)) || '';
    const byCurrency = shares(valued.map((row) => [currencyOf(row), finite(row.value)]), 1).filter((row) => row.name);
    const unit = byCurrency[0]?.name;
    const inUnit = valued.filter((row) => currencyOf(row) === unit);
    const total = inUnit.reduce((sum, row) => sum + finite(row.value), 0);
    top = inUnit.length >= 2 ? shares(inUnit.map((row) => [symbolOf(row), finite(row.value)]), total)[0] : null;
    if (top && new Set(rows.map(currencyOf).filter(Boolean)).size > 1) scope = `${{ USD: '달러', KRW: '원화' }[unit] || unit} 보유 안에서 `;
  }
  if (top && holdingBand(top.pct) === 'attention') parts.push(`${scope}${top.name} 한 종목이 ${thresholdText(top.pct, [HOLDING_REFERENCE_PCT, HOLDING_LINE_PCT], { unit: '%' })}로 점검선 ${HOLDING_LINE_PCT}%를 넘습니다`);
  if (!parts.length) return { text: '한 종목 비중과 한 섹터 쏠림이 점검선 아래입니다.', tone: 'ok' };
  return { text: `${parts.join('. ')}.`, tone: 'attention' };
}

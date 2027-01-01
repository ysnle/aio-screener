import type { AiClaimIssueKind, AiVerifiedClaim, IsoDay, ObservationFact, UnitKind } from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

export interface VerifyAiProseOptions {
  readonly allowedSymbols?: readonly string[];
  readonly allowedDates?: readonly string[];
  readonly numericRelativeTolerance?: number;
}

export interface AiVerificationResult {
  readonly verified: boolean;
  readonly claims: readonly AiVerifiedClaim[];
  readonly rejectedIssues: readonly AiVerifiedClaim[];
}

const TRADE_ORDER_PATTERNS: readonly { readonly re: RegExp; readonly label: string }[] = [
  { re: /(?:진입가|손절가|목표가)(?:[:은는을를이가]|으로|로)?\s*(?:약\s*)?\$?\s*[\d,]+(?:\.\d+)?/i, label: 'specific_order_price_kr' },
  { re: /(?:매수|매도|추매|손절|익절)(?:을|를)?\s*(?:하세요|하십시오|하라|권고|권합니다|추천|지시|해야\s*합니다|할\s*때입니다|(?:시점|타이밍|적기)입니다|(?:시점|타이밍)(?!\s*(?:이|은|는)?\s*(?:아닙니다|아니며|아닐|없)))/i, label: 'trade_imperative_kr' },
  { re: /(?:지금|당장)\s*(?:사세요|파세요|매수|매도|담으세요)/i, label: 'immediate_trade_order_kr' },
  { re: /비중(?:을)?\s*\d+(?:\.\d+)?\s*%\s*(?:로|으로)?\s*(?:담으|담아|늘리|늘려|줄이|줄여|맞추|맞춰|조절하|조절해|배분하|배분해)/i, label: 'sizing_instruction_kr' },
  { re: /\b(?:buy|sell|enter|short|accumulate|trim)\s+(?:at|below|above|around)\s+\$?\d+(?:,\d{3})*(?:\.\d+)?/i, label: 'specific_order_price_en' },
  { re: /\b(?:stop[\s-]?loss|price\s+target|target\s+price)\s*(?:of|at|:)?\s*\$?\d+(?:,\d{3})*(?:\.\d+)?/i, label: 'stop_or_target_en' },
  { re: /\b(?:recommend|advise|suggest)\s+(?:buying|selling|shorting|entering|exiting)\b/i, label: 'trade_recommendation_en' },
  { re: /\ballocate\s+\d+(?:\.\d+)?%\s*(?:to|into|of)/i, label: 'sizing_instruction_en' },
];

const INVENTED_ODDS_PATTERNS: readonly RegExp[] = [
  /(?:상승|하락|반등|조정|돌파|성공|실패|인하|인상|침체)?\s*(?:확률|가능성|승산)(?:은|이|은\s*약|이\s*약)?\s*(\d+(?:\.\d+)?)\s*%/gi,
  /(\d+(?:\.\d+)?)\s*%\s*(?:의\s*)?(?:확률|가능성|승산)/gi,
  /(\d+(?:\.\d+)?)\s*%\s*(?:chance|probability|odds|likelihood)\b/gi,
  /\b(?:probability|chance|odds|likelihood)\s+(?:of|is|at)?\s*(\d+(?:\.\d+)?)\s*%/gi,
];

const NON_TICKER_ACRONYMS = new Set<string>([
  'AI', 'US', 'KR', 'EU', 'UK', 'JP', 'CN', 'HK', 'TW', 'EM', 'DM', 'KS', 'KQ',
  'GDP', 'CPI', 'PCE', 'PPI', 'PMI', 'NFP', 'ISM', 'FOMC', 'FED', 'ECB', 'BOJ', 'BOK', 'SEP', 'DOT',
  'SEC', 'EDGAR', 'FRED', 'BLS', 'BEA', 'KRX', 'NYSE', 'NASDAQ', 'ECOS', 'KOSIS', 'KOSPI', 'KOSDAQ',
  'SOFR', 'IORB', 'AAII', 'YTD', 'MTD', 'WTD', 'CAGR', 'OPEC', 'IMF', 'OECD', 'QE', 'QT', 'CBOE', 'CME', 'FDA', 'DOJ',
  'OPM', 'GPM', 'NPM', 'ARR', 'NRR', 'EOD',
  'ETF', 'ETN', 'ADR', 'ADS', 'IPO', 'MNA', 'REIT', 'SPAC', 'GAAP', 'IFRS',
  'TTM', 'DCF', 'FCF', 'OCF', 'CAPEX', 'SBC', 'RPO', 'NIM', 'CET', 'EBITDA', 'EBIT',
  'EPS', 'PER', 'PBR', 'PSR', 'PEG', 'ROE', 'ROA', 'ROIC', 'WACC', 'PE', 'PB', 'PS',
  'VIX', 'OAS', 'HY', 'IG', 'CCC', 'WTI', 'DXY', 'FX', 'USD', 'KRW', 'JPY', 'EUR', 'GBP', 'CNY', 'HKD', 'TWD',
  'SPX', 'NDX', 'DJI', 'RUT', 'SOX', 'SOXX', 'RSP', 'SMH', 'TLT', 'MOVE', 'SKEW', 'PHLX',
  'RSI', 'ATR', 'ADR', 'SMA', 'EMA', 'MA', 'VCP', 'POC', 'FTD', 'RRG', 'MACD',
  'FY', 'Q1', 'Q2', 'Q3', 'Q4', 'YOY', 'QOQ', 'MOM', 'SA', 'BP', 'BPS', 'PT', 'PTS',
  'API', 'LLM', 'JSON', 'AST', 'PDF', 'URL', 'CSV', 'UTC', 'ET', 'EDT', 'EST', 'KST',
  'CEO', 'CFO', 'CTO', 'COO', 'GPU', 'CPU', 'HBM', 'DRAM', 'NAND', 'PC', 'DC', 'EV', 'AV', 'AR', 'VR',
  'AIO', 'PIT', 'FIFO', 'MAD', 'IQR', 'NO', 'OK', 'VS', 'OR', 'AND', 'NOT', 'IF', 'IN', 'ON', 'AT', 'TO',
]);

// Matches numeric figures accompanied by explicit financial units (case-insensitive, supports scale suffixes & $-10).
const FINANCIAL_NUMBER_RE =
  /(?:(\$)\s*)?([+\-−]?)\s*(\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(%p|%|bps|bp|배|x(?![a-zA-Z])|조달러|억달러|만달러|달러|조원|억원|만원|원|포인트|점|pt(?![a-zA-Z])|[TBMK](?![a-zA-Z]))?/gi;

function normalizeNumericUnitAndScale(
  dollarPrefix: boolean,
  rawUnit: string | undefined,
): { unit: UnitKind | 'any'; scale: number } {
  const u = rawUnit ? rawUnit.toLowerCase() : '';
  if (u === '조달러') return { unit: 'usd', scale: 1e12 };
  if (u === '억달러') return { unit: 'usd', scale: 1e8 };
  if (u === '만달러') return { unit: 'usd', scale: 1e4 };
  if (u === '달러') return { unit: 'usd', scale: 1 };
  if (dollarPrefix) {
    if (u === 't') return { unit: 'usd', scale: 1e12 };
    if (u === 'b') return { unit: 'usd', scale: 1e9 };
    if (u === 'm') return { unit: 'usd', scale: 1e6 };
    if (u === 'k') return { unit: 'usd', scale: 1e3 };
    return { unit: 'usd', scale: 1 };
  }
  if (!rawUnit) return { unit: 'any', scale: 1 };
  if (u === '%') return { unit: 'pct', scale: 1 };
  if (u === '%p') return { unit: 'pp', scale: 1 };
  if (u === 'bp' || u === 'bps') return { unit: 'bp', scale: 1 };
  if (u === '배' || u === 'x') return { unit: 'multiple', scale: 1 };
  if (u === '조원') return { unit: 'krw', scale: 1e12 };
  if (u === '억원') return { unit: 'krw', scale: 1e8 };
  if (u === '만원') return { unit: 'krw', scale: 1e4 };
  if (u === '원') return { unit: 'krw', scale: 1 };
  if (u === 'pt' || u === '포인트') return { unit: 'index', scale: 1 };
  if (u === 't') return { unit: 'any', scale: 1e12 };
  if (u === 'b') return { unit: 'any', scale: 1e9 };
  if (u === 'm') return { unit: 'any', scale: 1e6 };
  if (u === 'k') return { unit: 'any', scale: 1e3 };
  return { unit: 'any', scale: 1 };
}

function unitsCompatible(claimed: UnitKind | 'any', factUnit: UnitKind): boolean {
  if (claimed === 'any') return true;
  if (claimed === factUnit) return true;
  if (claimed === 'multiple' && (factUnit === 'ratio' || factUnit === 'multiple')) return true;
  if (claimed === 'pct' && factUnit === 'pct') return true;
  if (claimed === 'pp' && factUnit === 'pp') return true;
  if (claimed === 'bp' && factUnit === 'bp') return true;
  if (claimed === 'index' && (factUnit === 'index' || factUnit === 'score' || factUnit === 'price')) return true;
  if (claimed === 'usd' && (factUnit === 'usd' || factUnit === 'price')) return true;
  if (claimed === 'krw' && (factUnit === 'krw' || factUnit === 'price')) return true;
  return false;
}

function isStructuralToken(prose: string, start: number, end: number, raw: string, unit: string | undefined): boolean {
  const after = prose.slice(end, end + 6);
  const before = prose.slice(Math.max(0, start - 10), start);
  // Skip dates already validated by the date checker (YYYY-MM-DD and YYYY.MM.DD).
  if (/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(prose.slice(start, start + 10))) return true;
  if (/^[-.]\d{2}[-.]\d{2}/.test(after) || /\d{4}[-.]$/.test(before) || /\d{4}[-.]\d{2}[-.]$/.test(before)) return true;
  if (/^\s*\/\s*\d{1,2}\b/.test(after) && Number(raw) >= 1 && Number(raw) <= 12 && !unit) return true;
  if (/\/\s*$/.test(before) && !unit) return true;
  // Skip standard structural window/label numbers (e.g., 50일선, 200일선, 52주, 20거래일, 10년물, S&P 500, 10-K, 13F).
  if (!unit && /^(?:일선|주선|개월선|거래일|일째|일\s*안|주|년물|년\s|개월|분기|개\s*지표|개\s*섹터|단계|건|회|위|종목|배수|호|차|층|-K|-Q|F\b)/i.test(after)) {
    return true;
  }
  if (!unit && /(?:S&P\s*|나스닥\s*|NASDAQ\s*|코스피\s*|KOSPI\s*|FY\s*|Q)$/i.test(before)) return true;
  if (!unit && /^(?:50|100|150|200|500)$/.test(raw) && /(?:선|지수|S&P|SPX)/i.test(`${before}${after}`)) return true;
  if (!unit && /^\d{4}$/.test(raw) && Number(raw) >= 1980 && Number(raw) <= 2035) return true;
  return false;
}

function toleranceFor(decimals: number, absFact: number, relTol: number): number {
  const halfStep = 0.51 * 10 ** -decimals;
  return Math.max(halfStep, absFact * relTol);
}

/**
 * Pure deterministic claim verifier for AI-generated prose.
 * Checks:
 * 1. Forbidden trade-order imperatives (entry/stop/target prices, buy/sell orders, sizing instructions).
 * 2. Invented % probability odds (unless backed by a verified historical rate fact with sampleSize >= 10).
 * 3. Numeric claims against cited `Observation` facts (catches hallucinations, unit mismatches, sign flips).
 * 4. ISO dates (YYYY-MM-DD) against fact `asOf` dates / allowed dates.
 * 5. Ticker symbols against fact symbols / allowed symbols.
 */
export function verifyAiProse(
  prose: string,
  facts: readonly ObservationFact[],
  options: VerifyAiProseOptions = {},
): AiVerificationResult {
  const claims: AiVerifiedClaim[] = [];
  const relTol = options.numericRelativeTolerance ?? 0;

  const okNumericFacts = facts.filter(
    (f): f is ObservationFact & { observation: { kind: 'ok'; value: number; asOf: IsoDay; unit: UnitKind } } =>
      f.observation.kind === 'ok' && typeof f.observation.value === 'number' && Number.isFinite(f.observation.value),
  );

  const allowedDates = new Set<string>(options.allowedDates ?? []);
  const allowedSymbols = new Set<string>((options.allowedSymbols ?? []).map((s) => s.toUpperCase()));
  for (const fact of facts) {
    if (fact.symbol) allowedSymbols.add(fact.symbol.toUpperCase());
    if (fact.observation.kind === 'ok') {
      allowedDates.add(fact.observation.asOf);
      if (typeof fact.observation.value === 'string') {
        const dateMatches = fact.observation.value.match(/\d{4}-\d{2}-\d{2}/g);
        if (dateMatches) for (const d of dateMatches) allowedDates.add(d);
      }
    }
  }

  // 1. Forbidden trade orders
  for (const rule of TRADE_ORDER_PATTERNS) {
    const m = rule.re.exec(prose);
    if (m) {
      claims.push({
        claimText: m[0],
        kind: 'statement',
        citedFactId: null,
        verified: false,
        issue: 'trade_order',
        detail: `Forbidden trade order directive (${rule.label})`,
      });
    }
  }

  // 2. Invented % probability odds
  const oddsMatches: Array<{ text: string; value: number; start: number; end: number }> = [];
  for (const pattern of INVENTED_ODDS_PATTERNS) {
    pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(prose)) !== null) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) {
        oddsMatches.push({ text: m[0], value: val, start: m.index, end: m.index + m[0].length });
      }
    }
  }
  const seenOdds = new Set<string>();
  for (const odds of oddsMatches) {
    if (seenOdds.has(odds.text)) continue;
    seenOdds.add(odds.text);
    const backed = okNumericFacts.find(
      (f) =>
        f.isHistoricalRate === true &&
        (f.sampleSize ?? 0) >= THRESHOLDS.statistics.minRateSample &&
        f.baseRatePct !== undefined &&
        Math.abs(f.observation.value - odds.value) <= 1.0,
    );
    claims.push({
      claimText: odds.text,
      kind: 'number',
      citedFactId: backed?.id ?? null,
      verified: backed !== undefined,
      issue: backed ? null : 'invented_odds',
      detail: backed
        ? `Backed by historical rate (${backed.sampleSize} cases, base ${backed.baseRatePct}%)`
        : 'Probability % claim lacks a verified historical-rate fact (n >= 10 with base rate)',
    });
  }

  // 3. Numeric claims vs facts
  const UP_DIR_RE = /상승|올랐|오르|급등|증가|확대|\b(?:rose|gained|up|higher)\b/i;
  const DOWN_DIR_RE = /하락|내렸|내리|급락|감소|축소|\b(?:fell|dropped|down|lower)\b/i;
  FINANCIAL_NUMBER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FINANCIAL_NUMBER_RE.exec(prose)) !== null) {
    const rawFull = match[0];
    const hasDollarBefore = match[1] === '$';
    const rawSignChar = match[2] ?? '';
    const hasDollarAfter = match[3] === '$';
    const hasDollar = hasDollarBefore || hasDollarAfter;
    const numToken = match[4];
    const rawUnit = match[5];
    if (!numToken) continue;

    // Require either a unit, a dollar sign, a decimal point, or a comma-grouped number.
    const hasStrongSignal = hasDollar || rawUnit !== undefined || numToken.includes('.') || numToken.includes(',');
    if (!hasStrongSignal) continue;

    const start = match.index;
    const end = start + rawFull.length;
    if (isStructuralToken(prose, start, end, numToken, rawUnit)) continue;

    // Skip numbers inside an already-matched odds span (by character offset, never substring).
    if (oddsMatches.some((o) => start < o.end && end > o.start)) continue;

    // Avoid misreading a spaced separator dash (" - 7,301.33") as a negative sign.
    const isSpacedDashSeparator =
      rawSignChar === '-' &&
      !hasDollarBefore &&
      start > 0 &&
      /\s/.test(prose[start - 1] ?? '') &&
      /^-\s+/.test(rawFull);
    const signChar = isSpacedDashSeparator ? '' : rawSignChar;

    const cleanedRaw = Number(numToken.replace(/,/g, ''));
    if (!Number.isFinite(cleanedRaw)) continue;
    const { unit: claimedUnit, scale } = normalizeNumericUnitAndScale(hasDollar, rawUnit);
    const cleaned = cleanedRaw * scale;
    const isNeg = signChar === '-' || signChar === '−';
    const isExplicitPos = signChar === '+';
    const signedValue = isNeg ? -cleaned : cleaned;
    const decimals = numToken.includes('.') ? (numToken.split('.')[1]?.length ?? 0) : 0;

    // Check immediate trailing directional words for unsigned percentage/delta claims.
    const nearbyAfter = prose.slice(end, Math.min(prose.length, end + 16));
    const proseImpliesUp = !isNeg && !isExplicitPos && UP_DIR_RE.test(nearbyAfter) && !DOWN_DIR_RE.test(nearbyAfter);
    const proseImpliesDown = !isNeg && !isExplicitPos && DOWN_DIR_RE.test(nearbyAfter) && !UP_DIR_RE.test(nearbyAfter);

    // Search facts: exact match (magnitude + sign + unit) first, then diagnose specific mismatch.
    let matchedFact: (typeof okNumericFacts)[number] | undefined;
    let signMismatchFact: (typeof okNumericFacts)[number] | undefined;
    let unitMismatchFact: (typeof okNumericFacts)[number] | undefined;

    // Keep a comparison's two prices bound to their own explicit listing.
    const clause = prose.slice(Math.max(0, start - 100), start).split(/[\n;，,。]|\.\s/).at(-1) ?? '';
    const subject = Array.from(clause.matchAll(/\b(?:\d{6}\.(?:KS|KQ)|[A-Z]{1,5}\.[A-Z]|[A-Z]{2,5})\b/g))
      .map(m => m[0]).filter(symbol => allowedSymbols.has(symbol)).at(-1);
    const stockPrice = subject && ['any','usd','krw'].includes(claimedUnit) && /(?:종가|주가|현재가)\s*(?:는|가|은|이|:)?\s*$/.test(clause);
    for (const fact of okNumericFacts) {
      if (subject && fact.symbol && fact.symbol.toUpperCase() !== subject) continue;
      if (stockPrice && (!fact.symbol || !(/종가|주가|현재가/.test(fact.label) || fact.id.endsWith(':price')))) continue;
      const fVal = fact.observation.value;
      const fUnit = fact.observation.unit;
      const tol = toleranceFor(decimals, Math.abs(fVal), relTol) * scale;
      const absMatch = Math.abs(Math.abs(fVal) - Math.abs(signedValue)) <= tol;
      if (!absMatch) continue;

      const unitOk = unitsCompatible(claimedUnit, fUnit);
      const directionMismatch =
        (proseImpliesUp && fVal < -tol) || (proseImpliesDown && fVal > tol);
      const signOk =
        !directionMismatch &&
        ((!isNeg && !isExplicitPos) || Math.abs(fVal - signedValue) <= tol);

      if (unitOk && signOk) {
        matchedFact = fact;
        break;
      }
      if (unitOk && !signOk && !signMismatchFact) {
        signMismatchFact = fact;
      } else if (!unitOk && signOk && !unitMismatchFact) {
        unitMismatchFact = fact;
      }
    }

    if (matchedFact) {
      claims.push({
        claimText: rawFull.trim(),
        kind: 'number',
        citedFactId: matchedFact.id,
        verified: true,
        issue: null,
        detail: null,
      });
    } else if (signMismatchFact) {
      claims.push({
        claimText: rawFull.trim(),
        kind: 'number',
        citedFactId: signMismatchFact.id,
        verified: false,
        issue: 'sign_mismatch',
        detail: `Claimed ${signedValue} but fact "${signMismatchFact.id}" is ${signMismatchFact.observation.value}`,
      });
    } else if (unitMismatchFact) {
      claims.push({
        claimText: rawFull.trim(),
        kind: 'number',
        citedFactId: unitMismatchFact.id,
        verified: false,
        issue: 'unit_mismatch',
        detail: `Claimed unit "${claimedUnit}" but fact "${unitMismatchFact.id}" has unit "${unitMismatchFact.observation.unit}"`,
      });
    } else {
      const issue: AiClaimIssueKind = okNumericFacts.length === 0 ? 'missing_citation' : 'unmatched_number';
      claims.push({
        claimText: rawFull.trim(),
        kind: 'number',
        citedFactId: null,
        verified: false,
        issue,
        detail: `Number ${rawFull.trim()} does not match any provided fact`,
      });
    }
  }

  // 4. ISO dates (YYYY-MM-DD)
  const dateRe = /\b(\d{4}-\d{2}-\d{2})\b/g;
  const seenDates = new Set<string>();
  while ((match = dateRe.exec(prose)) !== null) {
    const date = match[1];
    if (!date || seenDates.has(date)) continue;
    seenDates.add(date);
    const ok = allowedDates.has(date);
    claims.push({
      claimText: date,
      kind: 'date',
      citedFactId: null,
      verified: ok,
      issue: ok ? null : 'unmatched_date',
      detail: ok ? null : `Date ${date} not present in cited facts`,
    });
  }

  // 5. Explicit ticker symbols (KR 6-digit .KS/.KQ, dot-class like BRK.B, or 2-5 uppercase ASCII)
  const symbolRe = /\b(\d{6}\.(?:KS|KQ)|[A-Z]{1,5}\.[A-Z]|[A-Z]{2,5})\b/g;
  const seenSymbols = new Set<string>();
  while ((match = symbolRe.exec(prose)) !== null) {
    const token = match[1];
    if (!token || NON_TICKER_ACRONYMS.has(token) || seenSymbols.has(token)) continue;
    seenSymbols.add(token);
    const ok = allowedSymbols.has(token);
    claims.push({
      claimText: token,
      kind: 'symbol',
      citedFactId: null,
      verified: ok,
      issue: ok ? null : 'unmatched_symbol',
      detail: ok ? null : `Symbol ${token} not present in cited facts`,
    });
  }

  const rejectedIssues = claims.filter((c) => !c.verified);
  return {
    verified: rejectedIssues.length === 0,
    claims,
    rejectedIssues,
  };
}

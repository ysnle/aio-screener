import {
  BatchAiSynthesisSchema,
  ok,
  type BatchAiSynthesis,
  type IndexCard,
  type IsoDay,
  type ObservationFact,
  type RegimeSummary,
} from '@aio/contracts';
import { verifyAiProse } from '@aio/domain';
import { roundTo } from './lib/fs-utils';

export interface MacroSnapshotFactsInput {
  readonly us10yPct?: number | null;
  readonly us10yAsOf?: IsoDay | null;
  readonly hyOasBp?: number | null;
  readonly hyOasAsOf?: IsoDay | null;
  readonly corePceYoyPct?: number | null;
  readonly corePceAsOf?: IsoDay | null;
  readonly coreCpiYoyPct?: number | null;
  readonly coreCpiAsOf?: IsoDay | null;
  readonly usdKrw?: number | null;
  readonly usdKrwAsOf?: IsoDay | null;
}

export interface BatchSynthesisDraft {
  readonly model: string;
  readonly headline: string;
  readonly whySummary: string;
  readonly regimeNarrative: string;
  readonly citedFactIds: readonly string[];
}

export type BatchAiProvider = (prompt: string) => Promise<BatchSynthesisDraft>;

/** Builds canonical, unit-tagged ObservationFact records from regime, index cards, and macro inputs. */
export function buildDailyBriefFacts(params: {
  readonly session: IsoDay;
  readonly marketRegime: RegimeSummary;
  readonly indexCards: readonly IndexCard[];
  readonly macro?: MacroSnapshotFactsInput;
}): ObservationFact[] {
  const facts: ObservationFact[] = [];

  for (const card of params.indexCards) {
    const cleanSymbol = card.symbol.replace(/^\^/, '');
    facts.push({
      id: `index:${cleanSymbol}:close`,
      label: `${card.name} 종가`,
      symbol: cleanSymbol,
      observation: ok(roundTo(card.close, 2), {
        asOf: card.asOf,
        unit: 'index',
        source: card.referenceProduct,
      }),
    });
    if (card.change1dPct !== null) {
      facts.push({
        id: `index:${cleanSymbol}:1d`,
        label: `${card.name} 1일 등락률`,
        symbol: cleanSymbol,
        observation: ok(roundTo(card.change1dPct, 2), {
          asOf: card.asOf,
          unit: 'pct',
          source: card.referenceProduct,
        }),
      });
    }
    if (card.change5dPct !== null) {
      facts.push({
        id: `index:${cleanSymbol}:5d`,
        label: `${card.name} 5일 등락률`,
        symbol: cleanSymbol,
        observation: ok(roundTo(card.change5dPct, 2), {
          asOf: card.asOf,
          unit: 'pct',
          source: card.referenceProduct,
        }),
      });
    }
    if (card.pctFrom52wHigh !== null) {
      facts.push({
        id: `index:${cleanSymbol}:from52wHigh`,
        label: `${card.name} 52주 고점 대비`,
        symbol: cleanSymbol,
        observation: ok(roundTo(card.pctFrom52wHigh, 2), {
          asOf: card.asOf,
          unit: 'pct',
          source: card.referenceProduct,
        }),
      });
    }
  }

  for (const axis of params.marketRegime.axes) {
    if (axis.value === null || axis.asOf === null) continue;
    facts.push({
      id: `regime:${axis.axis}`,
      label: `시장 상태 축: ${axis.axis}`,
      observation: ok(roundTo(axis.value, 2), {
        asOf: axis.asOf,
        unit: axis.unit,
        source: 'classifyMarketRegime',
      }),
    });
  }

  const macro = params.macro;
  if (macro) {
    if (macro.us10yPct != null && macro.us10yAsOf) {
      facts.push({
        id: 'macro:us10y',
        label: '미국 10년물 국채금리',
        observation: ok(roundTo(macro.us10yPct, 2), {
          asOf: macro.us10yAsOf,
          unit: 'pct',
          source: 'US Treasury',
        }),
      });
    }
    if (macro.hyOasBp != null && macro.hyOasAsOf) {
      facts.push({
        id: 'macro:hy_oas',
        label: '하이일드 신용 스프레드(OAS)',
        observation: ok(roundTo(macro.hyOasBp, 0), {
          asOf: macro.hyOasAsOf,
          unit: 'bp',
          source: 'ICE BofA / FRED',
        }),
      });
    }
    if (macro.corePceYoyPct != null && macro.corePceAsOf) {
      facts.push({
        id: 'macro:core_pce',
        label: '근원 PCE 전년비',
        observation: ok(roundTo(macro.corePceYoyPct, 1), {
          asOf: macro.corePceAsOf,
          unit: 'pct',
          source: 'BEA',
        }),
      });
    }
    if (macro.coreCpiYoyPct != null && macro.coreCpiAsOf) {
      facts.push({
        id: 'macro:core_cpi',
        label: '근원 CPI 전년비',
        observation: ok(roundTo(macro.coreCpiYoyPct, 1), {
          asOf: macro.coreCpiAsOf,
          unit: 'pct',
          source: 'BLS',
        }),
      });
    }
    if (macro.usdKrw != null && macro.usdKrwAsOf) {
      facts.push({
        id: 'macro:usdkrw',
        label: '원/달러 환율',
        observation: ok(roundTo(macro.usdKrw, 2), {
          asOf: macro.usdKrwAsOf,
          unit: 'krw',
          source: 'Yahoo Finance',
        }),
      });
    }
  }

  return facts;
}

/**
 * Strictly validates an AI synthesis draft against the ObservationFact ledger using
 * `@aio/domain` `verifyAiProse`. Rejects any hallucinated numbers, sign flips, unit
 * mismatches, invented % probabilities, unmatched symbols/dates, or trade orders.
 */
export function verifyBatchSynthesisDraft(
  draft: BatchSynthesisDraft,
  facts: readonly ObservationFact[],
  options?: {
    readonly allowedSymbols?: readonly string[];
    readonly allowedDates?: readonly string[];
    readonly generatedAt?: string;
  },
): BatchAiSynthesis {
  const generatedAt = options?.generatedAt ?? new Date().toISOString();
  const combined = `${draft.headline}\n${draft.whySummary}\n${draft.regimeNarrative}`;

  const factIds = new Set(facts.map((f) => f.id));
  const unknownCitations = draft.citedFactIds.filter((id) => !factIds.has(id));
  const verification = verifyAiProse(combined, facts, {
    allowedSymbols: options?.allowedSymbols,
    allowedDates: options?.allowedDates,
  });

  const rejectedReasons: string[] = [];
  for (const issue of verification.rejectedIssues) {
    rejectedReasons.push(`${issue.issue ?? 'unverified'}: "${issue.claimText}"${issue.detail ? ` (${issue.detail})` : ''}`);
  }
  for (const badId of unknownCitations) {
    rejectedReasons.push(`unknown_fact_id: "${badId}"`);
  }

  if (rejectedReasons.length > 0) {
    return BatchAiSynthesisSchema.parse({
      status: 'rejected',
      generatedAt,
      model: draft.model,
      headline: null,
      whySummary: null,
      regimeNarrative: null,
      citedFactIds: [],
      rejectedReasons,
    });
  }

  return BatchAiSynthesisSchema.parse({
    status: 'verified',
    generatedAt,
    model: draft.model,
    headline: draft.headline.trim(),
    whySummary: draft.whySummary.trim(),
    regimeNarrative: draft.regimeNarrative.trim(),
    citedFactIds: [...new Set(draft.citedFactIds)],
    rejectedReasons: [],
  });
}

function formatSignedPct(val: number): string {
  const rounded = roundTo(val, 2);
  return `${rounded >= 0 ? '+' : ''}${rounded.toFixed(2)}%`;
}

/**
 * Generates a deterministic, 100% fact-backed Korean market synthesis when no live
 * Claude batch call is available, then runs it through the exact same `verifyBatchSynthesisDraft` gate.
 */
export function buildDeterministicSynthesis(params: {
  readonly session: IsoDay;
  readonly marketRegime: RegimeSummary;
  readonly indexCards: readonly IndexCard[];
  readonly facts: readonly ObservationFact[];
  readonly generatedAt: string;
  readonly v1Headline?: string | null;
}): BatchAiSynthesis {
  const { marketRegime, indexCards, facts, generatedAt } = params;
  const counts = marketRegime.counts;
  const citedFactIds: string[] = [];

  const cardSnippets: string[] = [];
  for (const card of indexCards.slice(0, 4)) {
    if (card.asOf !== params.session || card.change1dPct === null) continue;
    const cleanSymbol = card.symbol.replace(/^\^/, '');
    cardSnippets.push(`${card.name} ${formatSignedPct(card.change1dPct)}`);
    citedFactIds.push(`index:${cleanSymbol}:1d`);
  }

  const breadthAxis = marketRegime.axes.find((a) => a.axis === 'breadth');
  const vixAxis = marketRegime.axes.find((a) => a.axis === 'volatility');
  const creditAxis = marketRegime.axes.find((a) => a.axis === 'credit');

  const regimeParts: string[] = [];
  if (breadthAxis && breadthAxis.value !== null && breadthAxis.asOf !== null) {
    regimeParts.push(`시장 폭 ${roundTo(breadthAxis.value, 1).toFixed(1)}%`);
    citedFactIds.push('regime:breadth');
  }
  if (vixAxis && vixAxis.value !== null && vixAxis.asOf !== null) {
    regimeParts.push(`VIX ${roundTo(vixAxis.value, 2).toFixed(2)}`);
    citedFactIds.push('regime:volatility');
  }
  if (creditAxis && creditAxis.value !== null && creditAxis.asOf !== null) {
    regimeParts.push(`신용 스프레드 ${roundTo(creditAxis.value, 0).toFixed(0)}bp`);
    citedFactIds.push('regime:credit');
  }

  const headlineBase = params.v1Headline?.trim() || `미국장 종가 기준 시장 상태는 ${marketRegime.verdict}입니다.`;
  const whySummary =
    cardSnippets.length > 0
      ? `${params.session} 기준 ${cardSnippets.join(', ')} 마감했습니다.`
      : `${params.session} 기준 주요 지수의 당일 등락률은 확인되지 않았습니다.`;
  const regimeNarrative =
    `6개 축 판정 결과 양호 ${counts.favorable}개 지표, 중립 ${counts.neutral}개 지표, 부담 ${counts.burden}개 지표입니다.` +
    (regimeParts.length > 0 ? ` 주요 근거는 ${regimeParts.join(', ')} 수준입니다.` : '');

  const draft: BatchSynthesisDraft = {
    model: 'deterministic-facts-v1',
    headline: headlineBase,
    whySummary,
    regimeNarrative,
    citedFactIds,
  };

  return verifyBatchSynthesisDraft(draft, facts, {
    allowedDates: [params.session],
    allowedSymbols: indexCards.map((c) => c.symbol.replace(/^\^/, '')),
    generatedAt,
  });
}

/**
 * Runs a batch Claude synthesis call via an injected provider and gates the result
 * through `verifyBatchSynthesisDraft`. Rejects outputs containing hallucinations or trade directives.
 */
export async function runBatchClaudeSynthesis(params: {
  readonly session: IsoDay;
  readonly marketRegime: RegimeSummary;
  readonly facts: readonly ObservationFact[];
  readonly provider: BatchAiProvider;
  readonly allowedSymbols?: readonly string[];
  readonly allowedDates?: readonly string[];
  readonly generatedAt?: string;
}): Promise<BatchAiSynthesis> {
  const generatedAt = params.generatedAt ?? new Date().toISOString();
  const prompt = [
    `기준일: ${params.session}`,
    `시장 상태 판정: ${params.marketRegime.verdict}`,
    '아래 검증된 사실(facts)에 있는 수치·날짜·종목만 사용해 한국어로 간결하게 요약하세요.',
    '매수/매도/손절/목표가/비중 지시나 근거 없는 확률(%)은 절대 금지입니다.',
    JSON.stringify(params.facts),
  ].join('\n');

  try {
    const draft = await params.provider(prompt);
    return verifyBatchSynthesisDraft(draft, params.facts, {
      allowedSymbols: params.allowedSymbols,
      allowedDates: [params.session, ...(params.allowedDates ?? [])],
      generatedAt,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return BatchAiSynthesisSchema.parse({
      status: 'unavailable',
      generatedAt,
      model: null,
      headline: null,
      whySummary: null,
      regimeNarrative: null,
      citedFactIds: [],
      rejectedReasons: [`provider_error: ${reason}`],
    });
  }
}

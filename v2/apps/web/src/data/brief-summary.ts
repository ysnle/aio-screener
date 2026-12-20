import type { DailyBrief } from '@aio/contracts';
import { atReadTime, latestCompletedSession } from '@aio/domain';

type SummaryInput = Pick<DailyBrief, 'session' | 'freshness' | 'generatedAt' | 'batchAiSynthesis' | 'facts'>;

// Verification covers the prose and facts at build time, not the reading date.
export function briefSummary(brief: SummaryInput, now: number) {
  const { batchAiSynthesis: draft, session } = brief;
  const fallback = { draft: null, label: session + ' 기준 · 대체 요약' };
  const generated = Date.parse(draft.generatedAt ?? '');
  if (draft.status !== 'verified' || !draft.model?.trim() || !draft.headline?.trim() ||
      !draft.whySummary?.trim() || !draft.regimeNarrative?.trim() || !draft.citedFactIds.length ||
      !Number.isFinite(generated) || generated > now || generated > Date.parse(brief.generatedAt) ||
      latestCompletedSession('US', generated)?.date !== session ||
      atReadTime(brief.freshness, session, now) !== 'fresh') return fallback;
  const dates: string[] = [];
  for (const id of draft.citedFactIds) {
    const observation = brief.facts.find(f => f.id === id)?.observation;
    if (observation?.kind !== 'ok' || observation.asOf > session) return fallback;
    dates.push(observation.asOf);
  }
  dates.sort();
  const range = dates[0] === dates.at(-1) ? dates[0] : dates[0] + ' ~ ' + dates.at(-1);
  const source = draft.model === 'deterministic-facts-v1' ? '규칙 기반 요약' : 'AI 해설';
  return { draft, label: source + ' · 근거 자료 ' + range };
}

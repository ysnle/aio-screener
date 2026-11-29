// The counted base rates of a rally reading's stage (rally-attempt.js rallyAttemptRead), kept off the screens' first load:
// the method fold and the AI packet ask for them.
import { baseRate, baseRateFactLine } from '../../shared/base-rate.js';

// The base rates each stage carries, as the sources counted them (baseRate: a sample count and an outcome definition, or
// no record). 2111350526986313813: the outcome is the next session's open to its intraday high, not the close.
// 2125236108904575008: S&P 500 days up 4.5% or more since 1950 (the reply's count). 2032423231362314290: the 20 largest
// S&P 500 up days since 1950 (article of 2026-03). The follow-through and leader stages have no counted record yet.
export const RALLY_STAGE_BASE_RATES = Object.freeze({
  attempt: Object.freeze([
    baseRate({ id: '2111350526986313813', event: 'VIX 하루 +20% 이상 급등', outcome: '다음 거래일 S&P 500 시가→장중 고가 +0.5% 이상(종가 아님)',
      period: '1996~2026-06', cases: 117, sharePct: 75, subperiods: [{ period: '2020년 이후', cases: 36, sharePct: 86 }] }),
    baseRate({ id: '2125236108904575008', event: 'S&P 500 하루 +4.5% 이상', outcome: '다음 거래일 상승', period: '1950~2026-11', cases: 36, hits: 14 }),
    baseRate({ id: '2125236108904575008', event: 'S&P 500 하루 +4.5% 이상', outcome: '그날 지수가 고점 대비 -5% 이상 아래', period: '1950~2026-11', cases: 36, hits: 36 }),
    baseRate({ id: '2032423231362314290', event: 'S&P 500 최대 상승일 20개', outcome: '약세장 안에서 나옴', period: '1950~2026-03', cases: 20, hits: 18 })
  ].filter(Boolean)),
  confirmed: Object.freeze([]),
  leaders: Object.freeze([])
});

/** The records of the stage a rally reading is in (the leader stage once leaders confirmed it); [] outside one. */
export function rallyStageBaseRates(read, leaders = null) {
  const stage = read?.phase === 'confirmed' && leaders?.state === 'leaders' ? 'leaders' : read?.phase;
  return RALLY_STAGE_BASE_RATES[stage] || [];
}

/** The stage's base rates as fact lines for the AI packet (baseRateFactLine). */
export function rallyBaseRateFactLines(read, leaders = null) {
  return rallyStageBaseRates(read, leaders).map(baseRateFactLine).filter(Boolean);
}

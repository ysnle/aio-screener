// The clause the 오늘 Korea line adds when the KOSPI session should be read apart from the US tally. Only 오늘 (lazy) reads
// it, so it stays out of the boot module kr-index-record.js.
import { koreaMoveRecord, koreaRecordText, KR_SHOCK_TAIL_PCT } from '../../briefing/market-read.js';
import { RULES } from '../../rules/thresholds.js';

/**
 * A move rare in AIO's own KOSPI record (1- or 5-session, outer KR_SHOCK_TAIL_PCT) on the shown session is named with that
 * record; otherwise a 5-session change of at least RULES.briefing.krSeparate5dPct either way. '' when neither holds.
 */
export function krSeparateCheckTone(history, kospi, { now = Date.now() } = {}) {
  if (!kospi) return '';
  const record = koreaMoveRecord(history, { now });
  const rare = record?.extreme && record.date === kospi.date ? koreaRecordText(record, { maxTail: KR_SHOCK_TAIL_PCT }) : '';
  if (rare) return ` — 코스피 변화가 ${rare}라 미국장과 따로 확인할 구간입니다.`;
  if (kospi.d5 == null || Math.abs(kospi.d5) < RULES.briefing.krSeparate5dPct) return '';
  return kospi.d5 < 0 ? ' — 5거래일 낙폭이 커 미국장과 따로 확인할 구간입니다.' : ' — 5거래일 상승 폭이 커 미국장과 따로 확인할 구간입니다.';
}

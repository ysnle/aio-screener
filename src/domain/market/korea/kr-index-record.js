// The two Korean index cards disagreed — 시장 상태 read "최근 21개 한국 거래일
// -21.0%" with no day figure, the chart tab "하루 -7.6%, 20거래일 -19.6%" with no rarity — while the briefing called the
// same day a record. Both cards now read one record per index: the 1- and 5-session change and, when it sits in the
// tail (KR_SHOCK_TAIL_PCT), its position in AIO's own record — the briefing's koreaMoveRecord for either index (exact KRX
// session spans, the last 252 changes). One month is KR_MONTH_SESSIONS everywhere.
// The 오늘 clause on the same record is kr-separate-check.js (lazy).
import { koreaRecordText, KR_SHOCK_TAIL_PCT } from '../../briefing/market-read.js';
import { signedText } from '../../shared/number.js';

export const KR_MONTH_SESSIONS = 20;
const signed = (value) => `${signedText(value, 1)}%`;

/** "하루 -7.6% · 5거래일 -18.4%(최근 252거래일 기록에서 하루 하위 2%·5거래일 최저)" — record only in the tail. */
export function krIndexMoveText(record) {
  if (!record || record.d1 == null) return '';
  const rare = koreaRecordText(record, { maxTail: KR_SHOCK_TAIL_PCT });
  return `하루 ${signed(record.d1)}${record.d5 != null ? `, 5거래일 ${signed(record.d5)}` : ''}${rare ? `(${rare})` : ''}`;
}

/**
 * A Korean index card's one clause for what is unusual: the 5-session move when it sits in the record's tail
 * (KR_SHOCK_TAIL_PCT), else the day's, as "5거래일 +17.1%, 1년 중 2번째로 큰 상승"; '' when neither is rare.
 */
export function krIndexUnusualClause(record) {
  const pick = [[record?.rec5, record?.tail5, record?.d5, '5거래일'], [record?.rec1, record?.tail1, record?.d1, '하루']]
    .find(([rec, tail, move]) => rec?.pct != null && tail != null && tail <= KR_SHOCK_TAIL_PCT && Number.isFinite(move));
  if (!pick) return '';
  const [rec, , move, label] = pick;
  const span = rec.n >= 240 ? '1년' : `최근 ${rec.n}거래일`;
  const up = move > 0;
  const rank = up ? (rec.highest ? 1 : rec.highRank) : (rec.lowest ? 1 : rec.lowRank);
  const word = up ? '상승' : '하락';
  const where = rank === 1 ? `${span} 중 가장 큰 ${word}` : rank ? `${span} 중 ${rank}번째로 큰 ${word}`
    : `${span} 기록 ${up ? `상위 ${Math.max(1, 100 - rec.pct)}%` : `하위 ${Math.max(1, rec.pct)}%`}`;
  return `${label} ${signed(move)}, ${where}`;
}

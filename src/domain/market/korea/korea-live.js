// The KRX session trading now (A-06), said on 시장 상태 › 한국 before the last close's head. Its own module: 오늘 reads the
// Korean close through korea-session-read.js and its own cells, so the live sentence loads only with the 한국 view.
import { buildCloseSeries } from '../session/close-series.js';
import { claim, say, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { KOREA_LINK_WORDS as W } from '../../content/korea-link-words.js';

/**
 * The KRX session trading now, said before any close (A-06: at 10:00 KST on 12/11 the 한국 view led with "12/10 코스피가
 * 올랐고" while the KOSPI traded -4%). `live`: { kospi, kosdaq } quote models of the regular session (daily-loop.js
 * koreaQuoteChip with basis 'live': { date, time, pct }); `phase`: session-phase.js krxSessionPhase at the read. Only a
 * quote dated after the newest KOSPI close counts. Its moment is in the sentence, so it never reads as a close.
 * @returns {{date: string, at: string, said: object}|null}
 */
export function koreaLiveSaid({ history = [], live = null, phase = null } = {}) {
  const k = live?.kospi;
  if (k?.basis !== 'live' || !k.date || !k.time || !Number.isFinite(k.pct)) return null;
  if (phase !== 'open' && phase !== 'after' && phase !== 'closed') return null;
  const lastClose = buildCloseSeries(history, 'kospi', { market: 'KR' }).filter((point) => Number(point.value) > 0).at(-1)?.date || '';
  if (k.date <= lastClose) return null;
  const q = live?.kosdaq?.basis === 'live' && live.kosdaq.date === k.date && Number.isFinite(live.kosdaq.pct) ? live.kosdaq : null;
  // The cells' two-decimal change (오늘's 한국장 cells print the same quote).
  const c = (subject, label, model) => claim({ subject: `${subject}:live`, measure: 'changeLive', asOf: model.date, figures: [{ value: model.pct, unit: 'pct', digits: 2, basis: 'change1d', label }] });
  return { date: k.date, at: k.time, said: say(W.live, { day: shortDate(k.date), at: k.time, state: phase === 'open' ? '진행 중' : '마감 직후(종가 집계 전)',
    k: c('kospi', '코스피', k), q: q ? say(W.liveKosdaq, { q: c('kosdaq', '코스닥', q) }) : NOTHING }) };
}

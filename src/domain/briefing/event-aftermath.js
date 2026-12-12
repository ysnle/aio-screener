// Two readings under 주요 발표 요약.
//   eventAftermath — after a market-wide release (FOMC, a core mover's report), where money went over the next two or
//     three completed sessions: technology (Nasdaq 100) vs defensives (staples, utilities, health care) vs the broad
//     market (equal-weight S&P 500 and the Russell 2000), each against the S&P 500. Three outcomes: 기술로 복귀,
//     방어 지속, 전체 확산 — or no clear direction. With the FRED history, `rates` is the bond, credit and dollar response
//     over the same two closes, judged by cross-asset-relations (a FRED leg only when observed on both dates).
//   beatButFell — among recent reports that beat the EPS estimate, how many closed lower on the first session that could
//     trade on them, beside the same share for all reports ('호재 무반응').
// Both are context lines; neither feeds a verdict or a score.
import { buildCloseSeries, closeBasis } from '../market/session/close-series.js';
import { figureSurprise, releaseSession } from './event-briefs.js';
import { eventRateResponse } from '../macro/cross-asset-relations.js';

export const AFTERMATH_RULE = Object.freeze({ sessions: 3, minSessions: 2, leadPp: 1 });
const GROUPS = Object.freeze([
  { id: 'tech', label: '기술', fields: ['ndx'] },
  { id: 'defensive', label: '방어 업종', fields: ['xlp', 'xlu', 'xlv'] },
  { id: 'broad', label: '동일가중·소형', fields: ['rsp', 'rut'] },
]);

const round1 = (value) => Math.round(value * 10) / 10;

/** Pure: the three relative flows after a release. `release` is { publishedAt, dateOnly, label }. */
export function eventAftermath(history = [], release = {}, { rule = AFTERMATH_RULE, macroHistory = null } = {}) {
  const session = releaseSession(release.publishedAt, { dateOnly: !!release.dateOnly });
  if (!session) return null;
  const through = closeBasis(history);
  const spx = buildCloseSeries(history, 'spx', { through });
  // The base close is the last one before the market could trade on the release.
  const baseIndex = spx.findLastIndex((point) => (session.afterClose ? point.date <= session.releaseDate : point.date < session.releaseDate));
  if (baseIndex < 0) return null;
  const after = spx.slice(baseIndex + 1, baseIndex + 1 + rule.sessions);
  if (after.length < rule.minSessions) return null;
  const base = spx[baseIndex]; const end = after.at(-1);
  const move = (field) => {
    const series = buildCloseSeries(history, field, { through });
    const from = series.find((point) => point.date === base.date); const to = series.find((point) => point.date === end.date);
    return from && to ? (to.value / from.value - 1) * 100 : null;
  };
  const spxMove = (end.value / base.value - 1) * 100;
  const groups = GROUPS.map((group) => {
    const moves = group.fields.map(move).filter(Number.isFinite);
    if (moves.length !== group.fields.length) return null;
    const mean = moves.reduce((sum, value) => sum + value, 0) / moves.length;
    return { id: group.id, label: group.label, pct: round1(mean), relPp: round1(mean - spxMove) };
  });
  if (groups.some((group) => !group)) return null;
  const [tech, defensive, broad] = groups;
  const lead = [...groups].sort((a, b) => b.relPp - a.relPp)[0];
  // The broad market leading a falling S&P 500 is money leaving the large caps, not a broadening rally.
  const outcome = lead.relPp < rule.leadPp ? null : lead.id === 'tech' ? '기술로 복귀' : lead.id === 'defensive' ? '방어 지속' : broad.pct > 0 ? '전체 확산' : '대형주 밖으로 이동';
  const signed = (value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}%p`;
  const fredBp = (key) => {
    const rows = macroHistory?.series?.[key]?.observations || [];
    const from = rows.find(([date]) => date === base.date)?.[1]; const to = rows.find(([date]) => date === end.date)?.[1];
    return Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) * 100) : null;
  };
  const dxy = move('dxy');
  const rates = macroHistory ? eventRateResponse({ dgs2: fredBp('dgs2'), dgs10: fredBp('dgs10'), breakeven10: fredBp('breakeven10'), realYield10: fredBp('realYield10'), hyOas: fredBp('hyOas'), dxy: dxy == null ? null : round1(dxy), broad: broad.pct }) : null;
  return {
    from: base.date, to: end.date, sessions: after.length, spx: round1(spxMove), groups, outcome, rates,
    text: `${release.label ? `${release.label} 뒤` : '발표 뒤'} ${after.length}거래일, S&P 500 대비 기술 ${signed(tech.relPp)}, 방어 업종 ${signed(defensive.relPp)}, 동일가중·소형 ${signed(broad.relPp)} — ${outcome || '한쪽으로 쏠리지 않음'}.`,
  };
}

/**
 * 뉴스 › 발표's head (DESIGN §6.1-1): the beatButFell record in two figures and what it says about the season — most
 * beats closing lower is a market where a good quarter alone does not hold the price up; otherwise the beats held. The
 * full counts with the all-report base stay the block's own rows.
 */
export function beatButFellSaid(beats) {
  if (!beats?.beats) return '';
  const most = beats.fell * 2 > beats.beats;
  return most
    ? `숫자가 좋아도 주가가 받쳐지지 않는 실적 시즌입니다. 예상을 넘긴 실적 ${beats.beats}건 중 ${beats.fell}건이 발표 뒤 첫 거래일에 내렸습니다.`
    : `좋은 숫자가 주가로 이어지는 실적 시즌입니다. 예상을 넘긴 실적 ${beats.beats}건 중 ${beats.beats - beats.fell}건이 발표 뒤 첫 거래일에 올랐습니다.`;
}

/**
 * 뉴스 › 발표's head on any season, not only one with eight beats: the beat record when beatButFell has one, else the
 * first-session reactions of the reports themselves (which way most closed), else that none has a reaction yet. Without
 * it the view fell back to 주요's day line (12/11: the mixed-day tilt clause stood as the head of both views).
 */
export function releasesHeadSaid(briefs = []) {
  const beats = beatButFell(briefs);
  if (beats) return beatButFellSaid(beats);
  const reports = (briefs || []).filter((brief) => brief && brief.kind !== 'fomc' && brief.kind !== 'macro');
  if (!reports.length) return '';
  const moves = reports.map((brief) => (brief?.reaction?.basis === 'latest-trade' ? null : brief?.reaction?.firstPct)).filter((pct) => Number.isFinite(pct) && pct !== 0);
  if (!moves.length) return `최근 실적 발표 ${reports.length}건은 아직 첫 거래일 반응 전입니다.`;
  const up = moves.filter((pct) => pct > 0).length, down = moves.length - up;
  if (up * 2 > moves.length) return `발표 뒤 첫 거래일에 오른 실적이 많았습니다. 반응이 나온 ${moves.length}건 중 ${up}건이 올랐습니다.`;
  if (down * 2 > moves.length) return `발표 뒤 첫 거래일에 내린 실적이 많았습니다. 반응이 나온 ${moves.length}건 중 ${down}건이 내렸습니다.`;
  return `발표 뒤 첫 거래일 반응이 오른 쪽과 내린 쪽으로 갈렸습니다. 반응이 나온 ${moves.length}건 중 ${up}건이 올랐습니다.`;
}

/** Pure: the share of EPS beats that closed lower on the first session after the report, beside the share for all reports. */
export function beatButFell(briefs = [], { minBeats = 8 } = {}) {
  const rows = (briefs || []).filter((brief) => brief?.kind !== 'fomc' && brief?.kind !== 'macro').map((brief) => {
    // The comparison the briefing line prints (figureSurprise) — an annual or 9-month row is not a beat.
    const figures = brief.figures || [];
    const pct = figures.filter((item) => item?.metric === 'eps_diluted').map((item) => figureSurprise(item, figures, { provisional: brief.status === 'provisional' })?.pct).find(Number.isFinite);
    // The first full session that traded on the report — an after-hours print (basis 'latest-trade') is not a close.
    const reaction = brief?.reaction?.basis === 'latest-trade' ? null : brief?.reaction?.firstPct;
    return pct != null && Number.isFinite(reaction) ? { beat: pct > 0, fell: reaction < 0 } : null;
  }).filter(Boolean);
  const beats = rows.filter((row) => row.beat);
  if (beats.length < minBeats) return null;
  const fell = beats.filter((row) => row.fell).length;
  const allFell = rows.filter((row) => row.fell).length;
  const showRates = beats.length >= 10;
  const share = showRates ? Math.round(fell / beats.length * 100) : null;
  const base = showRates ? Math.round(allFell / rows.length * 100) : null;
  const smallSample = showRates && beats.length < 30 ? ' 호재 사례 표본이 적습니다.' : '';
  return {
    beats: beats.length, fell, share, reports: rows.length, allFell, base,
    text: `수집한 실적 발표 중 추정치를 넘긴 ${beats.length}건에서 발표를 반영한 첫 거래일 종가가 하락한 경우는 ${fell}건${showRates ? `(${share}%)` : ''}, 전체 ${rows.length}건에서는 ${allFell}건${showRates ? `(${base}%)` : ''}입니다.${smallSample}`,
  };
}

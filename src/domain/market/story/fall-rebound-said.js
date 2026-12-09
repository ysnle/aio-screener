// The fall and rebound blocks' tie sentences (시장 지수 › 지난 하락과 비교, 반등 추적; 오늘 quotes them through
// market-story.js). Words only, no chart engine: the home face reads them without loading the chart analysis.
import { withTopicParticle } from '../../content/korean-particle.js';

// The fall-standings indexes by their short face names (DESIGN §3).
const FALL_NAMES = Object.freeze({ ndx: '나스닥 100', spx: 'S&P 500', sox: '반도체(SOX)', kospi: '코스피' });

/**
 * 시장 지수 › 지난 하락과 비교: the block's reading before its lines — which index's fall is deep among its own past falls
 * (rank in the top third of the past falls) and so where this fall's weight sits. No figure. '' without standings.
 * @param {Array<{id:string, label:string, rank:number, total:number}>} standings market-story.js fallStandings rows
 */
export function fallDepthSaid(standings) {
  const rows = (Array.isArray(standings) ? standings : []).filter((row) => Number.isFinite(row?.rank) && Number.isFinite(row?.total) && row.total >= 3);
  if (!rows.length) return '';
  const deep = rows.filter((row) => row.rank / row.total <= 1 / 3).map((row) => FALL_NAMES[row.id] || row.label);
  if (!deep.length) return '과거 하락들과 견주면 어느 지수도 깊은 편이 아니라, 이번 하락은 흔한 조정 크기입니다.';
  if (deep.length === rows.length) return `과거 하락들과 견주면 ${deep.join('·')} 모두 깊은 편이라, 흔한 조정보다 큰 하락입니다.`;
  return `과거 하락들과 견주면 ${withTopicParticle(deep.join('·'))} 깊은 편이고 나머지는 중간 이하라, 이번 하락의 무게는 ${deep.join('·')} 쪽에 실려 있습니다.`;
}

/**
 * 시장 지수 › 반등 추적: the clause after the tracker's head that ties it to the cards above (the lead says the trend is
 * not confirmed until an index clears its prior high). '' for a failed rebound (its word says so).
 */
export function reboundTieSaid(track) {
  if (!track || track.state === 'failed') return '';
  // A confirmation whose gain was given back is not a step up (rally-attempt.js `eroded`; 12/8).
  if (track.confirm?.met && track.confirm.eroded) return '확인 상승일 뒤 오른 폭을 모두 내줘 반등은 다시 확인이 필요하고, 남은 확인은 직전 고점 돌파입니다.';
  return track.confirm?.met ? '확인 상승일이 나와 반등이 한 단계 올라섰고, 남은 확인은 직전 고점 돌파입니다.'
    : "확인 상승일 전이라, 위 카드들의 '추세 확인 전'과 같은 자리입니다.";
}

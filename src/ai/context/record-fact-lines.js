// The records the screens draw, as fact lines for the AI packets and tools. Only the chat and the per-screen AI reading
// read these, so they live with the chat: in the domain modules they would ride in the chunks the 시장 상태 route loads
// after boot and count against its post-boot lazy budget.
import { RALLY_STAGE_NAMES } from '../../domain/market/regime/rally-stages.js';
import { vixBandRiskLine, vixBandCountText, vixBandDrawdownText, vixBandSince } from '../../domain/market/signal/vix-band-record.js';

const pct = (value) => `${Math.round(Number(value))}%`;

/** The rebound ladder: the position, each known stage, the two exit/return rules. */
export function rallyStageFactLines(ladder) {
  if (!ladder) return [];
  const known = ladder.stages.filter((row) => row.known);
  return [
    `반등 단계(규칙으로 정함, 단계 이름 바꾸지 말 것): ${ladder.at ? RALLY_STAGE_NAMES[ladder.at] : '없음'} — ${known.map((row) => `${row.name} ${row.label}${row.value ? `(${row.value})` : ''}`).join('; ')}`,
    ...[ladder.rules.vol, ladder.rules.sma].filter(Boolean).map((rule) => `이탈·복귀 규칙 ${rule.name}(${rule.rule}): ${rule.text}`)
  ];
}

/**
 * The VIX band record as frequency lines (the scenario_record tool's `vix`): the up share with its median and 5th
 * percentile, then the drawdown share, both on the same cases as the screen's risk line. Counts are in 번: the answer
 * filter reads 회·번·차례 as a count and drops 개. `date` is the VIX close's day.
 */
export function vixBandFrequencyLines(record, { date = null } = {}) {
  const line = vixBandRiskLine(record);
  if (!line) return [];
  if (line.state === 'missing' || line.state === 'thin') return [line.text];
  const { risk, baseRisk } = record;
  const head = `VIX ${record.vix.toFixed(1)}(${date ? `${date} 종가, ` : ''}${record.label || record.band.label} 구간)`;
  return [`${head}: ${vixBandSince(record)}${record.horizon}거래일 뒤 오른 경우 ${pct(risk.upShare)} (${vixBandCountText(record, risk.upCases, '번')}, 평소 ${pct(baseRisk.upShare)}), 중앙값 ${risk.median}%, 나쁜 쪽 5% ${risk.p05}% 이하`,
    `${head}: ${vixBandSince(record)}이런 날 뒤 ${vixBandDrawdownText(record, '번')}`];
}

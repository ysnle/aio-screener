// v59.44 (owner 2026-10-30, "요즘 주식 시장은 반도체 OF 반도체야"): how the AI supply chain moved, group by group, for the
// user whose holdings sit there. The groups are the 테마 screen's own sub-themes (root.THEME_MAP) of the semiconductor,
// AI-infrastructure and photonics themes; each is the median of its US members' returns from the screener rows (the
// same closes the screener ranks). Observed returns only — no label of what the move means.
import { median as sharedMedian } from '../themes/theme-medians.js';
import { readNumber as finite, signedText } from '../shared/number.js';
import { readRowNumber } from '../../data/contracts/screener.js';

// The market's leaders (주도 영역, AI·반도체) as themes. Not the AI capex chain of market-flow.js
// (AI_CAPEX_CHAIN_THEMES: power and utilities too) — a different question, a different set.
export const LEADER_THEMES = Object.freeze(['semiconductor', 'ai_infra', 'photonics']);
export const AI_CHAIN_MIN_MEMBERS = 3;
/** v60.50: the leaders' listings — every ticker in a sub-theme of LEADER_THEMES (the groups aiChainFlow reads). */
export function leaderMembers(themes = []) {
  return new Set((Array.isArray(themes) ? themes : []).filter((theme) => LEADER_THEMES.includes(theme?.id))
    .flatMap((theme) => (theme.subThemes || []).flatMap((sub) => sub?.tickers || [])).map((sym) => String(sym).toUpperCase()));
}

// The leaders' members against every other theme's (the v60.50 '주도 대 나머지' bars) left 테마와 섹터 in v60.72: the
// leaders-against-the-broad-market reading is 시장 상태's opening (market-story.js OPENING_INDEXES, the diagnosis), the
// members' depth from the high is 시장 폭's (breadth/stock-falls.js), and each theme's standing near its high or low is
// the evidence table's (sector-evidence.js extremesOf).

// Boundary contract: the medians take the 1-month return the screener readiness contract allows in a calculation.
const ret1m = (row) => readRowNumber(row, 'ret1m', 'calculation');

// The shared theme median (theme-medians.js), unrounded: every rule downstream (a layer's price direction against the
// ±5% line, the layers counted down, the price state) decides on the exact value, and only the printed text rounds
// (-4.96% prints -5.0% but is not past -5%).
const median = (values) => sharedMedian(values);
const signed = (value) => signedText(value, 1, '%');

/** Groups sorted weakest first over one month, and one sentence of counts. */
// v59.45 (pipeline review P21-CHAIN-01): with `session` (the screener's US factor session, the date the block prints),
// only rows measured on that session enter a median — a row left on an older session is another period. Each group keeps
// how many of its US listings were measured (`measured` of `listed`).
export function aiChainFlow({ themes = [], rows = [], session = null } = {}) {
  const bySymbol = new Map((Array.isArray(rows) ? rows : []).filter((row) => row?.sym).map((row) => [String(row.sym).toUpperCase(), row]));
  const groups = [];
  for (const theme of Array.isArray(themes) ? themes : []) {
    if (!LEADER_THEMES.includes(theme?.id)) continue;
    for (const sub of theme.subThemes || []) {
      const listed = [...new Set((sub?.tickers || []).map((sym) => String(sym).toUpperCase()))].map((sym) => bySymbol.get(sym)).filter((row) => row && !/\.K[SQ]$/.test(row.sym));
      const members = listed.filter((row) => (!session || row.factorSessionDate === session) && finite(row.ret1d) != null && ret1m(row) != null);
      if (members.length < AI_CHAIN_MIN_MEMBERS) continue;
      groups.push({ id: `${theme.id}:${sub.name}`, name: sub.name, measured: members.length, listed: listed.length, ret1d: median(members.map((row) => row.ret1d)), ret5d: median(members.map((row) => row.ret5d)), ret1m: median(members.map(ret1m)),
        members: members.map((row) => ({ sym: row.sym, name: row.name || row.sym, ret1d: finite(row.ret1d), ret1m: ret1m(row) })).sort((a, b) => a.ret1m - b.ret1m) });
    }
  }
  groups.sort((a, b) => a.ret1m - b.ret1m);
  if (!groups.length) return { groups, reading: '' };
  const down1d = groups.filter((group) => group.ret1d < 0).length;
  const down1m = groups.filter((group) => group.ret1m < 0).length;
  const weakest = groups.slice(0, 2).map((group) => `${group.name} ${signed(group.ret1m)}`).join(', ');
  const reading = down1d === groups.length && down1m === groups.length
    ? `AI 공급망 ${groups.length}개 묶음이 지난 거래일과 한 달 모두 내렸습니다. 한 달 가장 약한 곳은 ${weakest}입니다.`
    : `AI 공급망 ${groups.length}개 묶음 중 ${down1d}개가 지난 거래일에 내렸고, 한 달로 보면 ${down1m}개가 내렸습니다. 한 달 가장 약한 곳은 ${weakest}입니다.`;
  return { groups, reading, down1d, down1m };
}

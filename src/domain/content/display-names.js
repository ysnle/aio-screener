// The display names of _artifacts/ux-audit-20261202/DESIGN.md §3: one place defines what a screen calls an index, a fund,
// a theme median, a factor tally, the rebound, and the AI block. Screens import these instead of writing their own; the
// banned spellings below are what scripts/ci-display-names-check.mjs (source) and scripts/ci-screen-structure-check.mjs
// (rendered text) look for. No imports and no side effects: safe to load lazily from any screen.

// Indexes by their close-history field (history.json). An index's value is named by the index.
export const INDEX_NAMES = Object.freeze({ sox: '반도체(SOX)', ndx: '나스닥 100', spx: 'S&P 500', rsp: '동일가중', dow: '다우', rut: '러셀 2000', nasdaq: '나스닥 종합' });

// Funds that track an index. A fund's value is named by its own symbol and the word ETF ("SOXX(ETF)"), never by the
// index name — the one rule for every label table (market-charts CHART_INDEXES, index-levels, market-story bars).
export const ETF_TRACKS = Object.freeze({ SOXX: 'sox', SMH: 'sox', QQQ: 'ndx', SPY: 'spx', VOO: 'spx', IVV: 'spx', DIA: 'dow', IWM: 'rut' });
export const fundName = (symbol) => `${String(symbol || '').toUpperCase()}(ETF)`;

/** The name of a close-history series: an index by its index name, a fund by fundName ("SOXX(ETF)"). */
export function seriesName(field) {
  const key = String(field || '');
  if (INDEX_NAMES[key]) return INDEX_NAMES[key];
  const fund = key.toUpperCase();
  return ETF_TRACKS[fund] ? fundName(fund) : '';
}

/** A theme's median move: "반도체 테마(50종목 중앙값)". */
export const themeMedianName = (themeLabel, count) => `${themeLabel} 테마(${count}종목 중앙값)`;

/** A factor tally names what was counted and the real list length: "매크로 요인 6개 중 부담 3개". */
export const factorTallyName = (subject, total, burden) => `${subject} 요인 ${total}개 중 부담 ${burden}개`;

// The rebound has two names only: the day count and the stage. A follow-through day is "확인 상승일".
export const reboundDayName = (days) => `반등 시도 ${days}일째`;
export const reboundStageName = (stage, total, stageLabel) => `반등 단계 ${stage}/${total}: ${stageLabel}`;
export const FOLLOW_THROUGH_DAY_NAME = '확인 상승일';

// Every AI-written block is "AI 읽기".
export const AI_BLOCK_NAME = 'AI 읽기';

const INDEX_WORDS = '반도체|필라델피아 반도체 지수|S&P ?500|나스닥 ?100|나스닥|다우|러셀 ?2000|동일가중';
const FUND_WORDS = Object.keys(ETF_TRACKS).join('|');
/**
 * The spellings §3 retires: { id, pattern (RegExp source), flags, scope: 'text' | 'heading', use }.
 * 'heading' rules apply to block names only (headings, summaries, titles), 'text' rules to any printed text.
 */
export const BANNED_SPELLINGS = Object.freeze([
  Object.freeze({ id: 'ndx-spacing', pattern: '나스닥100', flags: '', scope: 'text', use: INDEX_NAMES.ndx }),
  Object.freeze({ id: 'index-name-on-fund', pattern: `(?:${INDEX_WORDS})\\s*[(（]?\\s*(?:${FUND_WORDS})\\b`, flags: '', scope: 'text', use: 'the fund symbol alone ("SOXX"), or the index with its own value ("반도체(SOX)")' }),
  Object.freeze({ id: 'bare-factor-count', pattern: '\\d+\\s*요인(?!\\s*\\d)', flags: '', scope: 'text', use: 'factorTallyName(subject, total, burden)' }),
  Object.freeze({ id: 'ai-block-name', pattern: 'AI\\s?(?:조사|분석|해설)', flags: '', scope: 'heading', use: AI_BLOCK_NAME })
]);

/** Rendered-text scan: { texts, headings } → [{ id, text }] for every banned spelling found. */
export function renderedNameHits({ texts = [], headings = [] } = {}) {
  const hits = [];
  for (const rule of BANNED_SPELLINGS) {
    const re = new RegExp(rule.pattern, rule.flags);
    for (const text of rule.scope === 'heading' ? headings : texts) { const m = re.exec(String(text)); if (m) hits.push({ id: rule.id, text: String(text).slice(Math.max(0, m.index - 20), m.index + 60) }); }
  }
  return hits;
}

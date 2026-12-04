// The opening read's inputs that the faces and the chat must share: the after-close reporters' regular-session moves
// come from one selector, read only when the screener rows are of the after-hours session itself.
export default async function run({ load, fail }) {
  const { afterHoursRegularMoves, registerInterpretationStore } = await load('src/data/selectors/interpretation.js');
  const root = {};
  const state = { screener: { metadata: { factorSessionDateByMarket: { US: '2026-11-27' } }, rows: [{ sym: 'DELL', ret1d: -11.8 }, { sym: 'NVDA', ret1d: 1.2 }, { sym: 'HPQ', ret1d: null }] } };
  registerInterpretationStore(root, { getState: () => state });
  const afterHours = { sessionDate: '2026-11-27', rows: [{ symbol: 'DELL' }, { symbol: 'HPQ' }] };
  const moves = afterHoursRegularMoves(root, afterHours);
  if (JSON.stringify(moves) !== JSON.stringify({ DELL: -11.8 })) fail(`v60.70 the regular-session move of an after-close reporter is read from the same-session screener row: ${JSON.stringify(moves)}`);
  if (afterHoursRegularMoves(root, { ...afterHours, sessionDate: '2026-11-25' }) !== null) fail('v60.70 screener rows of another session give no regular-session move');
  // The chat's market context and the face call buildMarketOpening with this selector's output.
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const source = (file) => readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), 'utf8');
  // The chat's opening inputs moved with its 흐름 block to src/ai/context/market-flow.js (marketOpeningFor).
  for (const file of ['src/ai/context/market-flow.js', 'src/ui/components/market-story.js']) {
    if (!/afterHoursRegularMoves\(root, afterHours\)/.test(source(file))) fail(`v60.70 ${file} reads the reporters' regular-session moves through the shared selector`);
  }
}

// The symbol another screen hands to 기술적 분석's analysis slot. root._aioChartRequest holds it until the slot takes it;
// this module is its one writer. The classic scripts call root._aioRequestChart (installCompatibilityGlobals installs
// it); js/aio-core.js sets the key itself only before the modules have loaded.
export function requestChart(root, symbol) {
  if (root) root._aioChartRequest = String(symbol);
}

export function hasChartRequest(root) {
  return !!root?._aioChartRequest;
}

/** The pending symbol (trimmed, '' when none); the request is cleared. */
export function takeChartRequest(root) {
  const symbol = String(root?._aioChartRequest || '').trim();
  if (root) root._aioChartRequest = null;
  return symbol;
}

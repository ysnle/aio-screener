export function createPortfolioProvider({ read = () => ({}) } = {}) {
  const positive = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  };
  return Object.freeze({
    readCurrent() {
      // The Vault-backed runtime reader already owns holdings, cash,
      // read state, and live-quote merging. A second stored fallback list could
      // resurrect a deliberately emptied portfolio and made "missing" and
      // "explicitly empty" indistinguishable, so the read result is the only source.
      const runtime = read() || {};
      const sourceHoldings = Array.isArray(runtime.holdings) ? runtime.holdings : [];
      const holdings = sourceHoldings.map((row) => {
        const symbol = String(row?.symbol || row?.ticker || row?.sym || '').toUpperCase();
        return {
          ...row,
          symbol,
          price: positive(row?.price),
          value: positive(row?.value),
          dailyPct: row?.dailyPct ?? null,
          fetchedAt: row?.fetchedAt || null,
          revision: row?.revision || null,
          changeBasis: row?.changeBasis || 'unknown',
          source: row?.source || 'portfolio-runtime'
        };
      }).filter((row) => row.symbol);
      const readState = ['loading', 'locked', 'ready', 'failed'].includes(runtime.readState) ? runtime.readState : 'ready';
      return Object.freeze({
        holdings,
        holdingsKnown: runtime.holdingsKnown === true || Array.isArray(runtime.holdings),
        cash: runtime.cash ?? null,
        cashKnown: runtime.cashKnown === true || runtime.cash != null,
        // The provider used to drop the declared bases on the floor, so
        // normalizePortfolio always saw null and the surface could only ever say "undeclared".
        // Pass the declarations through untouched — absent stays null, never inferred.
        baseCurrency: runtime.baseCurrency ?? null,
        cashCurrency: runtime.cashCurrency ?? null,
        // One balance per currency; absent stays absent so older reads keep the single-value path.
        ...(Array.isArray(runtime.cashBalances) ? { cashBalances: runtime.cashBalances.map((row) => ({ currency: row?.currency ?? null, amount: row?.amount ?? null })) } : {}),
        // An old cash value with no declared currency: held out of every total, named on the screen.
        cashLegacyHeld: Number.isFinite(runtime.cashLegacyHeld) ? runtime.cashLegacyHeld : null,
        // E3/P1194 (11 §23): 선언된 FX leg도 같은 규칙으로 통과시킨다 — 없으면 null이 아니라 빈 배열이고,
        // 환산 여부는 surface의 fx 계약이 판정한다.
        fxLegs: Array.isArray(runtime.fxLegs) ? runtime.fxLegs : [],
        readState,
        totals: runtime.totals ?? null,
        privacy: runtime.privacy || 'opt-in',
        status: runtime.status || (holdings.length ? 'current' : 'empty'),
        updatedAt: runtime.updatedAt || null
      });
    }
  });
}

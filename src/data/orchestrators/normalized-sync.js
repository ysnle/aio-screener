// The sync of a slice whose whole orchestration is read → normalize → commit (analysis, portfolio, themes). A slice
// with work of its own keeps its orchestrator: sentiment (evidence), news (freshness), entity (fundamentals), screener (ranking).
export function createNormalizedSync({ provider, normalize, commands } = {}) {
  if (!provider?.readCurrent || typeof normalize !== 'function' || !commands?.setData) throw new Error('NORMALIZED_SYNC_DEPENDENCY_INVALID');
  function sync() {
    const normalized = normalize(provider.readCurrent());
    commands.setData(normalized, { updatedAt: normalized.updatedAt });
    return normalized;
  }
  return Object.freeze({ sync });
}

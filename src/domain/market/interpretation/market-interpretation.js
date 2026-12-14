// Full pipeline for producers and consumers of the theme stage.
import { buildMarketSession, withThemeStage } from './market-session.js';
import { buildThemePlaybook } from '../../scenarios/theme-playbook.js';
import { krThemeArtifactRead } from '../../themes/kr-themes.js';
export * from './market-session.js';

function themeStage({ rows, themeMaps, ...input }) {
  const krThemes = themeMaps?.krThemeMap ? krThemeArtifactRead({ themeMap: themeMaps.krThemeMap, rows }).themes || [] : [];
  return buildThemePlaybook({ ...input, krThemes, labels: themeMaps?.labels || {} });
}

export const withThemePlaybook = (session) => withThemeStage(session, themeStage);

export function buildMarketInterpretation(input) {
  return withThemePlaybook(buildMarketSession(input));
}

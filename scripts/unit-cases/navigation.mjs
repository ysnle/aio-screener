// What navigation does on a page, in order: the screen switch of js/aio-core.js (aliases, the overlay and unknown ids,
// pending deep links such as #charts?view=analysis&sym=, the theme detail address, the title and its late retry, focus,
// the page-shown event and its 200 ms dedup, the briefing init, back/forward) and the 종목 selection of
// src/app/navigation.js (a listed, an unlisted and a refused symbol, the origin screen, the screener and portfolio
// openers). scripts/fixtures/navigation/expected.json is the record the classic code produced.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const { classicNavigationSource, runScenarios } = await import(pathToFileURL(path.join(root, 'scripts/fixtures/navigation/scenarios.mjs')).href);
  const { installTickerSelection, openTickerFrom } = await load('src/app/navigation.js');
  const { resolveAction } = await load('src/ui/actions/registry.js');
  const core = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const expected = JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/navigation/expected.json'), 'utf8'));
  let registered = true;
  const actual = runScenarios((world) => {
    world.run(classicNavigationSource(core));
    const selection = installTickerSelection(world.window, world.document);
    registered = registered && resolveAction('showTicker', world.window) === world.window.showTicker
      && resolveAction('_aioPortfolioTicker', world.window) === selection.portfolioTicker;
    return { screener: (sym) => openTickerFrom(world.window, 'screener', sym), portfolio: selection.portfolioTicker };
  });
  if (!registered) fail('v60.75 showTicker and _aioPortfolioTicker resolve through the action registry to the installed selection');
  const ids = Object.keys(expected);
  if (Object.keys(actual).join() !== ids.join()) fail(`v60.75 the navigation scenarios match the recorded set: ${Object.keys(actual).join()} vs ${ids.join()}`);
  for (const id of ids) {
    const want = expected[id];
    const got = actual[id];
    if (!got) continue;
    const parts = [['boot', want.boot, got.boot], ...want.steps.map((step, i) => [`step ${i + 1} (${step.label})`, step, got.steps[i]])];
    const diff = parts.find(([, a, b]) => JSON.stringify(a) !== JSON.stringify(b));
    if (diff) fail(`v60.75 navigation ${id} ${diff[0]} reproduces the classic record — expected ${JSON.stringify(diff[1])} got ${JSON.stringify(diff[2])}`);
  }
  // The deploy notice's 새로고침 (_aioForceReload) busts the cache and keeps the route in the hash.
  const reloadSource = (core.match(/window\._aioForceReload = function\(\) \{[\s\S]*?\r?\n\};/) || [''])[0];
  const reloadWindow = { location: { pathname: '/aio-screener/', hash: '#stock/NVDA', href: '' } };
  if (reloadSource) { new Function('window', reloadSource)(reloadWindow); reloadWindow._aioForceReload(); }
  if (!/^\/aio-screener\/\?v=\d+#stock\/NVDA$/.test(reloadWindow.location.href)) fail(`v61 a forced reload keeps the route hash: ${reloadWindow.location.href || '(function not found)'}`);
}

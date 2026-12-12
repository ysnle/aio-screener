// v61.02 wave 2, stream x3-css: stylesheet and static-shell rules from the review (C-06 generated content, C-11/C-12
// text column and reading width, C-23 오늘's 내 종목, C-24 touch, A-15 first-paint shift, C-04 legend order). Each case
// reads the shipped CSS or index.html; every one failed on the tree before the stream.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const css = (name) => read(`src/ui/styles/${name}`);
  const html = read('index.html');
  const allCss = readdirSync(path.join(root, 'src/ui/styles')).filter((n) => n.endsWith('.css')).map((n) => css(n)).join('\n') + html;

  // 1. C-06: no text-bearing generated content without alt text, no allow entry left, the dead sign-mismatch badge gone.
  const gen = await load('scripts/ci-generated-content-check.mjs');
  const found = gen.scan().filter((f) => !f.allowed);
  ok(found.length === 0 && gen.ALLOW.length === 0, 'v61.02 every text-bearing CSS content carries alt text with no exception left', found.map((f) => `${f.file}:${f.line}`).join(', '));
  ok(!/kr-screen-card/.test(allCss), 'v61.02 the retired .kr-screen-card rules are gone');
  ok(/td:nth-child\(2\)::before \{ content: '전망 올림·내림 '; content: '전망 올림·내림 ' \/ attr\(data-label\); \}/.test(css('themes-page.css')),
    'v61.02 a phone card-table prefix is spoken as its column name (data-label)');
  const pipeline = JSON.parse(read('architecture/qa-pipeline.json'));
  const gates = Object.values(pipeline.groups).flatMap((group) => group.gates || []);
  ok(gates.some((gate) => gate.id === 'generated-content' && gate.script === 'scripts/ci-generated-content-check.mjs'), 'v61.02 the generated-content gate is registered in the QA pipeline');

  // 2. A-15: what arrives after first paint has its room reserved.
  ok(/:is\(#regime-basis, #charts-basis, #rates-basis, #sentiment-basis\) \{ min-height: calc\(var\(--fs-sm\) \* var\(--lh-snug\)\)/.test(css('soft-ui.css')),
    'v61.02 a kicker that only waits keeps its line when it empties');
  ok(/:is\(\[data-principles-content\], \[data-masters-content\], \[data-atlas-content\]\):empty\) \{ min-height: 100vh; \}/.test(css('v2-research.css')),
    'v61.02 an empty research section does not collapse its margins into the page');
  for (const [story, hero] of [['breadth-story', 'breadth-hero'], ['sentiment-story', 'sentiment-hero']]) {
    const at = html.indexOf(`id="${story}"`), heroAt = html.indexOf(`id="${hero}"`);
    ok(at > 0 && at < heroAt && heroAt - at < 200, `v61.02 #${story} is a static host just before #${hero}`);
  }
  ok(/\.page > \.story-tie:empty \{ min-height: 72px; \}/.test(css('v2-market.css')), 'v61.02 an empty story host keeps about its height');
  ok(/#page-screener \.scr-table-status:empty \{ min-height:/.test(css('v2-screener.css')) && !/\.scr-table-status:empty \{ display: none/.test(css('v2-screener.css')),
    'v61.02 the screener status line keeps its line while empty');

  // 3. C-04: the stock chart's key sits above the plot in the static shell and names the four averages drawn.
  const legendAt = html.indexOf('<div class="stock-chart-legend">'), canvasAt = html.indexOf('id="stock-chart-canvas"');
  ok(legendAt > 0 && legendAt < canvasAt, 'v61.02 the stock chart legend precedes its canvas');
  ok(html.includes('5·20·50·200 이동평균') && !html.includes('5·10·20·50·100·200'), 'v61.02 the static legend names the four averages');

  // 4. C-11/C-12: one text column and two widths.
  const br = css('briefing-report.css');
  ok(/\.briefing-report \{ max-width: var\(--page-reading-max\);[^}]*padding: 4px var\(--page-text-x\) 28px/.test(br) && /\.br-masthead \{ --page-text-x: 0px; \}/.test(br),
    'v61.02 the briefing title and prose share the report column');
  ok(/max-width: var\(--page-reading-max\); \}/.test(css('ui-states.css')), 'v61.02 prose caps at the reading measure');
  ok(/\.fiscal-section > \.fiscal-section__title\) \{ padding-inline-start: var\(--page-text-x\); \}/.test(css('v2-stock.css')) && !/fiscal-section__title \{ margin: 0 2px/.test(css('v2-stock.css')),
    'v61.02 재무 공시 headings sit on the text column, not 2px off it');
  ok(/\.fall-bars__caption, \.charts-standings__method > :is\(summary, p\) \{ padding-inline-start: var\(--page-text-x\); \}/.test(css('chart-quality.css')),
    'v61.02 the fall-bars caption and standings method start on the text column');

  // 5. C-23: 내 종목 is a full-width part of its card, the guide's link its own line.
  const today = css('v2-today.css');
  ok(/#home-daily-loop > #home-my-names \{ align-self: stretch;[^}]*border-radius: 0;/.test(today), 'v61.02 an empty 내 종목 spans its card without a half-pill rule');
  ok(/\.home-guide > \.home-block__link \{ display: flex;/.test(today), 'v61.02 the 시나리오 link is its own line under the guide sentence');

  // 6. C-24 and the token ratchet: touch targets, no new important flag.
  const resp = css('responsive.css');
  for (const cls of ['flow-next-link', 'stock-read-point-link', 'news-events__more', 'scr-sort-btn', 'news-item-link']) ok(resp.includes(cls) && /@media \(pointer: coarse\) \{\n  #main-content \.page :is\(\.flow-next-link/.test(resp), `v61.02 ${cls} gets a 44px touch box`);
  ok((css('shell-overlays.css').match(/!important/g) || []).length <= 2, 'v61.02 the toast floor is one rule, not a second important override');
  ok(!/font-size: 22px/.test(css('chat-sessions.css')), 'v61.02 the AI panel close glyph is on the type scale');
  ok(!/data-column-preset="overview"\] :is\(th, td\)\[data-column-key\]:not/.test(css('screener-quality.css')), 'v61.02 phone overview columns are chosen by column-fit.js, not hidden by CSS');
}

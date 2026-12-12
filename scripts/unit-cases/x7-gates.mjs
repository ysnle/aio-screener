// v61.02 gate failures of the full affected run (2026-12-11), each closed at its owner: the boot news run, the 시장 상태
// 한국 policy card's view, the page foot's release, the 테마 시나리오 lead on a phone, 브리핑's report line, the
// 재무 verdict head, the 한국 테마 head, the median kicker, the theme detail's day cause and 오늘's phone verdict.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const { HEAD_MAX_CHARS, headLength } = await load('src/domain/content/head-sentence.js');

  // 1. The background news run waits past the boot window on a screen that does not show it.
  const boot = await load('src/app/boot-sequence.js');
  ok(typeof boot.firstNewsRunDelayMs === 'function' && boot.firstNewsRunDelayMs('home') >= 10000 && boot.firstNewsRunDelayMs('signal') >= 10000
    && boot.firstNewsRunDelayMs('market-news') === 0 && boot.firstNewsRunDelayMs('briefing') === 0,
  'v61.02 the first news run waits past the boot window except on 뉴스 and 브리핑');
  ok(!/setTimeout\(function\(\) \{\s*try \{ if \(typeof fetchAllNews === 'function'\)/.test(source('js/aio-ui.js')), 'v61.02 no 3 s news prefetch on every screen');

  // 2–3. The gates read the 한국 view's policy card through its tab, and the foot after the screen's holds are released.
  ok(/\[data-view="korea"\]/.test(source('scripts/ci-route-soak-check.mjs')) && !/regime-kr-fold'\)\.open = true/.test(source('scripts/ci-route-soak-check.mjs')),
    'v61.02 route soak opens the 한국 view, not the fold the view replaced');
  ok(/new root\.ResizeObserver\(\(\) => \{[\s\S]{0,200}requestAnimationFrame\(\(\) => \{ frame = 0; refresh\(\); \}\)/.test(source('src/ui/navigation/section-index.js')),
    'v61.02 the section index menu is placed on the next frame, not inside its resize observer');
  ok(/aioHolds === 'off'/.test(source('scripts/ci-responsive-browser-check.mjs')), 'v61.02 responsive waits on the holds release before reading the foot');

  // 4. 테마 시나리오 lead: one phone line for the stage clause; the tie sentence without the 중심 시나리오는 lead-in.
  const playbookView = source('src/ui/components/theme-playbook-view.js');
  const stage = playbookView.match(/export const stageReturnLine = \(ends\) => \(ends\s*\? `([^`]+)`/)?.[1] || '';
  for (const tail of ['는 주도 단계입니다', '도 주도 단계는 아닙니다']) {
    const line = stage.replace(/\$\{[^}]+\}/, tail);
    ok(stage && line.replace(/[^가-힣]/g, '').length <= 17, 'v61.02 the stage clause fits one 390 px line (17 Hangul)', line);
  }
  const { themeScenarioSaid } = await load('src/domain/themes/theme-scenario-said.js');
  const tie = themeScenarioSaid({ branches: [] }, []);
  ok(!/중심 시나리오는/.test(source('src/domain/themes/theme-scenario-said.js')) || tie == null, 'v61.02 the tie sentence drops 중심 시나리오는');

  // 5. 브리핑: the top report's move in the ledger's cause words and a link to 뉴스, never the headline.
  const { storyCause } = await load('src/domain/briefing/session-top-story.js');
  const day = { sessions: { us: '2026-12-10' }, indexSplit: null,
    facts: [{ id: 'h1', kind: 'headline', date: '2026-12-10', title: 'Nvidia stock sinks 5% as chips take a hit', titleKo: '엔비디아 주식, 칩이 타격을 입어 5% 하락하다', subjects: ['NVDA'], rank: 'lead' },
      { id: 'stock:NVDA:2026-12-10', kind: 'stock-move', subjects: ['NVDA'], label: '엔비디아', date: '2026-12-10', change: -5.46, rank: 'lead', cause: { topic: 'rate-hike', word: '금리 인상 우려' } }],
    links: [{ from: 'h1', to: 'stock:NVDA:2026-12-10', basis: 'subject' }] };
  const cause = typeof storyCause === 'function' ? storyCause(day, day.facts[0]) : null;
  ok(cause?.label === '엔비디아' && cause.change === -5.46 && /금리 인상 우려/.test(cause.word), 'v61.02 the top report is said as its move and the ledger cause words', JSON.stringify(cause));
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const report = await load('src/ui/components/briefing-report.js');
  const doc = createFakeDocument({ ids: ['briefing-hero', 'briefing-read'] });
  report.paintEventBlock(doc, [], { title: day.facts[0].titleKo, date: '2026-12-10', cause });
  const block = doc.getElementById('briefing-events')?.textContent || '';
  ok(block.includes('엔비디아 -5.5%') && block.includes('기사 → 뉴스') && !block.includes('타격을 입어'), 'v61.02 브리핑 links the report to 뉴스 instead of printing its headline', block.slice(0, 160));
  const bd = await load('src/ui/components/briefing-day.js');
  const row = bd.companyCause(day, { title: day.facts[0].titleKo, word: 'AI 자금 조달 우려', link: 'https://n/1' }, 'AI 자금 조달 우려 보도에 반도체 동반 하락');
  ok(row?.news && row.text === '' && row.title === day.facts[0].titleKo, 'v61.02 움직인 것 links the report to 뉴스 and leaves the cause to the row words', JSON.stringify(row));

  // 6. 재무 공시 head: every combination of the three verdict words within the head limit.
  const { verdictHead, VERDICT_HEAD_WORDS } = await load('src/domain/fundamental/verdicts.js');
  const words = (id) => [null, ...Object.keys(VERDICT_HEAD_WORDS?.[id] || {})];
  let longest = '';
  for (const a of words('health')) for (const b of words('price')) for (const c of words('report')) {
    const text = verdictHead([['health', a], ['price', b], ['report', c]].filter(([, word]) => word).map(([id, word]) => ({ id, word })));
    if (headLength(text) > headLength(longest)) longest = text;
  }
  ok(VERDICT_HEAD_WORDS && headLength(longest) <= HEAD_MAX_CHARS, 'v61.02 every verdict head combination fits the head limit', `${headLength(longest)}: ${longest}`);

  // 7. 한국 테마 head: both states with a two-digit move.
  const { koreaThemeTie } = await load('src/domain/themes/korea-theme-tie.js');
  for (const state of ['pending', 'reflected']) for (const move of [-4.7, -12.34, 15.25]) {
    const first = koreaThemeTie({ state, us: { date: '2026-12-10', move }, kr: { date: '2026-12-11' } })[0]?.said?.text || '';
    ok(first && headLength(first) <= HEAD_MAX_CHARS, 'v61.02 the 한국 테마 head fits the head limit', `${headLength(first)}: ${first}`);
  }

  // 8. The median kicker uses the plain face name the vocabulary allows.
  ok(!source('src/ui/components/themes-rotation.js').includes("'하루 수익률 · 종목 중앙값'"), 'v61.02 the 테마 요약 kicker says 중간값, not the unglossed 중앙값');

  // 9. Theme detail: a day the theme moved with the whole market says so (the market's cause stays on the market screens).
  const detail = await load('src/ui/pages/themes/detail.js');
  const wide = { sessions: { us: '2026-12-10' }, indexSplit: { date: '2026-12-10', total: -2.9, sectors: Array.from({ length: 11 }, () => ({ change: -2 })) },
    facts: [{ kind: 'price', asset: 'spx', date: '2026-12-10', change: -2.9, cause: { topic: 'ai-funding', word: 'AI 자금 조달 우려' } }] };
  const line = typeof detail.marketDayLine === 'function' ? detail.marketDayLine(wide, { median: -3.1, session: '2026-12-10' }) : '';
  ok(/-3\.1%는 시장 전체가 함께 내린 영향입니다\.$/.test(line), 'v61.02 the theme detail says a market-wide day as the market\'s', line);
  ok(typeof detail.marketDayLine === 'function' && detail.marketDayLine({ ...wide, indexSplit: { ...wide.indexSplit, sectors: [{ change: 1 }] } }, { median: -3.1, session: '2026-12-10' }) === '',
    'v61.02 no market line on a day most sectors did not move together');
  ok(/theme-detail-day-line/.test(source('src/ui/pages/themes/detail.js')), 'v61.02 the day cause sits under the head, on the first screen');

  // 11. Screen structure: the plan loads routes in parallel pages and a lane drives one route's views in a row.
  const ss = source('scripts/ci-screen-structure-check.mjs');
  ok(/const planQueue = /.test(ss) && /groups\.set\(s\.hash/.test(ss) && /const sameRoute = !FRESH/.test(ss), 'v61.02 screen structure drives one route\'s views in one lane');

  // 10. 오늘 on a phone: the verdict row sits right under the head, before the index cards.
  ok(/#home-index-strip, #home-operator-note, #home-hero-headline\) \{ order: 1; \}/.test(source('src/ui/styles/v2-today.css')), 'v61.02 the phone verdict row precedes the index cards');
}

// v61.02 wave 2, UI stream (x2-ui): the face prints a spread in one unit, a price change in one form and the app's own
// reading under its label; the channel card counts the rows it prints; a stage gloss reads its row's month; one indicator
// row rule carries the figure tokens and the marks line; another view's chunk loads when that view is shown.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);

  // 1. Spread unit on faces: the radar's credit value read "3.65%" (a level in %), the opening line printed bp.
  const radar = await load('src/ui/components/regime-radar.js');
  ok(radar.RAW_TEXT.credit(365) === '3.65%p', 'v61.02 the radar prints the HY spread in the face unit, never "3.65%"', radar.RAW_TEXT.credit(365));
  const story = await load('src/ui/components/market-story.js');
  const line = story.openingLine(createFakeDocument(), { id: 'credit', label: '신용', said: { text: '하이일드 스프레드 365bp, 5거래일 +12bp' } }).textContent;
  ok(/3\.65%p/.test(line) && /\+0\.12%p/.test(line) && !/\dbp/.test(line), 'v61.02 an opening line prints a spread and its move in %p on the face', line);
  ok(!/range\.now\.toFixed\(2\)\}%/.test(read('src/ui/components/macro-chapters.js')) && /spreadFace\(range\.now \* 100\)/.test(read('src/ui/components/macro-chapters.js')),
    'v61.02 the credit tier range prints its level through spreadFace (its label read "3.65%")');
  ok(!/hyOAS/.test(read('src/ui/components/macro-board.js').match(/const historyField[\s\S]*?\}\)\);/)?.[0] || 'hyOAS'),
    'v61.02 the rate level cards carry no high-yield branch (the card left in v58.75; its bp year change was unreachable)');
  ok(/faceCreditTerms\(face\(value\)\)/.test(read('src/ui/components/market-regime.js')) && !/a shared credit formatter would replace it here/.test(read('src/ui/components/market-regime.js')),
    'v61.02 the 시장 상태 credit value prints through the credit face formatter');

  // 2. The app's own reading is labelled; the temperature lead no longer asserts a range place it never read.
  const vb = await load('src/domain/content/value-bands.js');
  const board = await load('src/ui/components/macro-board.js');
  ok(board.assetsMeaning('tlt', 'spx').startsWith(`${vb.APP_READING}: `) && board.assetsMeaning('spx', 'spx') === '', 'v61.02 the 자산군 meaning is labelled as the app reading', board.assetsMeaning('tlt', 'spx'));
  ok(!/가격이 1년 범위 위쪽이어도/.test(read('src/ui/components/market-temperature.js')), 'v61.02 the temperature lead keeps no fixed range sentence (bridges.js cooling-range owns it)');

  // 3. The channel card counts the rows it prints: a quarter that beat on sales and missed on EPS is 엇갈림, not 하회.
  const channel = await load('src/ui/components/channel-data.js');
  const model = channel.channelDataModel([
    { kind: 'pt', date: '2026-12-10', ticker: 'AAA', direction: 'raise', ptTo: 10, currency: 'USD' },
    { kind: 'earnings', date: '2026-12-10', ticker: 'BBB', name: 'Bbb', revenue: 'beat', eps: 'miss' },
    { kind: 'earnings', date: '2026-12-09', ticker: 'CCC', revenue: 'beat', eps: 'beat' }
  ]);
  ok(/실적은 예상 상회 1곳, 하회 0곳, 엇갈림 1곳/.test(model.reading) && model.reports.some((row) => row === '12/10 BBB (Bbb), 매출 상회, EPS 하회, 엇갈림'),
    'v61.02 the channel tally and rows come from channel-earnings.js (a mixed quarter is 엇갈림 in both)', `${model.reading} | ${model.reports.join(' / ')}`);

  // 4. The stage gloss reads the row's own month (theme-stage-words.js figures) on the card and on the theme detail.
  ok(/stagePlainClause\(row\.state, row\.market, \{ relative: row\.relative, ret1m \}\)/.test(read('src/ui/components/theme-playbook-view.js'))
    && /const \{ relative, ret1m \} = row;\s*const figures = \{ relative, ret1m \}/.test(read('src/ui/pages/themes/detail.js'))
    && (read('src/ui/pages/themes/detail.js').match(/stagePlain(?:Clause|Modifier)\(row\.state, row\.market, figures\)/g) || []).length === 2,
    'v61.02 every stage-words call passes the row figures');

  // 5. The Korean bridge follows the live KOSPI line in the regular session.
  ok(/\(doc\.getElementById\('regime-kr-live'\) \|\| head\)\.after\(box\)/.test(read('src/ui/components/regime-korea-cards.js')), 'v61.02 the session bridge goes after #regime-kr-live when it exists');

  // 6. One price-change form on the faces this stream converted (number.js changeText); exchange rates keep two decimals.
  const converted = ['home-index-strip', 'breadth-board', 'briefing-day', 'market-story', 'move-news', 'rotation-block', 'themes-rotation', 'ticker-context',
    'korea-participation', 'stock-chart-compare', 'ticker-year-line', 'sector-map', 'ai-chain-flow', 'market-regime'].map((name) => `src/ui/components/${name}.js`)
    .concat(['src/ui/knowledge/theme-stage-links.js']);
  const left = converted.filter((rel) => /signedText\([^;]*?,\s*[12],\s*'%'\)/.test(read(rel)));
  ok(!left.length, 'v61.02 a converted face prints a percent change only through changeText', left.join(', '));
  ok(/fx \? signedText\(pct, FX_DIGITS, '%'\) : changeText\(pct\)/.test(read('src/ui/components/home-face.js')), 'v61.02 the 한국장 cells print an index change through changeText and the won at two decimals');

  // 7. Dead globals and the dead sign-mismatch toggle are gone.
  const sessions = read('src/ui/components/chat-sessions.js');
  ok(!/_aioKeepRunningAnswer/.test(sessions) && !/root\.getChatState = /.test(sessions), 'v61.02 chat-sessions installs no unread globals (panel.js reads __aioChatSessions.shared)');
  ok(!/kr-sign-mismatch|kr-screen-card/.test(read('src/ui/components/live-quote-sinks.js')), 'v61.02 the quote sink toggles no class on a card no screen renders');

  // 8. One indicator row rule: a string value gets the same unbreakable figure tokens, the marks go under the value.
  const face = await load('src/ui/components/indicator-face.js');
  const doc = createFakeDocument();
  const row = face.indicatorRow(doc, { title: '신용', stateLabel: '중립', value: '하이일드 국채 대비 추가 금리 3.65%p (5거래일(12/2 → 12/9) +0.17%p)', marks: [doc.createElement('span')] });
  const figs = [];
  const walk = (node) => { if (node?.className === 'ind-row__fig') figs.push(node.textContent); (node?.children || []).forEach(walk); };
  walk(row);
  const num = row.children[1].children[0].children[0];
  ok(figs.join('|') === '금리 3.65%p' && num.textContent === '하이일드 국채 대비 추가 금리 3.65%p (5거래일(12/2 → 12/9) +0.17%p)',
    'v61.02 a string value is tokenised like the board: the figure stays with its unit and last name word, the text reads as before', `${figs.join('|')} / ${num.textContent}`);
  ok(row.children[1].children.some((node) => node.className === 'ind-row__marks') && row.children[0].children.length === 2, 'v61.02 indicatorRow puts the marks on their own line; the head keeps title and state');
  const parts = face.valueParts('10년물 20거래일 -0.07%p, 달러 +2.7%');
  ok(JSON.stringify(parts) === JSON.stringify([{ label: '10년물 20거래일', value: '-0.07%p' }, { label: '달러', value: '+2.7%' }]), 'v61.02 a name with digits (10년물, 20거래일) is not taken for the figure', JSON.stringify(parts));
  ok(!/row\.children\[0\]\.append\(el\(doc, 'span', card\.basis/.test(read('src/ui/components/sentiment-board.js')), 'v61.02 the 투자 심리 basis chip sits on the marks line');
  const regime = await load('src/ui/components/market-regime.js');
  ok(regime.faceValueNodes === face.faceValueNodes, 'v61.02 the 시장 상태 board and indicatorRow share one token rule');

  // 9. Another view's chunk waits for that view: the stories and the 한국 policy card loaded on every 지금 visit.
  const events = createFakeDocument();
  const page = { id: 'page-signal', dataset: { view: 'now' } };
  let runs = [];
  regime.whenView(events, page, regime.VIEWS_OF.story, 'narratives', () => runs.push('old'));
  regime.whenView(events, page, regime.VIEWS_OF.story, 'narratives', () => runs.push('new'));
  ok(!runs.length, 'v61.02 a story-view block does not load on the 지금 view');
  events.dispatchEvent({ type: 'aio:pageViewChanged', detail: { page: 'page-signal', view: 'korea' } });
  ok(!runs.length, 'v61.02 another view does not load it');
  events.dispatchEvent({ type: 'aio:pageViewChanged', detail: { page: 'page-signal', view: 'story' } });
  events.dispatchEvent({ type: 'aio:pageViewChanged', detail: { page: 'page-signal', view: 'story' } });
  ok(runs.join(',') === 'new', 'v61.02 entering the view paints once, with the latest render', runs.join(','));
  runs = [];
  regime.whenView(events, { id: 'x', dataset: {} }, regime.VIEWS_OF.korea, 'k', () => runs.push('now'));
  regime.whenView(events, { id: 'y', dataset: { view: 'all' } }, regime.VIEWS_OF.korea, 'k', () => runs.push('all'));
  ok(runs.join(',') === 'now,all', 'v61.02 a page without views or showing all paints at once', runs.join(','));

  // 10. The credit chapter's next check is written in bp by its owner; the card prints the face unit and the reading.
  {
    const src = read('src/ui/components/macro-chapters.js');
    ok(/\$\{WATCH_NAME\}: \$\{faceCreditTerms\(chapter\.next\)\}/.test(src) && /faceCreditTerms\(chapter\.reading\)/.test(src), 'v61.02 the 신용 card prints its next check in %p and its reading');
  }

  // 11. A figure word ends in a known unit; a longer Latin word after the digits is not a figure.
  {
    const { valueParts: vp } = await load('src/ui/components/indicator-face.js');
    const p = vp('하이일드 추가 금리 365bp, CCC 12bp');
    ok(p[0]?.label === '하이일드 추가 금리' && p[0]?.value === '365bp', 'v61.02 a bp figure is the value, its words the label', JSON.stringify(p));
    ok(vp('3bps 기준')[0]?.label !== '', 'v61.02 3bps is not a figure word', JSON.stringify(vp('3bps 기준')));
  }

  // 12. The panel's thread (thread.js): an empty conversation shows this session's questions, newest first.
  {
    const t = await load('src/ui/chat/thread.js');
    ok(t.recentQuestions(['a', 'b', 'a2'], [{ updatedAt: 1, turns: [{ q: 'old' }] }], 3).join(',') === 'a2,b,a', 'v61.02 recent questions read newest first, capped');
    ok(t.lastQuestionCtx([{ role: 'user', ctx: 'macro' }, { role: 'assistant' }]) === 'macro', 'v61.02 the last question\'s screen heads the next bubble');
  }
}

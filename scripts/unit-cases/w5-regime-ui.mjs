// v61.02 시장 상태 face (12/11 review C-01, C-02, C-14, C-06, C-22): the change chip names both states and takes its tone from
// better or worse, the rebound bar stops reading a given-back rally as green, a figure never breaks from its unit or name,
// the distance is its own line, decorative glyphs carry empty alt text, and the phone keeps one tab row above the page.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

  // 1. C-01: every pair of states. The old chip printed the state it left with an arrow ("↑ 12/3 부담" in green).
  const tones = await load('src/ui/components/regime-tones.js');
  const states = ['favorable', 'neutral', 'burden', 'unknown'];
  const labels = { favorable: '양호', neutral: '중립', burden: '부담', unknown: '확인 불가' };
  const rank = { favorable: 2, neutral: 1, burden: 0 };
  const bad = [];
  for (const was of states) for (const now of states) {
    const chip = tones.stateChangeChip(was, now, '12/3');
    if (was === now) { if (chip !== null) bad.push(`${was}=${now} drew a chip`); continue; }
    const tone = rank[was] == null || rank[now] == null ? 'neutral' : rank[now] > rank[was] ? 'better' : 'worse';
    if (chip?.text !== `12/3 ${labels[was]} → 지금 ${labels[now]}`) bad.push(`${was}→${now} text ${chip?.text}`);
    if (chip?.tone !== tone) bad.push(`${was}→${now} tone ${chip?.tone}`);
    if (/[↑↓]/.test(`${chip?.text}${chip?.title}`)) bad.push(`${was}→${now} arrow`);
  }
  ok(!bad.length, 'v61.02 the state-change chip names then and now and is coloured by better or worse for all 16 state pairs', bad.join('; '));
  const regimeSrc = read('src/ui/components/market-regime.js');
  ok(/stateChangeChip\(axis\.state, now\.state, then\)/.test(regimeSrc) && !/'↑' : '↓'/.test(regimeSrc), 'v61.02 the 시장 상태 board draws its change chip from stateChangeChip, not an arrow over the old state');

  // 2. C-02: the stage bar in the giveback and the failed state.
  const stage = (id, met, known = true) => ({ id, met: known ? met : null, known });
  const ladder = (at, eroded) => ({ at, eroded, stages: [stage('decline', true), stage('attempt', true), stage('confirmed', at === 'confirmed'), stage('thrust', false), stage('reentry', null, false), stage('persist', false)] });
  const holding = tones.stageTones(ladder('confirmed', false)).map((row) => row.tone).join();
  ok(holding === 'met,met,met,unmet,unknown,unmet', 'v61.02 a rally that holds draws its stages met in the favourable tone', holding);
  const gave = tones.stageTones(ladder('confirmed', true));
  ok(gave.map((row) => row.tone).join() === 'held,held,broke,unmet,unknown,unmet' && gave[2].word === '상승분 반납' && gave.every((row) => (row.tone === 'broke') === !!row.word),
    'v61.02 a given-back follow-through turns the stages met neutral and the stage that gave way to the warning tone with its word', JSON.stringify(gave));
  const failed = tones.stageTones(ladder('confirmed', false), { failed: true });
  ok(failed[2].tone === 'broke' && failed[2].word === '실패' && failed[0].tone === 'held', 'v61.02 a failed rebound marks the reached stage 실패 and no stage green', JSON.stringify(failed));
  const reset = tones.stageTones(ladder('decline', false), { failed: true });
  ok(reset[1].tone === 'broke' && reset[0].tone === 'held', 'v61.02 a failed rebound back at 하락 marks its 랠리 시도 as the stage that failed', JSON.stringify(reset));
  const v2 = read('src/ui/styles/v2-market.css');
  ok(!/rebound-track__stage\[data-met="true"\]::before/.test(v2) && /rebound-track__stage\[data-tone="met"\]::before/.test(v2) && /rebound-track__stage\[data-tone="broke"\]::before/.test(v2),
    'v61.02 the stage bar colour reads the tone, not data-met');
  ok(/stageTones\(ladder, \{ failed \}\)/.test(read('src/ui/components/rebound-track.js')) && /!!track\.fail\?\.met/.test(read('src/ui/components/rebound-track.js')), 'v61.02 the tracker passes its failed state to the stage bar');

  // 3. C-14: a figure is one unbreakable token with its unit, its date and a short name.
  const node = (tag) => ({ tag, textContent: '', className: '' });
  const doc = { createElement: node, createTextNode: (text) => ({ tag: '#text', textContent: text, className: '' }) };
  const { faceValueNodes } = await load('src/ui/components/market-regime.js');
  const nodes = faceValueNodes(doc, [{ label: '달러 지수', value: '105.67' }, { label: 'WTI', value: '81.91달러' }]);
  const nodes2 = faceValueNodes(doc, [{ label: '하이일드 국채 대비 추가 금리', value: '3.65%p, 12/9' }]);
  const figs = (list) => list.filter((n) => n.className === 'ind-row__fig').map((n) => n.textContent);
  ok(figs(nodes).join('|') === '달러 지수 105.67|WTI 81.91달러' && nodes.map((n) => n.textContent).join('') === '달러 지수 105.67, WTI 81.91달러',
    'v61.02 a short name stays with its figure and the text reads as before', nodes.map((n) => n.textContent).join('|'));
  ok(figs(nodes2).join('|') === '금리 3.65%p, 12/9' && nodes2.map((n) => n.textContent).join('') === '하이일드 국채 대비 추가 금리 3.65%p, 12/9',
    'v61.02 a long name breaks only inside itself; its last word, the figure and its date are one token', nodes2.map((n) => n.textContent).join('|'));
  const rq = read('src/ui/styles/regime-quality.css');
  ok(/\.ind-row__fig \{ white-space: nowrap; \}/.test(rq), 'v61.02 a face figure token never wraps');
  ok(/\.ind-row__dist \{ display: block;/.test(rq) && !/\.ind-row__dist::before/.test(rq), 'v61.02 the distance to the next state is its own line, not glued to the value behind a CSS dot');
  ok(/rowMarks\(doc, card\)\.append\(chip\)/.test(regimeSrc) && !/card\.children\[0\]\.append\(el\(doc, 'span', row\.basis/.test(regimeSrc), 'v61.02 the change and basis chips sit on the row\'s marks line, the head keeps title and state only');

  // 4. C-06: decorative glyphs in these files carry empty alt text after a plain fallback.
  const glyphs = [...rq.matchAll(/content: '([^']+)';(?! content: '\1' \/ '')/g), ...v2.matchAll(/content: '([⌄⌃·])';(?! content: '\1' \/ '')/g)].map((m) => m[1]).filter((g) => /[⌄⌃·닫기]/.test(g));
  ok(!glyphs.length, 'v61.02 every decorative glyph and the drawn 닫기 word in the regime styles has empty alt text', glyphs.join(' '));

  // 5. C-22: on a phone the 시장 상태 views share the title's row.
  const views = read('src/ui/styles/page-views.css');
  ok(/@media \(max-width: 743px\) \{\s*#page-signal\.active \{ display: grid;[^}]*\}[\s\S]*?#page-signal\.active > \.page-views \{ grid-column: 2; grid-row: 1;/.test(views), 'v61.02 the 시장 상태 view tabs sit on the title row on a phone');
}

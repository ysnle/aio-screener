// Where the money went between groups (src/domain/market/rotation/rotation-read.js): one case per state word, an empty
// group, a missing window, a day every group moves together, the members taken from the theme map's own sub-themes, the
// cause kept out of the line without a collected headline, and every figure a claim.
export default async function run({ load, fail }) {
  const m = { ...await load('src/domain/market/rotation/rotation-read.js'), ...await load('src/domain/market/rotation/rotation-pairs.js') };
  const ok = (cond, msg) => { if (!cond) fail(`rotation-read: ${msg}`); };
  const themes = [
    { id: 'semiconductor', leaders: ['S1', 'S2', 'S3', 'S4'], subThemes: [{ name: '칩', tickers: ['S1', 'S2', 'S3', 'S4'] }] },
    { id: 'ai_infra', leaders: ['S1', 'A1', 'A2', 'A3'], subThemes: [{ name: '서버', tickers: ['A1', 'A2', 'A3'] }] },
    { id: 'software', leaders: [], subThemes: [
      { name: '엔터프라이즈 SaaS', tickers: ['E1', 'E2', 'E3'] }, { name: '사이버보안', tickers: ['C1', 'C2', 'C3'] },
      { name: '데이터/AI 플랫폼', tickers: ['P1', 'P2', 'P3'] }, { name: '클라우드 인프라', tickers: ['MSFT'] }, { name: 'IT 서비스', tickers: ['IBM'] }] },
    { id: 'staples', leaders: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'], subThemes: [] }
  ];
  const members = m.rotationMembers(themes);
  ok(members.aiInfra.join() === 'A1,A2,A3' && members.security.join() === 'C1,C2,C3' && members.appSoftware.join() === 'P1,P2,P3' && members.softwareEx.length === 6,
    `members come from the theme map, AI 인프라 less the chips, software less security, cloud and IT services (${JSON.stringify(members)})`);
  const dates = Array.from({ length: 20 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
  const asOf = dates.at(-1);
  // Each group's daily return, the same every session (so a window's median is the compounded value).
  const recentOf = (by) => {
    const rows = {};
    for (const [prefix, value] of Object.entries(by)) for (const sym of ['1', '2', '3', '4', '5', '6'].map((n) => `${prefix}${n}`)) rows[sym] = Array(20).fill(value);
    return { dates: { US: dates }, rows };
  };
  const stateOf = (by, win = 'd1') => m.rotationReadOf({ themes, recent: recentOf(by), asOf })?.windows.find((w) => w.id === win);
  const cases = [
    ['together-up', { S: 1, A: 1, C: 1, E: 1, P: 1, R: 1 }],
    ['together-down', { S: -1, A: -1, C: -1, E: -1, P: -1, R: -1 }],
    ['semis-tilt', { S: 4, A: 3, C: 0, E: -1, P: 0, R: 0 }],
    ['security-only', { S: 0, A: 0, C: 3, E: -1, P: -0.5, R: 0 }],
    ['software-exit', { S: 0, A: 0, C: -1, E: -2.5, P: -2, R: 0 }],
    ['none', { S: 1, A: 0.5, C: 0.5, E: -0.2, P: 0.1, R: -0.5 }]
  ];
  for (const [want, by] of cases) {
    const win = stateOf(by);
    ok(win?.state === want && win.word === m.ROTATION_WORDS[want], `${m.ROTATION_WORDS[want]}: got ${win?.state} (${JSON.stringify(win?.rel)})`);
  }
  // Every figure in the face line is a claim (the reference and each group named).
  const tilt = m.rotationReadOf({ themes, recent: recentOf(cases[2][1]), asOf });
  const line = m.rotationLineSaid(tilt);
  ok(line.text.startsWith('11/20 반도체로 쏠림: 앞선 곳 반도체 +4.0%, AI 인프라 +3.0%') && line.claims.length >= 4 && line.claims.every((c) => c.subject.startsWith('rotation:') && c.asOf === asOf), `face line (${line.text})`);
  // A day all groups move together says so, with no leader or laggard.
  const together = stateOf(cases[0][1]);
  ok(!together.leaders.length && !together.laggards.length && m.rotationReadOf({ themes, recent: recentOf(cases[0][1]), asOf }).lines.d1.text.includes('묶음 모두 같은 방향'), 'together: no leader, one sentence');
  // An empty group (no security members in the map) leaves its cells out; the others still read.
  const noSecurity = themes.map((t) => (t.id === 'software' ? { ...t, subThemes: t.subThemes.filter((s) => s.name !== '사이버보안') } : t));
  const empty = m.rotationReadOf({ themes: noSecurity, recent: recentOf(cases[3][1]), asOf })?.windows.find((w) => w.id === 'd1');
  ok(empty && !empty.cells.security && empty.state !== 'security-only', `empty group: no security cell, no security word (${empty?.state})`);
  // A missing window: the since-the-low window needs a low on the date list; 20 sessions need 20 returns.
  const read = m.rotationReadOf({ themes, recent: recentOf(cases[2][1]), asOf, low: '2026-10-01' });
  ok(read && !read.windows.some((w) => w.id === 'low') && read.windows.some((w) => w.id === 's20'), 'missing window: a low off the list gives no since-the-low window');
  const short = recentOf(cases[2][1]);
  for (const sym of Object.keys(short.rows)) short.rows[sym] = [null, ...short.rows[sym].slice(1)];
  const shortRead = m.rotationReadOf({ themes, recent: short, asOf });
  ok(shortRead && !shortRead.windows.some((w) => w.id === 's20') && shortRead.windows.some((w) => w.id === 's5'), 'missing window: a null return drops the 20-session window, not the others');
  const withLow = m.rotationReadOf({ themes, recent: recentOf(cases[2][1]), asOf, low: dates[13] });
  ok(withLow.windows.find((w) => w.id === 'low')?.sessions === 6, 'the since-the-low window counts the sessions after the low');
  ok(m.rotationReadOf({ themes, recent: null, asOf }) === null && m.rotationReadOf({ themes, recent: recentOf(cases[0][1]), asOf: '2026-12-25' }) === null, 'no ledger or a session off the list: no read');
  // The cause: a candidate only from a collected text that states it.
  ok(m.narrativeOf(['Nvidia leads chip rebound']) === null && m.narrativeOf(['Software stocks slide as AI agents threaten SaaS seats'])?.count === 1, 'narrative only from a text that says it');
  const facts = m.rotationFacts(tilt);
  ok(facts.at(-1).includes('근거 없음') && facts.some((f) => f.startsWith('자금 쏠림 묶음 구성')), 'facts carry membership counts and the cause boundary');
  // The rebound tie only on a divergence since the low, with the rebound's own word.
  const tie = m.rotationReboundSaid(withLow, { word: '반등 시도' });
  ok(tie.text.includes('저점 뒤 반등은 반도체') && tie.text.includes('반등 단계는 반등 시도 그대로'), `rebound tie (${tie.text})`);
  ok(m.rotationReboundSaid(m.rotationReadOf({ themes, recent: recentOf(cases[0][1]), asOf, low: dates[13] }), { word: '반등 시도' }).text === '', 'no tie on a together state');
  // 테마와 섹터: the day in one sentence with two figures, the windows' words with none, the pair rows by window.
  const day = m.rotationDaySaid(tilt);
  ok(day.text.startsWith('11/20 하루 반도체로 쏠림 — 가장 앞선 묶음은 반도체 +4.0%') && day.claims.length === 2, `day sentence (${day.text})`);
  ok(m.rotationDaySaid(m.rotationReadOf({ themes, recent: recentOf(cases[0][1]), asOf })).claims.length === 1, 'together day: the reference only');
  const words = m.rotationWindowsSaid(tilt);
  ok(words.text.startsWith('하루 반도체로 쏠림, 5거래일 반도체로 쏠림') && !words.claims.length, `window words (${words.text})`);
  const exitWords = m.rotationWindowsSaid(m.rotationReadOf({ themes, recent: recentOf(cases[4][1]), asOf })).text;
  ok(exitWords.includes('엔터프라이즈 SaaS') && exitWords.includes('모두 기준보다 뒤처졌습니다'), `the group behind in every window (${exitWords})`);
  const pairs = m.rotationPairRows(tilt);
  ok(pairs.find((row) => row.id === 'semis-software')?.cells.d1.word === '반도체 우위' && pairs.find((row) => row.id === 'security-software')?.label === '보안 대 그 밖 소프트웨어', `pair rows (${JSON.stringify(pairs)})`);
  const lead = m.rotationPairLead(tilt, 'semiconductor');
  ok(lead.text.startsWith('20거래일 반도체') && lead.text.endsWith('기술주 안에서 갈렸습니다.') && lead.claims.length === 2 && m.rotationPairLead(tilt, 'staples').text === '', `pair lead (${lead.text})`);
  // The bars under the lead are on the lead's own window: the same values, furthest ahead first, the reference last.
  const pw = m.rotationPairWindow(tilt, 'semiconductor');
  const semisBar = pw?.bars.find((bar) => bar.id === 'semis');
  ok(pw?.win.id === 's20' && pw.bars.at(-1).id === 'market' && semisBar?.value === pw.win.cells.semis.median && lead.text.includes(`${semisBar.value > 0 ? '+' : ''}${semisBar.value.toFixed(1)}%`)
    && pw.bars.slice(0, -1).every((bar, i, all) => !i || all[i - 1].value >= bar.value) && m.rotationPairWindow(tilt, 'staples') === null, `pair window bars (${JSON.stringify(pw?.bars)})`);
  ok(m.rotationPairRows(null).length === 0 && m.rotationWindowsSaid(null).text === '', 'no read: no pairs, no words');
}

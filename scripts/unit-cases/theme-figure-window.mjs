// v60.86 (12/4 replay): a theme figure names its window and member set. The NVDA page printed "반도체 테마(50종목 중앙값)
// -6.4%" (the session) beside "최근 한 달 중앙값 -6.4%" (the month) with no window on the tile; the theme detail head said
// "반도체는 '후행 지속' 단계입니다." with its plain meaning only in the sentence after it.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { themeMedianName } = await load('src/domain/content/display-names.js');
  ok(themeMedianName('반도체', 50, '12/4 하루') === '반도체 테마 12/4 하루(50종목 중앙값)', `v60.86 the theme tile names its session window (${themeMedianName('반도체', 50, '12/4 하루')})`);
  ok(themeMedianName('반도체', 50) === '반도체 테마(50종목 중앙값)', 'v60.86 without a window the label is unchanged');
  const { stockSessionTie } = await load('src/domain/entity/stock-session-tie.js');
  const rows = Array.from({ length: 6 }, (_, i) => ({ sym: `S${i}`, ret1d: -6 - i / 10, ret1m: -6, factorSessionDate: '2026-12-04' }));
  const themes = [{ id: 'semiconductor', label: '반도체', leaders: rows.map((row) => row.sym) }];
  const tie = stockSessionTie({ symbol: 'S0', row: rows[0], themes, themeId: 'semiconductor', rows });
  ok(tie?.parts?.session === '2026-12-04', `v60.86 the session tie carries its session for the tiles' window (${tie?.parts?.session})`);
  const { stagePlainModifier } = await load('src/domain/content/theme-stage-words.js');
  ok(stagePlainModifier('weak', 'US') === '6개월과 최근 한 달 모두 지수보다 뒤처진' && stagePlainModifier('weak', 'KR').startsWith('3개월') && stagePlainModifier('nope') === '',
    'v60.86 every stage has a modifier gloss for the head sentence');
}

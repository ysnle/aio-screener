// Korean company names and the glossary terms 매크로 · 시장 폭 print.
//  1. One name table: the page's ticker-name registry (js/aio-core.js AIO_TICKER_NAME_REGISTRY) read by
//     instruments/korean-names.js. The market-mover list and the chat's nickname table hold no name the registry lacks,
//     and the S&P 500 report rows (오늘 밤, 브리핑 schedule) print the registry's Korean name before the listed English one.
//  2. T2108, BEI and r* have glossary entries, and the r* / BEI term marks do not match inside a word.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { readTickerNameRegistry, koreanTickerNames } = await load('scripts/lib/classic-registries.mjs');
  const { koreanNameOf, koreanNames } = await load('src/domain/instruments/korean-names.js');
  const { MARKET_MOVERS } = await load('src/domain/briefing/market-movers.js');
  const { COMPANY_NICKNAMES } = await load('src/domain/instruments/nicknames.js');
  const entries = readTickerNameRegistry().entries;
  const names = koreanNames(entries);

  ok(koreanNameOf('PLTR', entries) === '팔란티어' && koreanNameOf('NFLX', entries) === '넷플릭스', 'korean-names: PLTR and NFLX read by their full Korean names');
  ok(koreanNameOf('PINS_dup', entries) === null && !Object.values(names).includes('_skip'), 'korean-names: registry placeholders are no names');
  ok(koreanNameOf('constructor', entries) === null && koreanNameOf('NVDA', null) === null, 'korean-names: no inherited key and no table give null');
  ok(JSON.stringify(koreanTickerNames({ entries })) === JSON.stringify(names), 'korean-names: the producers read the same table as the page');
  const moverDrift = MARKET_MOVERS.filter((row) => names[row.sym] !== row.nameKo).map((row) => `${row.sym}:${row.nameKo}/${names[row.sym]}`);
  ok(moverDrift.length === 0, `korean-names: every market mover's nameKo is the registry's name (${moverDrift.join(', ')})`);
  const nicknameGaps = [...new Set(Object.values(COMPANY_NICKNAMES))].filter((sym) => !names[sym]);
  ok(nicknameGaps.length === 0, `korean-names: every nickname company has a registry name (${nicknameGaps.join(', ')})`);
  const usNames = Object.keys(names).filter((sym) => !/\.K[SQ]$|^\d{6}/.test(sym) && /[가-힣]/.test(names[sym]));
  ok(usNames.length > MARKET_MOVERS.length * 10, `korean-names: the registry names far more US companies than the mover list (${usNames.length})`);

  const { universeNames } = await load('src/data/selectors/briefing-schedule-input.js');
  const root = {
    AIO_TICKER_NAME_REGISTRY: { entries: { CRM: { en: 'Salesforce', kr: '세일즈포스' }, PINS_dup: { en: '_skip', kr: '_skip' } } },
    SCREENER_DB: [{ sym: 'CRM', name: 'Salesforce, Inc.', index: 'SP500' }, { sym: 'ZZZQ', name: 'Zzz Corp', index: 'SP500' }, { sym: 'NOTSP', name: 'Off Index', index: 'R1000' }]
  };
  const sp = universeNames(root);
  ok(sp.CRM === '세일즈포스' && sp.ZZZQ === 'Zzz Corp' && !('NOTSP' in sp), `korean-names: S&P 500 report names are Korean first, the listed name else (${JSON.stringify(sp)})`);
  const { tonightReports } = await load('src/domain/briefing/leader-earnings.js');
  const nowMs = Date.parse('2026-12-02T12:00:00Z');
  const tonight = tonightReports({ earnings: [{ symbol: 'CRM', date: '2026-12-02', hour: 'amc', indexWeight: 0.26 }] }, { nowMs, names: sp });
  ok(tonight?.names === '세일즈포스', `korean-names: 오늘 밤 prints the Korean name (${tonight?.names})`);

  const { assembledGlossary, glossaryNames } = await load('scripts/ci-glossary-vocabulary-check.mjs');
  const glossary = await assembledGlossary();
  const known = glossaryNames(glossary);
  for (const word of ['t2108', 'bei', 'r*', '40일선위종목비율']) ok(known.has(word), `glossary: "${word}" has an entry`);
  const { TERM_MARKS } = await load('src/ui/components/term-marks.js');
  const { escapeRegExp } = await load('src/domain/shared/regexp.js');
  const pattern = (text) => new RegExp(/^[A-Za-z]/.test(text) ? `(?<![A-Za-z])${escapeRegExp(text)}(?![A-Za-z])` : escapeRegExp(text));
  const terms = new Set(glossary.map((entry) => entry.term));
  for (const text of ['BEI', 'r*']) ok(TERM_MARKS.some(([mark, term]) => mark === text && terms.has(term)), `term marks: ${text} opens its glossary entry`);
  const rStar = pattern('r*');
  ok(rStar.test('r* 0.5% 가정') && rStar.test('r*는 추정값입니다') && rStar.test('준칙 금리 = r* + 물가'), 'term marks: r* marks the Taylor tile wording');
  ok(!rStar.test('Fr* note') && !rStar.test('r*s') && !rStar.test('R* 1%') && !rStar.test('r 0.5%'), 'term marks: r* does not match inside a word, in upper case or without the star');
  const bei = pattern('BEI');
  ok(bei.test('기대 인플레이션(BEI)') && !bei.test('BEIJING') && !bei.test('OBEI'), 'term marks: BEI is a whole word only');
}

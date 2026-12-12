// The 테마와 섹터 faces read their numbers in plain words: the funding chain's basis points as %p, the stage clauses with
// the window named in months, the map head (top ten against the rest), the rank head (top and bottom names plus why).
// Facts and rule words only — not the layout.

export default async function run({ load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

  const { bpToPp } = await load('src/ui/components/ai-funding-chain.js');
  check(bpToPp('100bp') === '1%p' && bpToPp('+18bp') === '+0.18%p' && bpToPp('1,250 bp 위') === '12.5%p 위' && bpToPp('HBP') === 'HBP',
    'v60.86 the funding chain face prints basis points as %p', [bpToPp('100bp'), bpToPp('+18bp'), bpToPp('1,250 bp 위')]);

  const { stagePlainClause, stageConditionPlain } = await load('src/domain/content/theme-stage-words.js');
  check(stagePlainClause('leading').startsWith('6개월과') && stagePlainClause('leading', 'KR').startsWith('3개월과') && stagePlainClause('held') === '',
    'v60.86 a stage clause names its long window in months (US 6, 한국 3) and stays empty for a held stage');
  check(stageConditionPlain('긴 추세 앞섬 미충족') === '6개월 수익률이 지수를 앞섬' && stageConditionPlain('조정이 무너지지 않음 (50일선 위 40%) 충족') === '구성 종목 절반 이상이 50일선 위',
    'v60.86 a stage condition reads in plain words without its met word', [stageConditionPlain('긴 추세 앞섬 미충족'), stageConditionPlain('조정이 무너지지 않음 (50일선 위 40%) 충족')]);

  const { sectorMapHead } = await load('src/ui/components/sector-map.js');
  const member = (sym, ret, startValue) => ({ sym, ret, startValue });
  const model = {
    sizeBasis: 'index-weight', steps: [0.5, 1.5, 3], top10Issuers: ['AAA', 'BBB'],
    sectors: [
      { label: '기술', ret: -1.2, members: [member('AAA', -2, 100), member('CCC', 1, 10)] },
      { label: '통신', ret: -0.4, members: [member('BBB', -1, 50), member('DDD', 0.5, 10)] },
      { label: '헬스케어', ret: 1.5, members: [member('EEE', 1.5, 10)] },
      { label: '유틸리티', ret: 0.8, members: [member('FFF', 0.2, 10)] }
    ]
  };
  const head = sectorMapHead(model);
  const figures = (head?.text.match(/[+-]?\d+(?:\.\d+)?%/g) || []).length;
  check(head && /상위 기업 열 곳이 -1\.7%로 나머지보다 약해 지수를 눌렀습니다\. 그래도 종목의 67%는 올랐습니다/.test(head.text) && /기술·통신이 약하고 헬스케어·유틸리티가 받쳤습니다/.test(head.text) && figures === 2,
    'v60.86 the map head weighs the top ten against the rest in two sentences and two figures', head?.text);
  check(sectorMapHead({ ...model, sizeBasis: 'equal' }) === null, 'v60.86 the map head needs index weights');

  const { rotationQuadrantHead } = await load('src/ui/pages/themes/sectors.js');
  const quad = (lists) => new Map(Object.entries(lists).map(([key, labels]) => [key, labels.map((label) => ({ label }))]));
  const narrow = rotationQuadrantHead({}, quad({ Leading: ['산업재', '통신'], Improving: [], Weakening: ['필수소비재', '경기소비재', '금융'], Lagging: [] }), 11);
  check(narrow === '지수보다 앞선 섹터는 산업재·통신입니다. 힘이 빠지는 쪽은 필수소비재·경기소비재입니다. 앞선 섹터가 11개 중 2개뿐이라 오름세를 일부 업종이 주도하는 쪽입니다. 앞선 섹터가 늘어나는지가 다음에 볼 것입니다.',
    'v60.86 the 요약 fallback head names leaders and fading sectors, what the leader count says, then what to check next, in two figures', narrow);
  const { headElementsMissing } = await load('scripts/lib/screen-structure.mjs');
  check(headElementsMissing(narrow, narrow.split('. ')[0] + '.').length === 0, 'v60.86 the 요약 fallback head carries what, why, so-what and next (C5)', headElementsMissing(narrow, narrow));
  check(rotationQuadrantHead({}, quad({ Leading: [], Improving: ['기술'] }), 11) === '지수보다 앞선 섹터는 없습니다. 따라잡는 쪽은 기술이고, 그 섹터가 지수를 앞서는지가 다음에 볼 것입니다.',
    'v60.86 an improving sector is named as catching up, never as ahead');

  const { rankHead } = await load('src/ui/components/theme-strength.js');
  const groups = Array.from({ length: 12 }, (_, i) => ({ name: `T${i + 1}`, rank: i + 1, ret: 12 - i, listed: 8, themeName: i < 4 ? 'AI 인프라' : i >= 7 ? '필수소비재' : '기타' }));
  const rank = rankHead({ groups, sortKey: 'ret', windowLabel: '1주' });
  const why = rank.split('입니다. ')[2] || '';
  check(rank.startsWith('1주 상위는 T1, T2입니다. 하위는 T12, T11입니다.') && /상위에 AI 인프라 묶음이 많/.test(why) && !/돈|유입|유출/.test(why) && /하위에는 필수소비재 묶음이 많습니다/.test(why) && !/\d/.test(why),
    'v60.86 the rank head names both ends and why, its reason sentence without a figure (head: at most two numbers)', rank);
  check(rankHead({ groups: groups.slice(0, 5), sortKey: 'ret' }) === '', 'v60.86 the rank head stays empty under ten ranked themes');

  // A stale screener basis is a dated label; the circumstance is a separate note for the hover, never a face sentence.
  const { basisOf } = await load('src/ui/components/theme-strength.js');
  const stale = basisOf([], { factorSessionDateByMarket: { US: '2020-01-02' } });
  check(stale?.stale && stale.label === '1/2 미국 종가 기준' && /반영 전/.test(stale.note || '') && !/주도|참고 순위/.test(`${stale.label}${stale.note}`),
    'v60.86 a stale rank basis is a plain dated label with its circumstance as a hover note', stale);
}

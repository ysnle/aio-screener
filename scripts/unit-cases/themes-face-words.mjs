// v61.00 live face-words and screen-structure run of 12/11 (12/10 session) on 테마와 섹터, 금리와 환율 › 금리 and 뉴스 › 주요:
// each view's head carries its own why and next from the screen's facts, a view never repeats another view's sentence,
// a month figure and a 20-session figure on one screen are both dated, and the AI funding chain's credit link reads the
// one credit judgement. Facts and verdicts only — not the wording of a whole paragraph.

export default async function run({ load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
  const { countNumbers, HEAD_ELEMENTS: HEAD } = await load('scripts/lib/screen-structure.mjs');

  // ── 테마 › 요약: a session every group fell, with no cause in the ledger, says which groups led the five-session fall ──
  const { themeFlowSaid, themeMonthWindow } = await load('src/domain/themes/theme-read.js');
  const cells = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { median: v }]));
  const labels = { semis: '반도체', aiInfra: 'AI 인프라', security: '사이버보안', saas: '엔터프라이즈 SaaS', appSoftware: '그 밖 응용 소프트웨어', market: '테마 종목 전체' };
  const read = (d1Values, s5Laggards) => ({
    asOf: '2026-12-10', labelOf: (id) => labels[id],
    windows: [
      { id: 'd1', state: 'rotation', cells: cells(d1Values), rel: { semis: -2.3, aiInfra: -2.3, security: -1.1, saas: 0.1, appSoftware: -1.2 }, leaders: [], laggards: ['semis', 'aiInfra'] },
      { id: 's5', cells: cells({ semis: -13.8, aiInfra: -12.3, security: -11.4, saas: -3, appSoftware: -1.6, market: -4.3 }), rel: { semis: -9.5, aiInfra: -8, security: -7.2, saas: 1, appSoftware: 2.6 }, leaders: [], laggards: s5Laggards },
      { id: 's20', cells: cells({ semis: -16.8, market: -5 }), rel: { semis: -11.3 }, leaders: ['security'], laggards: ['semis'] }
    ]
  });
  const allDown = { semis: -5.5, aiInfra: -5.5, security: -4.3, saas: -3.1, appSoftware: -4.4, market: -3.2 };
  const said = themeFlowSaid(read(allDown, ['semis', 'aiInfra', 'security']), { causeOf: () => null }).text;
  check(/5거래일 하락은 반도체·AI 인프라가 이끌었습니다/.test(said) && HEAD.why.test(said), 'v61.00 12/10: every group fell and the ledger has no cause, so the head says which groups led the five-session fall', said);
  const mixed = themeFlowSaid(read({ ...allDown, saas: 0.4 }, ['semis', 'aiInfra']), { causeOf: () => null }).text;
  check(!/묶음이 모두/.test(mixed), 'v61.00 a session with a group up is not said as every group falling', mixed);
  check(themeMonthWindow('2026-12-10', 'US') === '11/11~12/10 한 달', 'v61.00 the month (21 sessions) is named by its dates, a session before the rotation\'s 20', themeMonthWindow('2026-12-10', 'US'));

  // ── 테마 › 한국: the theme list's own angle of the US session, never 시장 상태 › 한국's sentence ──
  const { koreaThemeTie } = await load('src/domain/themes/korea-theme-tie.js');
  const { koreaSessionLink } = await load('src/domain/market/korea/korea-session-link.js');
  const pending = { state: 'pending', us: { date: '2026-12-10', move: -4.7 }, kr: { date: '2026-12-10', move: 1.7 } };
  const lag = koreaThemeTie({ ...pending, state: 'reflected' }, '2026-12-09');
  check(lag[0]?.id === 'korea-theme-delayed' && lag[0].said.text.includes('12/9') && lag[0].said.text.includes('12/10') && !koreaThemeTie(pending, '').length, 'theme close must precede a reflected claim');
  const tie = koreaThemeTie(pending).map((line) => line.said.text);
  check(tie.length === 2 && /아직 담지 않았습니다/.test(tie[0]) && /12\/11\(금\)/.test(tie[1]) && HEAD.next.test(tie[1]), 'v61.00 pending: the stages do not carry the US session yet, and the next Korean session is the check', tie);
  check(tie.every((text) => countNumbers(text) <= 3), 'v61.00 no tie sentence carries more than three figures', tie);
  const day = (date, close) => ({ date, sox: close, kospi: close, ndx: close });
  const history = [day('2026-12-08', 100), day('2026-12-09', 101), { date: '2026-12-10', sox: 96.25, kospi: 102.7, ndx: 98 }];
  const link = koreaSessionLink({ history });
  const shared = (link?.lines || []).flatMap((line) => line.said.text.split(/(?<=다\.)\s*/)).filter((s) => s.length >= 20);
  const own = koreaThemeTie(link).map((line) => line.said.text);
  check(shared.length >= 2 && own.length === 2 && !shared.some((sentence) => own.some((text) => text.includes(sentence))), 'v61.00 12/11 face-words: 테마 › 한국 printed 시장 상태 › 한국\'s pending sentences word for word', { shared, own });
  check(koreaThemeTie({ state: 'reflected', us: { date: '2026-12-09', move: 1.2 }, kr: { date: '2026-12-10', move: 1.7 } }).length === 1, 'v61.00 reflected: one line, the US session the stages carry');

  // ── 금리와 환율 › 금리: its own release line, with what the 2-year's gap holds up (the why) ──
  const { ratesReleaseLine } = await load('src/ui/components/rate-hub.js');
  const cpi = { date: '2026-12-10', name: '소비자물가(CPI)', reaction: { tnxBp: -1 }, rateLine: '12/10 소비자물가(CPI) 뒤 10년 금리는 하루 -0.01%p — 채권 금리는 거의 그대로였습니다.' };
  const rates = ratesReleaseLine(cpi, 0.905);
  check(rates && !rates.includes(cpi.rateLine) && /추가 인상 기대가 단기 금리를 받치고/.test(rates) && HEAD.why.test(rates), 'v61.00 12/10 CPI: 금리 says the 10-year barely moved and the 2-year\'s gap prices a further hike, not 브리핑\'s line', rates);
  check(rates.split(/(?<=다\.)\s+/).every((text) => countNumbers(text) <= 3), 'v61.00 the rates line keeps three figures or fewer per sentence', rates);
  check(ratesReleaseLine(null, 0.9) === '', 'v61.00 no release, no line');

  // ── 뉴스 › 주요: the reported reason of the index move and the next dated item ──
  const { newsHeadLines } = await load('src/domain/news/news-head.js');
  const ledger = { sessions: { us: '2026-12-10' }, facts: [
    { kind: 'headline', date: '2026-12-10', score: 82, titleKo: '미국 주가, 인플레이션과 엔비디아, AI 자금 조달 우려로 하락하다' },
    { kind: 'headline', date: '2026-12-10', score: 90, titleKo: '애플 선물 마진' },
    { kind: 'upcoming', id: 'upcoming:us-retail:2026-12-16', event: 'us-retail', label: '소매판매', date: '2026-12-16', rank: 'minor', materiality: 25 },
    { kind: 'upcoming', id: 'upcoming:earnings:ORCL:2026-12-14', event: 'earnings', label: '오라클', date: '2026-12-14', hour: 'amc', rank: 'minor', materiality: 15 }
  ] };
  check(newsHeadLines({ ...ledger, facts: {} }).length === 0, 'missing headlines cannot supply a reason');
  const topicOnly = newsHeadLines({ ...ledger, facts: [null, ...ledger.facts.slice(1)] }, { nowMs: Date.parse('2026-12-11T00:00:00Z') });
  check(HEAD.soWhat.test(topicOnly[0]?.said.text) && !topicOnly[0]?.said.text.includes('꼽았습니다') && topicOnly.at(-1)?.id === 'news-next', 'coverage alone does not explain the index move or displace the schedule');
  const lines = newsHeadLines(ledger, { nowMs: Date.parse('2026-12-11T00:00:00Z') }).map((line) => line.said.text);
  // v61.02 (A-01): without a ledger cause the headline's clause is said as the headline's, not as the day's cause.
  check(/^지수 기사 제목은 하락 이유로 인플레이션과 엔비디아, AI 자금 조달 우려를 꼽았습니다/.test(lines[0] || '') && HEAD.why.test(lines[0]), 'v61.00 12/10: the reported reason of the fall is 주요\'s why', lines);
  // 주요's next is the one '다음 확인' selector (schedule.js nextCheckFact): the earliest item still ahead, so 뉴스 and
  // 오늘 name the same item (12/11: 오늘 12/16 소매판매, 뉴스 12/14 오라클).
  check(/^다음 확인은 .*오라클 실적입니다\.$/.test(lines[1] || '') && HEAD.next.test(lines[1]), 'v61.05 주요\'s next is the one selector\'s earliest item (오라클 12/14 before 소매판매 12/16)', lines);

  // ── AI 자금 조달 사슬 ④: the credit link reads the shared credit judgement ──
  const { creditLinkState } = await load('src/domain/themes/ai-funding-chain.js');
  check(creditLinkState({ state: 'neutral', hy20: 5, lowerRated: true }) === 'tighter', 'v61.00 12/4: CCC pulling away from high yield is 부담 커짐, not 변화 없음 from the 20-session HY change alone');
  check(creditLinkState({ state: 'burden', hy20: 0, lowerRated: false }) === 'tighter' && creditLinkState({ state: 'favorable', hy20: 0 }) === 'easier', 'v61.00 the credit axis\'s 부담 and 양호 are the link\'s states');
  check(creditLinkState({ state: 'neutral', hy20: 3, lowerRated: false }) === 'flat' && creditLinkState(null) === null, 'v61.00 a quiet neutral reading is 변화 없음; no judgement, no state');
}

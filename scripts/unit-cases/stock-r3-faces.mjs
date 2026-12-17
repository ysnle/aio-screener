// 종목 / 재무 공시 / 스크리너 faces after the third gap pass of _artifacts/ux-audit-20261202 (COVERAGE-v60.86): the head
// matrix (two sentences, two figures, the four head elements of DESIGN §6.2 C5), researched forward sentences the newer
// report decided, one owner of the valuation-versus-earnings meaning, research "not found" notes off the face, and the
// Korean price header without a dash.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const sentences = (text) => String(text || '').split(/(?<=[가-힣)]\.)\s+(?=\S)/).filter(Boolean).length;
  const figures = (text) => (String(text || '').match(/[+-]?\d[\d,.]*\s*(?:%|배|번)/g) || []).length;
  const { say } = await load('src/domain/shared/claim.js');

  // ── 종목 머리 over the matrix: ≤ 2 sentences, ≤ 2 figures; what (day + move), why (cause or relation), so-what ──
  const { stockHead, nextCheck } = await load('src/domain/entity/stock-read-lead.js');
  const base = { symbol: 'CRM', session: '2026-12-03', move: -4.1, theme: { label: '소프트웨어', change: -1.2 }, index: { label: 'S&P 500', change: -0.3 } };
  const report = { eventDate: '2026-12-03T21:05:00Z' };
  const matrix = {
    reportWithReason: stockHead({ ...base, cause: { kind: 'report', label: '3분기 실적' }, report, meaning: { verdict: say('예상보다 좋았지만 다음 분기 회사 전망이 예상보다 낮았습니다.') } }),
    reportWithoutReason: stockHead({ ...base, report, meaning: { plain: { good: true, text: '예상보다 좋음' } } }),
    calendarOnly: stockHead({ ...base, report, meaning: { plain: { text: '예상 수준' } } }),
    noMultiple: stockHead({ ...base, symbol: 'S', month: { id: 'software', label: '소프트웨어', change: -5.4 } }),
    noReport: stockHead({ ...base, valuation: '예상 이익 대비 주가가 같은 업종보다 낮은 편이라, 이익에 비해 가격 부담이 가벼운 편입니다.' }),
    koreanNoEvents: stockHead({ symbol: '005930.KS', session: '2026-12-02', move: 1.19, theme: { label: '반도체 / HBM', change: 1.6 }, index: { label: '코스피', change: 1.2 }, later: { id: 'kospi', label: '코스피', date: '2026-12-03', change: 3.2 } })
  };
  for (const [name, head] of Object.entries(matrix)) {
    const text = head?.text || '';
    ok(text && sentences(text) <= 2 && figures(text) <= 2, `v60.86 the stock head stays within two sentences and two figures (${name}: ${text})`);
    // C5 what / why / so-what: the day and move, a cause or a comparison, and a second sentence that says what it means.
    ok(/^\d{1,2}\/\d{1,2} [+-]\d/.test(text) || /실적/.test(text.split('. ')[0]), `v60.86 C5 the head opens on what happened (${name}: ${text})`);
    ok(/소식에|첫 반응|보다|같은 폭|실적/.test(text), `v60.86 C5 the head says why or against what (${name}: ${text})`);
    ok(sentences(text) === 2, `v60.86 C5 the head has its so-what sentence (${name}: ${text})`);
  }
  ok(stockHead({ ...base, move: NaN }) === null, 'v60.86 a missing quote gives no head (the price header carries the dated move)');
  // C5 next: the line after the head names the next dated check.
  const next = nextCheck({ symbol: 'CRM', session: '2026-12-03', due: { kind: 'next', date: '2026-12-10', hour: 'amc' }, nowMs: Date.parse('2026-12-04T00:00:00Z') });
  ok(/다음에 볼 것: .*12\/10/.test(next?.text || ''), `v60.86 C5 the next check names the next report day (${next?.text})`);
  // The month median names its window like the session tile ("12/4 하루"): 12/4 printed "최근 한 달 중앙값 -6.4%" with no end.
  const month = nextCheck({ symbol: 'NVDA', session: '2026-12-04', month: { id: 'semiconductor', label: '반도체', change: -6.4, count: 50 } });
  ok(month?.context?.text === '반도체 테마 11/5~12/4 한 달(50종목 중앙값) -6.4%입니다.', `v60.86 int3/int4 the theme month names its sessions' dates, apart from the rotation's 11/6~12/4 (${month?.context?.text})`);
  // int4: the head's month line names the same group, window and basis (it read "최근 한 달 가운데 종목 기준").
  const { stockHead: head4 } = await load('src/domain/entity/stock-read-lead.js');
  const monthHead = head4({ symbol: 'ZZZ', session: '2026-12-04', move: 0.4, month: { id: 'semiconductor', label: '반도체', change: -6.4, count: 50 } });
  ok(/반도체 테마 11\/5~12\/4 한 달\(50종목 중앙값\)은 -6\.4%로/.test(monthHead?.text || '') && !/가운데 종목 기준/.test(monthHead?.text || ''), `v60.86 int4 the head's month says group, window and basis (${monthHead?.text})`);

  // ── 쟁점과 전망: a dated forward sentence the newer report decided becomes its outcome, an undecided one is left out ──
  const { reconcileStory, reconciledText } = await load('src/domain/entity/story-reconcile.js');
  const story = {
    researchedAt: '2026-10-28',
    earnings: { revenue: { value: 115.8 }, segments: [{ name: 'Data Center', revenue: 107.6 }, { name: 'Edge', revenue: 8.2 }] },
    guidance: { latest: [{ period: 'Q3 FY2027', metric: '매출', value: '1,080억 달러 ±2%', givenOn: '2026-08-27' }] }
  };
  const brief = { kind: 'earnings', eventDate: '2026-11-17', figures: [], details: [{ label: '데이터센터', value: '$107.6 billion' }, { label: '엣지', value: '$8.2 billion' }] };
  const rec = reconcileStory(story, brief);
  const prose = '데이터센터 수요가 쟁점이다. Q3 FY2027 가이던스 1,080억 달러의 결과는 2026-11-17에 나온다. 공급 계약 결과는 2026-11-10에 알려진다.';
  const out = reconciledText(prose, rec);
  ok(/^데이터센터 수요가 쟁점이다\. Q3 FY2027 매출: 11\/17 결과 .*회사 전망 상단보다 높음\.$/.test(out), `v60.86 a decided forward sentence reads as its outcome and an undecided dated one is left out (${out})`);
  ok(!/나온다|알려진다/.test(out), `v60.86 no forward sentence the report passed stays on the face (${out})`);
  ok(reconciledText(prose, null) === prose, 'v60.86 without a newer report the researched text is unchanged');
  ok(Math.abs((rec?.segments?.revenue?.value || 0) - 115.8) < 0.01 && rec.segments.revenue.unit === 'USD bn' && rec.segments.segments.every((s) => s.share === undefined),`v60.86 the report's segment rows carry its revenue, so the bars print each share (${JSON.stringify(rec?.segments?.revenue)})`);

  // ── One owner for the valuation-versus-earnings meaning (개요's tie and 쟁점's priced-in read cannot contradict) ──
  const { stockEarningsTie } = await load('src/domain/entity/stock-earnings-tie.js');
  const { PRICED_IN_MEANING } = await load('src/domain/fundamental/priced-in.js');
  const nowMs = Date.parse('2026-11-25T07:00:00Z');
  const tie = stockEarningsTie({ symbol: 'NVDA', row: { factorSessionDate: '2026-11-24', valuationPrice: 150, ret1m: -12, pctFromCloseHigh52w: -40 },
    estimate: { asOf: '2026-11-25T06:00:00Z', fwd: { from: '2027-01', to: '2027-10', eps: 12, minEstimates: 10, up4w: 3, down4w: 1 }, trailing: { eps: 10 } }, calendar: null, nowMs });
  const { APP_READING } = await load('src/domain/content/value-bands.js');
  // v61.02: the same words, labelled as the app's reading (value-bands APP_READING), so 개요 never prints them as a fact.
  ok(tie?.parts?.meaning?.text === `${APP_READING}: ${PRICED_IN_MEANING.ahead}`, `v60.86 far below the high with estimates not cut, 개요 says the priced-in owner's words (${tie?.parts?.meaning?.text})`);
  ok(!/이익이 아니라/.test(tie?.text || ''), `v60.86 개요 never says the opposite reading ("이익이 아니라 …") (${tie?.text})`);

  // ── Researched "not found" notes stay off the face; the sources fold keeps story.unverified ──
  const { withoutUnfound, datedStory } = await load('src/domain/fundamental/research-text.js');
  ok(withoutUnfound('클라우드 호스팅 사업자 - 이번 조사에서 업체명 미확인') === '클라우드 호스팅 사업자', 'v60.86 a dashed not-found tail is dropped');
  ok(withoutUnfound('Cook은 공급 제약을 언급, 업체명은 이번 조사 원문에서 미확인') === 'Cook은 공급 제약을 언급', 'v60.86 a not-found comma clause is dropped, the statement stays');
  ok(withoutUnfound('묶어 싸게 판다. 점유율 수치는 이번 조사에서 확인하지 못했다.') === '묶어 싸게 판다.', 'v60.86 a not-found sentence is dropped');
  const dated = datedStory({ researchedAt: '2026-11-08', sell: { concentration: '단일 고객 의존 공시는 이번 조사에서 미확인.', customers: ['iPhone 판매 채널 (비중 미확인)', '이번 조사에서 미확인'] }, unverified: ['HBM 점유율은 확인하지 못했다'] });
  ok(dated.sell.concentration === '' && JSON.stringify(dated.sell.customers) === '["iPhone 판매 채널"]', `v60.86 a story renders without not-found notes (${JSON.stringify(dated.sell)})`);
  ok(dated.unverified[0] === 'HBM 점유율은 확인하지 못했다', 'v60.86 the unverified list keeps its words for the sources fold');

  // ── 재무 공시 labels and the peer count in one wording ──
  const { metricFaceName } = await load('src/domain/content/display-names.js');
  for (const label of ['고객 유지·확장', '코워크(CoWork)', '잔여 수행의무']) ok(metricFaceName(label) !== label, `v60.86 report metric ${label} has a plain face name (${metricFaceName(label)})`);

  // ── 종목 price header without a price: the dated day move and its basis, never a dash ──
  const { createFakeDocument } = await import('../lib/fake-dom.mjs');
  const { renderTickerHero, summaryState } = await load('src/ui/pages/entity.js');
  const selected = { _currentTickerId: 'MSFT', _aioEntitySummaries: { MSFT: { name: 'Microsoft', history: [] } } };
  const prior = { id: 'AAPL', quote: { value: 42 }, history: [1] };
  if (summaryState(selected, prior).quote !== null || summaryState(selected, { ...prior, id: 'MSFT' }).quote !== prior.quote) fail('ticker summary: a quote belongs only to its issuer');
  const doc = createFakeDocument({ ids: ['ticker-hero-price', 'ticker-hero-chg'] });
  renderTickerHero(doc, { id: '005930.KS', quote: {} }, { _currentTickerId: '005930.KS', _aioGetCanonicalScreenerRows: () => [{ sym: '005930.KS', ret1d: 1.19, factorSessionDate: '2026-12-02' }] });
  const price = doc.getElementById('ticker-hero-price')?.textContent || '';
  const basis = doc.getElementById('ticker-hero-chg')?.textContent || '';
  ok(price === '12/2 종가 +1.2%' && /거래소 종가 기준/.test(basis), `v60.86 a Korean listing without a price shows the dated move and its basis (${price} | ${basis})`);

  // ── 포트폴리오: a holding without a price is counted, never "가격을 아직 못 받은" on the face ──
  const { buildPortfolioRead } = await load('src/domain/portfolio/portfolio-read.js');
  const pfRows = ['NVDA', 'CRM'].map((sym) => ({ sym, sector: 'Technology', pctSma50: -3, pctSma200: -5 }));
  const pf = buildPortfolioRead({ surface: { currencyState: 'converted', baseCurrency: 'KRW', rows: [{ symbol: 'NVDA', value: 600 }, { symbol: 'CRM', value: 400 }, { symbol: '005930.KS', value: null }] }, rows: pfRows });
  const pfText = JSON.stringify(pf);
  ok(pf && /1종목 빼고/.test(pfText) && !/못 받은|가격 미확인/.test(pfText), `v60.86 the portfolio read names an unpriced holding by count only (${pfText.slice(0, 300)})`);

  // ── 스크리너: 돌파 대기 reads in one line; 사후 검증's t value has a plain label ──
  const { setupCardsRead } = await load('src/ui/components/setup-board-view.js');
  const read = setupCardsRead([{ symbol: 'TRV', pivotPct: -0.1, volumeRatio: 1.2 }, { symbol: 'TTE', pivotPct: -1.8, volumeRatio: 0.7 }]);
  ok(/^TRV가 돌파 가격까지 0\.1%로 가장 가깝고, 2곳 중 1곳은 거래가 평소보다 많아/.test(read) && sentences(read) === 1, `v60.86 the 돌파 대기 table opens on one reading (${read})`);
}

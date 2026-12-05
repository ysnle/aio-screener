import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const [root, output, ...specs] = process.argv.slice(2);
if (!root || !output || !specs.length) throw new Error('Use ROOT OUTPUT revision|overlay|capture [revision|overlay|capture …]');
const moduleOf = (rel) => import(pathToFileURL(resolve(root, rel)).href);
const [{ releaseAtMs }, { SCHEDULED_EVENTS }, { expandScreenerArtifact }, { channelRoleOf }, { isFaithfulKoreanTitle }] = await Promise.all([
  moduleOf('src/domain/briefing/schedule.js'), moduleOf('src/domain/briefing/scheduled-events.js'),
  moduleOf('src/data/screener-extended.js'), moduleOf('src/domain/news/channel-claims.js'), moduleOf('scripts/producer/market-narrative.mjs')
]);
const hours = 3600 * 1000;
const fmtKst = (when) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date(when));
const number = (value) => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
function surprise(actual, estimate) {
  const at = number(actual), base = number(estimate);
  return at == null || base == null || base === 0 ? null : Number(((at - base) / Math.abs(base) * 100).toFixed(1)) || 0;
}
const unique = (values) => [...new Set(values)];
const iso = (value) => new Date(value).toISOString();
const day = (value) => iso(value).slice(0, 10);
const readCapture = (path) => path ? JSON.parse(gunzipSync(readFileSync(path))) : null;
const fields = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key] ?? null]));
const official = {
  'us-nfp': { day: '2026-12-04', at: '2026-12-04T13:30:00.000Z', source: 'https://www.bls.gov/schedule/2026/12_sched_list.htm' },
  'us-cpi': { day: '2026-12-10', at: '2026-12-10T13:30:00.000Z', source: 'https://www.bls.gov/schedule/2026/12_sched_list.htm' },
  'us-fed-rate': { day: '2026-12-09', at: '2026-12-09T19:00:00.000Z', source: 'https://www.federalreserve.gov/newsevents/2026-december.htm' },
  'nvda-senate-hearing-20261203': { day: '2026-12-03', at: '2026-12-03T15:00:00.000Z', source: 'https://www.banking.senate.gov/hearings/protecting-americas-ai-advantage-oversight-of-us-export-controls' }
};
const publisherFigures = {
  CRDO: { url: 'https://www.sec.gov/Archives/edgar/data/1807794/000162828026076473/credoq22027ex-991.htm', phrases: ['비GAAP 희석 EPS $1.36', 'GAAP 매출총이익률 63.9 %', '비GAAP 매출총이익률 67.6 %'] },
  MDB: { url: 'https://www.sec.gov/Archives/edgar/data/1441816/000162828026076462/mdb-103126xex991xrelease.htm', phrases: ['총매출 7.8억 달러', '희석 EPS $0.74', '비GAAP 희석 EPS $1.68'] },
  MRVL: { url: 'https://www.sec.gov/Archives/edgar/data/1835632/000110465926133339/tm2630963d1_ex99-1.htm', phrases: ['$0.75 GAAP; $1.11 비GAAP', '39억 달러 +/- 5%'] },
  NNE: { url: 'https://www.sec.gov/Archives/edgar/data/1923891/000149315226054842/ex99-1.htm', phrases: ['약 5.6억 달러', '투자활동 현금흐름 1.8억 달러'] },
  NTAP: { url: 'https://s21.q4cdn.com/371534297/files/content_files/NetApp-Q2-FY27-Earnings-Release_v1.pdf#page=1', phrases: ['영업이익, GAAP 5.8억 달러', '영업이익, 비GAAP 7.1억 달러'] },
  OKTA: { url: 'https://www.sec.gov/Archives/edgar/data/1660134/000166013426000087/okta-20261031.htm', phrases: ['총매출 8.3억 달러', '구독 매출 8.2억 달러'] }
};
const titles = new Map([
  ['Treasuries Fall as Traders Look Ahead to Jobs Data, Fed Meeting', ['가격과 수익률의 역전', '미 국채 가격 하락. 원문 제목은 수익률 하락을 말하지 않는다.']],
  ['Apple Alleges 481 Secrets Stolen by OpenAI Are ‘Tip’ of Iceberg', ['주장 귀속', '애플이 주장한다는 말이 빠져 절도가 확정된 사실처럼 읽힌다.']],
  ['Tesla Shares Rise on Report SpaceX Takeover Is Drawing Near', ['보도 귀속·인수 주체', '보도라는 유보는 남았지만 한국어 문구는 스페이스X가 인수 대상처럼 읽힌다.']],
  ['UK subsidiary of Iran\'s Bank Sepah to enter administration', ['법적 절차', 'Administration은 기업 관리·도산 절차 문맥이다. 관리 체제는 법적 상태를 알리지 못한다.']],
  ['TSX futures rise on commodity strength; investors await bank earnings', ['상품 범주', 'Commodity는 이 문맥에서 원자재를 뜻한다. 재료 강세는 시장 범주를 잃는다.']],
  ['SpaceX to use Bloom fuel cells for Texas AI data center, Bloomberg News reports', ['보도 귀속', 'Bloomberg의 보도라는 단서가 빠진다.']],
  ['Nvidia CEO Says He Doesn’t Think He Gave Alice Huang Sensitive Information', ['불확실성·전문용어', 'Doesn’t think의 유보가 사라지고 sensitive가 기민으로 바뀐다.']],
  ['Microsoft Outlook outage could cost nearly $500 million in lost revenue, exec says', ['가능성·상한·화자', '회사 임원의 가능성 언급이 확정형 예상으로 바뀌고 nearly와 화자가 빠졌다.']],
  ['Stocks mixed as dollar holds gains on hawkish Fed bets', ['시장 방향', '혼조가 매수세 약화로 바뀌고 달러가 상승분을 유지했다는 관측이 사라졌다.']],
  ['Stocks Climb as AI Trade Revival Spurs Bond Losses', ['금융 용어', 'AI trade는 AI 관련 투자 흐름이다. 무역은 다른 사건을 가리킨다.']],
  ['U.S. Treasury Yields Rise on Wall Street Optimism; Eurozone Yields Shake off Lower Inflation Data', ['비교 계열 누락', '유로존 채권 반응 절반이 빠졌다.']],
  ['Bitcoin Holds Above $60,000 as Tech Shares Rally on AI Trade', ['관련 맥락', '최신 자료판은 기술주 반등 절을 없앴다. 기준판은 반등을 보존했지만 AI 거래라는 어휘가 모호하다.']],
  ['US LNG investor MidOcean spends almost $3 bln in Santos share buying', ['수치 비교 방향', '거의 30억 달러를 30억 달러 이상으로 뒤집었다.']],
  ['US Stocks Drop as Huang Draws Lawmaker Criticism', ['주체·대상 뒤섞임', 'Huang이 의원의 비판을 받았다는 뜻이다. 황 의원이 비판한 것처럼 읽힌다.']],
  ['South Korea Inflation Stays Sticky Despite BOK’s Tightening Bias', ['경제 용어', '물가 상승률이 쉽게 둔화하지 않는다는 뜻이다. 인플레이션이 고수한다는 번역은 주체와 뜻을 잃는다.']],
  ['Israel Raids Extremist Settlements As West Bank Violence Surges', ['사건 수단 구체화', 'Raids를 공습으로 구체화할 근거가 제공된 원문 제목에 없다.']],
  ['FTSE 100 closes at two-week high on gains in commodities, banks', ['시점·범주', '마감이 진행형으로 바뀌고 자원 관련주·은행주의 상승이 기업 이익처럼 읽힌다.']]
]);

function replay(spec) {
  const [revision, overlay, capturePath] = spec.split('|');
  const inputs = {};
  const read = (name) => {
    const candidate = overlay && join(overlay, `${name}.json`);
    const path = candidate && existsSync(candidate) ? candidate : join(root, 'public-data', `${name}.json`);
    const bytes = readFileSync(path);
    inputs[name] = createHash('sha256').update(bytes).digest('hex');
    return JSON.parse(bytes);
  };
  const ledger = read('market-day');
  const now = Date.parse(ledger.generatedAt);
  const data = read('data');
  const screener = expandScreenerArtifact(read('screener'));
  const events = read('event-briefs');
  const calendar = read('earnings-calendar');
  const macro = read('macro-calendar');
  const telegram = read('telegram-digest');
  const captures = capturePath ? capturePath.split(',').map(readCapture) : [];
  if (captures.some((capture) => capture.dataRevision !== revision)) throw new Error(`Capture revision mismatch for ${revision}`);
  const states = captures.flatMap(({ states }) => states);
  const rendered = states.flatMap((state) => state.rendered.map((node) => ({ ...node, route: state.route, action: state.action })));
  const cases = [], notes = [];
  const check = (family, id, expected, actual, basis = null) => {
    const outcome = JSON.stringify(expected) === JSON.stringify(actual) ? 'match' : 'difference';
    cases.push({ family, id, expected, actual, outcome, basis });
  };

  const grouped = Map.groupBy(ledger.facts, ({ id }) => id);
  for (const [id, facts] of grouped) {
    if (facts.length > 1) check('fact-identity', id, 1, facts.length, facts.map((fact) => fields(fact, ['label', 'kind', 'event', 'date'])));
  }

  const sourceNews = [...(data.news || []), ...(data.newsIntraday || [])];
  for (const fact of ledger.facts) {
    const { id, kind } = fact;
    if (kind === 'headline' && fact.src.kind === 'news') {
      const source = sourceNews.find((item) => item.title === fact.title && (item.link || null) === fact.src.link);
      let actual = null;
      if (source) {
        const stamp = Date.parse(source.publishedAt || source.pubDate || source.datetime || source.eventTime || '');
        actual = { at: Number.isFinite(stamp) ? iso(stamp) : null, source: source.source || null, inside: stamp >= now - 36 * hours && stamp <= now + hours };
      }
      check('headline-artifact', id, { at: fact.at, source: fact.src.source, inside: true }, actual, { title: fact.title, ko: fact.titleKo, link: fact.src.link });
    } else if (kind === 'headline' && fact.src.kind === 'company-news') {
      const [, ticker, ordinal] = id.split(':');
      const row = screener.data[ticker];
      const memo = String(row?.newsMemo || '').split(' · ').map((text) => text.match(/^\[(\d{2}-\d{2})\]\s*(.*)$/) || [text, null, text]).filter((item) => item[2]?.trim())[Number(ordinal)];
      const stamp = Date.parse(row?.newsTs || row?.newsObservedAt || '');
      const originalDate = memo?.[1];
      check('memo-artifact', id, { title: fact.title, at: fact.at, inside: true }, memo && Number.isFinite(stamp) ? { title: memo[2].trim(), at: iso(stamp), inside: stamp >= now - 36 * hours && stamp <= now + hours } : null, { ticker, originalDate });
      const sourceDate = fmtKst(fact.at).slice(5, 10);
      if (originalDate && originalDate !== fact.date.slice(5)) notes.push({ item: 'memo-article-day-vs-batch-day', id, articleMonthDay: originalDate, ledgerDate: fact.date, ledgerKstDay: sourceDate, sameTitle: memo[2].trim() === fact.title });
    } else if (kind === 'analyst') {
      const [ticker] = fact.subjects;
      const source = telegram.signals.filter((row) => row.kind === 'pt' && row.ticker === ticker && row.date >= day(now - 48 * hours));
      const count = (word) => source.filter((row) => row.direction === word).length;
      const date = source.map((row) => row.date).sort().at(-1) ?? null;
      const roles = unique(source.map(({ post }) => channelRoleOf(post, telegram.sourceCatalog)).filter(Boolean));
      check('analyst-channel-count', id, { ...fields(fact, ['raises', 'cuts', 'others', 'date']), channel: fact.src.channel ?? null },
        { raises: count('raise'), cuts: count('cut'), others: source.length - count('raise') - count('cut'), date, channel: roles.length === 1 ? roles[0] : null },
        { postKeys: source.map(({ broker, date, post, direction }) => ({ broker, date, post, direction })), source: fact.src });
    } else if (kind === 'brief') {
      const row = events.briefs.find((item) => item.id === fact.briefId);
      check('filing-brief-identity', id, { symbol: fact.subjects[0], date: fact.date, sourceKind: fact.src.kind, sourceTitle: fact.src.title },
        row && { symbol: row.symbol, date: row.eventDate, sourceKind: row.source?.kind, sourceTitle: row.source?.title }, row && fields(row.source, ['url', 'accession', 'fetchedAt', 'sha256']));
    } else if (kind === 'earnings' || fact.event === 'earnings') {
      const row = calendar.earnings.find(({ symbol, date }) => symbol === fact.subjects[0] && date === fact.date);
      const stated = kind === 'earnings' ? { eps: fact.epsSurprise, revenue: fact.revenueSurprise } : null;
      const computed = kind === 'earnings' && row ? { eps: surprise(row.epsActual, row.epsEstimate), revenue: surprise(row.revenueActual, row.revenueEstimate) } : null;
      check('earnings-calendar-artifact', id, { matchingSource: true, hour: fact.hour, surprise: stated }, { matchingSource: !!row, hour: row?.hour || null, surprise: computed }, row && fields(row, ['symbol', 'date', 'epsActual', 'epsEstimate', 'revenueActual', 'revenueEstimate']));
      if (kind === 'upcoming' && row) {
        const filings = events.briefs.filter((item) => item.symbol === row.symbol && item.eventDate < row.date && Math.abs(Date.parse(item.eventDate) - Date.parse(row.date)) <= 48 * hours);
        for (const filing of filings) notes.push({ item: 'nearby-official-filing-before-upcoming-calendar-row', id, calendar: row, filing: fields(filing, ['id', 'headline', 'eventDate', 'publishedAt', 'source']) });
      }
    }
    if (fact.event in official && kind === 'upcoming') {
      const observed = official[fact.event];
      const registry = SCHEDULED_EVENTS.find((item) => item.id === fact.event);
      const scheduled = registry ? Date.parse(registry.atKst) : releaseAtMs(fact.event, fact.date);
      check('official-calendar-clock', id, { date: observed.day, timestamp: observed.at }, { date: fact.date, timestamp: Number.isFinite(scheduled) ? iso(scheduled) : null },
        { source: observed.source, local: fmtKst(observed.at), scheduleKeys: Object.keys(macro.schedules).filter((key) => macro.schedules[key]?.includes(fact.date) && (key === fact.event || (key === 'us-fomc' && fact.event === 'us-fed-rate'))) });
    }
    if (kind === 'headline' && titles.has(fact.title)) {
      const [category, why] = titles.get(fact.title);
      notes.push({ item: 'manual-title-reading', id, original: fact.title, translated: fact.titleKo, category, why,
        validatorAccepts: isFaithfulKoreanTitle(fact.title, fact.titleKo),
        exactVisibleTitles: unique(rendered.filter(({ text }) => text.includes(fact.titleKo || fact.title)).map(({ route, action }) => `${route}/${action}`)) });
    }
  }

  for (const state of states) {
    if (state.route !== 'fundamental' || !state.action.startsWith('deep-link:') || state.action.endsWith(':NVDA')) continue;
    const ticker = state.action.split(':').at(-1), row = events.briefs.find(({ symbol }) => symbol === ticker);
    if (!row) continue;
    const reaction = row.reaction;
    const scope = unique(state.rendered.filter(({ scope }) => scope === 'fund-event-brief').map(({ text }) => text));
    const priceLine = scope[scope.indexOf('주가 반응') + 1] || '';
    const verified = publisherFigures[ticker];
    if (verified) check('issuer-figures-on-screen', ticker, verified.phrases, verified.phrases.filter((phrase) => scope.some((text) => text.includes(phrase))), { url: verified.url });
    if (reaction?.basis === 'latest-trade') {
      const time = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(reaction.extendedAt));
      const session = time >= '16:00' ? '시간외' : time < '09:30' ? '프리마켓' : '장중';
      const pctText = `${reaction.extendedPct > 0 ? '+' : ''}${reaction.extendedPct.toFixed(1)}%`;
      const cell = state.rendered.find(({ scope, node, text }) => scope === 'fund-event-brief' && node === 'dd' && text === priceLine);
      check('issuer-reaction-screen', ticker, { pct: true, closeBasisWord: false, comparisonBasis: true, extendedHoursWord: session !== '장중' },
        { pct: priceLine.includes(pctText), closeBasisWord: /첫 거래일|정규장 종가/.test(priceLine), comparisonBasis: !!cell?.title?.includes('발표 직전 정규장 종가 대비'), extendedHoursWord: priceLine.includes('시간외') },
        { priceLine, title: cell?.title, expectedTradingSession: session, eastCoastTime: time, source: row.source, reaction });
      if (Date.parse(reaction.extendedAt) > Date.parse(reaction.checkedAt)) notes.push({ item: 'trade-newer-than-stated-check', ticker, trade: reaction.extendedAt, checked: reaction.checkedAt });
    } else if (reaction?.basis === 'close' && Number.isFinite(reaction.firstPct)) {
      const pctText = `${reaction.firstPct > 0 ? '+' : ''}${reaction.firstPct.toFixed(1)}%`;
      check('issuer-reaction-screen', ticker, `첫 거래일 ${pctText}`, priceLine, { source: row.source, reaction });
      const screenerRow = screener.data[ticker];
      const screenerDay = screenerRow?.factorSessionDate || screener.factorSessionDateByMarket?.US;
      const screenerRet = number(screenerRow?.ret1d);
      if (screenerDay === reaction.firstDate && screenerRet !== null) {
        check('issuer-reaction-cross-source', ticker, Number(screenerRet.toFixed(1)), reaction.firstPct, { screenerDay, screenerRet, benchmarkDay: reaction.baseDate, benchmarkClose: reaction.baseClose });
      }
    }
    if (ticker === 'NNE') {
      const firstPublicAt = '2026-11-30T21:05:00.000Z';
      const source = 'https://www.globenewswire.com/news-release/2026/11/30/3412452/0/en/nano-nuclear-reports-fy-2026-financial-results-and-provides-business-update.html';
      check('issuer-first-publication-date', ticker, day(firstPublicAt), row.eventDate, { source, firstPublicAt, edgarAccepted: row.publishedAt, reaction, wording: scope.slice(0, 5) });
      if (reaction?.basis === 'close') {
        const baseline = JSON.parse(readFileSync(join(root, 'public-data', 'screener.json'), 'utf8'));
        const previousSpec = specs.find((spec) => spec.startsWith('1769762d'));
        if (previousSpec) {
          const previous = JSON.parse(readFileSync(join(previousSpec.split('|')[1], 'screener.json'), 'utf8'));
          const base = baseline.data.NNE.valuationPrice, after = previous.data.NNE.valuationPrice;
          const firstExpected = baseline.factorSessionDateByMarket.US === day(firstPublicAt) && previous.factorSessionDateByMarket.US === '2026-12-01';
          if (firstExpected) check('issuer-first-public-reaction', ticker, { firstDate: '2026-12-01', firstPct: Number(((after / base - 1) * 100).toFixed(1)) },
            fields(reaction, ['firstDate', 'firstPct']), { source, firstPublicAt, base, after, series: 'adjusted-close valuationPrice' });
        }
      }
    }
  }

  const home = states.find(({ route, action }) => route === 'home' && action === 'default');
  const screenerState = states.find(({ route, action }) => route === 'screener' && action === 'default');
  if (home && screenerState) {
    const quoteBanner = home.known.marketBasis[0];
    const priceCell = screenerState.tables[0]?.rows.find(({ key }) => key === 'AAPL')?.cells.find(({ column }) => column === 'price');
    const seriesDay = ledger.sessions.us;
    const factorDay = screener.factorSessionDateByMarket.US;
    if (seriesDay !== factorDay) {
      const run = read('freshness/refresh-data');
      notes.push({ item: 'mixed-market-and-factor-sessions', seriesDay, factorDay, quoteBanner, aaplPrice: priceCell,
        homePrices: home.known.homeStrip, marketCaptureClock: data.meta.generatedAt, marketFreshness: run.artifacts['history.json'] });
    }
  }

  const summary = {};
  for (const { family, outcome } of cases) {
    summary[family] ??= { match: 0, difference: 0 };
    summary[family][outcome] += 1;
  }
  return { revision, ledgerGeneratedAt: ledger.generatedAt, inputs, referenceClocks: unique(captures.map(({ clock }) => clock)), browserStates: states.length, summary, cases, notes };
}

const results = specs.map(replay);
writeFileSync(output, `${JSON.stringify({ results, official, publisherFigures }, null, 2)}\n`);
for (const { revision, summary, notes } of results) console.log(JSON.stringify({ revision, summary, notes: Object.fromEntries([...Map.groupBy(notes, (note) => note.item)].map(([type, rows]) => [type, rows.length])) }));

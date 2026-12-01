// Chat tools about one listed company. Each wraps a reader the screens already use; none computes anything new.
// A tool returns { text, asOf, entities } or { error } (the registry turns both into the model's tool output).
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { closeBasisLine } from '../../data/settled-daily-bars.js';
import { chatTechnicalBlock, chatLevelSummary } from '../context/technical-lines.js';
import { fundFactsText, isFundRow, krFundamentalsText, krConsensusText } from '../context/kr-stock-facts.js';
import { chatStockTrendLine, screenRowFor } from '../context/stock-trend-line.js';
import { companyProfileEntry, companyStoryFor, requestCompanyStory } from '../../data/company-profiles.js';
import { consensusRowFor, requestConsensusEstimates, CONSENSUS_KEY } from '../../data/consensus-estimates.js';
import { COMPANY_PROFILE_INDEX, EARNINGS_CALENDAR, EVENT_BRIEFS, loadArtifact } from '../../data/artifact-registry.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { storyFreshness } from '../../domain/entity/company-story.js';
import { buildConsensusPoint } from '../../domain/fundamental/consensus-read.js';
import { buildPricedInRead } from '../../domain/fundamental/priced-in.js';
import { buildFiscalRead, parseFiscalHistory } from '../../domain/fundamental/fiscal-read.js';
import { cashChainFactLines } from '../../domain/fundamental/earnings-quality.js';
import { formatScreenerPrice } from '../../domain/instruments/listing-market.js';
import { readNumber, signedText } from '../../domain/shared/number.js';
import { priceUnitOf } from '../../domain/instruments/market-instruments.js';
import { isoDay, stampDay as day } from '../../domain/shared/session-date.js';
import { instrumentOnlyText, isKrSymbol, resolveToolSymbol, symbolLabel, unknownSymbolText } from './symbol.js';

const SYMBOL = { type: 'string', description: '티커나 화면에 등록된 회사 이름. 한국 종목은 여섯 자리 코드나 회사 이름. 지수·금리·환율·원자재·코인은 이름(코스피, 나스닥 100, 원달러, 유가, 금, 비트코인)이나 차트 기호(^GSPC, KRW=X, CL=F, BTC-USD)' };
const objectSchema = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const clampInt = (value, min, max, fallback) => { const number = readNumber(value); return number == null ? fallback : Math.min(max, Math.max(min, Math.round(number))); };

function waitFor(start, ms) {
  let timer = null;
  return new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
    try { start(resolve); } catch (_) { resolve(); }
  }).finally(() => clearTimeout(timer));
}

const DAY_MS = 86400000;
const HISTORY_ROWS = 120;
// How far back the chart request reaches for a period that starts on `from`.
const CHART_RANGES = Object.freeze([[1.9, '2y'], [4.9, '5y'], [Infinity, '10y']]);
const rangeFor = (from, now) => { const years = (now - Date.parse(`${from}T00:00:00Z`)) / (365 * DAY_MS); return CHART_RANGES.find(([reach]) => years <= reach)[1]; };

const priceHistory = {
  name: 'price_history',
  description: '한 종목·지수·원자재·환율·코인의 완료된 일봉(종가·고가·저가)을 돌려준다. 최근 sessions 거래일(5~120), 또는 from~to 날짜 구간(과거 특정일·특정 기간 질문: "지난달", "작년 10월 이후", "3월 저점부터")을 준다. 구간을 주면 구간 첫 종가와 끝 종가, 변화율, 구간 고가·저가와 날짜를 함께 돌려준다. 진행 중인 오늘 봉은 빠진다.',
  parameters: objectSchema({ symbol: SYMBOL, sessions: { type: 'integer', description: '최근 거래일 수(5~120). from을 주면 무시된다' },
    from: { type: ['string', 'null'], description: '구간 시작일 YYYY-MM-DD. 최근 거래일만 볼 때는 null' }, to: { type: ['string', 'null'], description: '구간 끝일 YYYY-MM-DD. 오늘까지면 null' } }),
  maxChars: 6000,
  label: (args, root) => `${symbolLabel(root, resolveToolSymbol(root, args?.symbol) || args?.symbol)} 가격 기록`,
  async run({ symbol, sessions, from, to }, { root, signal, now }) {
    const sym = resolveToolSymbol(root, symbol);
    if (!sym) return { error: unknownSymbolText(symbol) };
    const start = day(from), end = day(to);
    if ((from && !start) || (to && !end) || (start && end && start > end)) return { error: '구간 날짜는 YYYY-MM-DD이고 시작일이 끝일보다 앞서야 합니다.' };
    const data = await loadCompletedDailyBars(root, sym, { signal, ...(start ? { range: rangeFor(start, now) } : {}) });
    const all = data?.bars || [];
    const bars = start ? all.filter((bar) => bar.time >= start && (!end || bar.time <= end)) : all.slice(-clampInt(sessions, 5, 120, 60));
    if (!bars.length) return { error: start ? `${sym}의 ${start}~${end || '오늘'} 구간 일봉이 없습니다(상장 전이거나 자료 범위 밖).` : `${sym}의 완료된 일봉을 받지 못했습니다.` };
    const price = (value) => formatScreenerPrice(value, priceUnitOf(sym, data?.payload?.meta?.currency));
    const row = (bar) => `${bar.time} 종가 ${price(bar.close)} (고 ${price(bar.high)} · 저 ${price(bar.low)})`;
    const name = symbolLabel(root, sym);
    // An instrument's closes are the app's recorded ones where the history holds the day (settled-daily-bars.js).
    const basis = closeBasisLine(data.basis);
    const head = `【${sym}${name !== sym ? ` ${name}` : ''} 완료된 일봉 ${bars.length}거래일】${basis ? `\n${basis}` : ''}`;
    if (!start) return { text: `${head}\n${bars.map(row).join('\n')}`, asOf: `${bars.at(-1).time} 종가`, entities: [sym] };
    // The period's own facts, so an answer about a past stretch reads them instead of working them out.
    const high = bars.reduce((best, bar) => (bar.high > best.high ? bar : best)), low = bars.reduce((best, bar) => (bar.low < best.low ? bar : best));
    const first = bars[0], last = bars.at(-1);
    const summary = `${sym} 구간 요약(${first.time}~${last.time}): 첫 종가 ${price(first.close)} → 끝 종가 ${price(last.close)}, 변화 ${signedText((last.close / first.close - 1) * 100, 1)}% · 구간 고가 ${price(high.high)}(${high.time}) · 구간 저가 ${price(low.low)}(${low.time})`;
    // A long period lists every fifth session and always its last one.
    const step = Math.ceil(bars.length / HISTORY_ROWS);
    const listed = bars.filter((_, index) => index % step === 0 || index === bars.length - 1);
    return { text: `${head}\n${summary}${step > 1 ? `\n아래는 ${step}거래일 간격의 종가다.` : ''}\n${listed.map(row).join('\n')}`, asOf: `${last.time} 종가`, entities: [sym] };
  }
};

const technicals = {
  name: 'technicals',
  description: '최대 세 종목(또는 지수·원자재·환율·코인)의 차트 화면 판정을 완료된 일봉으로 돌려준다: 가격 레벨(20·50·200일선 가격과 종가 거리, 52주 고점·저점과 날짜, 직전 스윙 저점·고점, 하루 평균 변동폭, 레벨 지도), 전환 조건 가격, 셋업 점검표, 스크리너 진입 시점 분류, 종목 렌즈(논지 조건·깨짐 신호). 지금 사도 되는지·진입 구간 질문의 조건부 시나리오에 쓴다.',
  parameters: objectSchema({ symbols: { type: 'array', items: SYMBOL, description: '종목 1~3개' } }),
  maxChars: 6000,
  label: (args, root) => `${(Array.isArray(args?.symbols) ? args.symbols : []).slice(0, 3).map((raw) => symbolLabel(root, resolveToolSymbol(root, raw) || raw)).join('·')} 차트 지표`,
  async run({ symbols }, { root, signal }) {
    const asked = (Array.isArray(symbols) ? symbols : []).slice(0, 3);
    const known = asked.map((raw) => resolveToolSymbol(root, raw)).filter(Boolean);
    const unknown = asked.filter((raw) => !resolveToolSymbol(root, raw));
    if (!known.length) return { error: unknownSymbolText(asked.join(', ')) };
    const block = String(await chatTechnicalBlock([...new Set(known)], { root, signal }) || '').trim();
    // The block states each symbol's last completed close as "• 종가 <price> (<day>, …"; a held block has none.
    const dates = [...block.matchAll(/• 종가 [^(\n]*\(([^,)\n]+)/g)].map((match) => isoDay(match[1].trim())).filter(Boolean).sort();
    if (!block || !dates.length) return { error: `${known.join(', ')}의 차트 일봉을 받지 못해 기술 지표를 계산하지 않았습니다.` };
    return { text: block + (unknown.length ? `\n${unknownSymbolText(unknown.join(', '))}` : ''), asOf: `${dates.at(-1)} 종가`, entities: known };
  }
};

const trend = {
  name: 'trend',
  description: '한 종목의 주가 추이 한 줄(50·200일선 추세, 5거래일·1개월·3개월 수익률, 52주 범위 위치, RSI)을 종목 화면과 같은 값으로, 50·200일선·52주 고점·저점·직전 스윙 저점의 가격 한 줄과 함께 돌려준다.',
  parameters: objectSchema({ symbol: SYMBOL }),
  label: (args, root) => `${symbolLabel(root, resolveToolSymbol(root, args?.symbol) || args?.symbol)} 주가 추이`,
  async run({ symbol }, { root }) {
    const sym = resolveToolSymbol(root, symbol);
    if (!sym) return { error: unknownSymbolText(symbol) };
    if (instrumentOnlyText(sym)) return { error: instrumentOnlyText(sym) };
    const [line, levels] = await Promise.all([chatStockTrendLine(sym, { root, timeoutMs: 6000 }), chatLevelSummary(sym, { root, timeoutMs: 6000 })]);
    const session = day(screenRowFor(root, sym)?.row?.factorSessionDate);
    if (!line || !session) return { error: `${sym}의 주가 추이 자료가 없습니다(종목 화면에도 추세가 표시되지 않는 종목).` };
    return { text: `[주가 추이] ${sym}: ${line}${levels ? `\n[${sym} ${levels}]` : ''}`, asOf: `${session} 종가`, entities: [sym] };
  }
};

const fundamentals = {
  name: 'fundamentals',
  description: '미국 상장 종목의 공용 SEC 연간 공시 재무(매출·이익·현금·부채 등 공시된 항목만)를 돌려준다. ETF는 분배금(최근 12개월 주당 금액·횟수·수익률·배당락일)과 기간 수익률을 돌려준다. 한국 종목은 앱에 있는 값(스크리너 행의 배당·수익률, 조사된 최근 분기 실적과 사업부)과 수집하지 않는 항목을 돌려준다.',
  parameters: objectSchema({ symbol: SYMBOL }),
  label: (args, root) => `${symbolLabel(root, resolveToolSymbol(root, args?.symbol) || args?.symbol)} 재무`,
  async run({ symbol }, { root, now }) {
    const sym = resolveToolSymbol(root, symbol);
    if (!sym) return { error: unknownSymbolText(symbol) };
    if (instrumentOnlyText(sym)) return { error: instrumentOnlyText(sym) };
    if (isKrSymbol(sym)) return krStockTool(root, sym, now, krFundamentalsText);
    // A fund files no company financials: the answer is its distributions and returns, and what the app does not hold.
    // A fund outside the universe is read once through the on-demand reader (the trend line's request).
    if (!screenRowFor(root, sym)) await chatStockTrendLine(sym, { root, timeoutMs: 6000 });
    const found = screenRowFor(root, sym);
    const onDemand = typeof root?._aioOnDemandSymbol === 'function' ? root._aioOnDemandSymbol(sym) : null;
    if (isFundRow({ ...found, etf: onDemand?.etf === true })) {
      const session = day(found?.row?.factorSessionDate);
      return { text: fundFactsText(sym, found?.row || null).text, asOf: session ? `${session} 종가` : `${new Date(now).toISOString().slice(0, 10)} 조회, 수집 자료 없음`, entities: [sym] };
    }
    // The stock screen's SEC reader and formatter (src/app/bootstrap.js, compatibility-globals.js), as the chat's deep block reads them.
    if (typeof root?.AIO?.readPublicFundamentals !== 'function' || typeof root?.AIO?.formatSecResearchEvidence !== 'function') return { error: '공시 재무 자료를 읽을 수 없습니다.' };
    const record = (await root.AIO.readPublicFundamentals([sym]))?.[sym] || null;
    const text = record ? root.AIO.formatSecResearchEvidence(record, now) : '';
    const filed = day(record?.filedAt) || day(record?.acceptedAt) || day(record?.availableAt);
    if (!text || !filed) return { error: `${sym}의 현재 공용 SEC 연간 재무 자료가 없습니다.` };
    // The 재무 공시 screen's cash chain (operating cash → capital spending → free cash → share count → runway), from the
    // same annual history and the same row builder; nothing is added when the history does not load.
    let annual = root?._aioSecFiscalHistory?.[sym] || '';
    if (!annual) await waitFor((done) => loadArtifact(root, 'sec-fiscal-history.json').then((artifact) => { annual = String(artifact?.data?.[sym] || ''); }).catch(() => null).then(done, done), 5000);
    const chain = annual ? cashChainFactLines(buildFiscalRead({ symbol: sym, fundamentals: { ...record, fiscalHistory: parseFiscalHistory(annual) } })) : [];
    const chainText = chain.length ? `\n【현금 사슬 · 연간 공시, 화면과 같은 규칙】\n${chain.join('\n')}` : '';
    return { text: `${text.trim()}${chainText}`, asOf: `SEC 공시 ${filed}`, entities: [sym] };
  }
};

const companyStory = {
  name: 'company_story',
  description: '한 종목의 조사된 기업 분석(사업 구조·경쟁·논쟁점)을 종목 화면과 같은 글로 돌려준다. 조사된 종목만 있다.',
  parameters: objectSchema({ symbol: SYMBOL }),
  label: (args, root) => `${symbolLabel(root, resolveToolSymbol(root, args?.symbol) || args?.symbol)} 기업 분석`,
  async run({ symbol }, { root, now }) {
    const sym = resolveToolSymbol(root, symbol);
    if (!sym) return { error: unknownSymbolText(symbol) };
    if (instrumentOnlyText(sym)) return { error: instrumentOnlyText(sym) };
    if (!companyStoryFor(root, sym) && !(root?.[COMPANY_PROFILE_INDEX.key] && !companyProfileEntry(root, sym))) {
      await waitFor((done) => requestCompanyStory(root, sym, done), 5000);
    }
    const story = companyStoryFor(root, sym);
    const text = String(root?.__aioCompanyStories?.context?.[sym] || '').trim();
    const researched = day(story?.researchedAt);
    if (!story || !text || !researched) return { error: `${sym}의 조사된 기업 분석이 없습니다.` };
    // The 종목 screen warns when a report or quarter filing came after the research day; the tool states the same
    // fact from the same storyFreshness and the same three records, so the AI never serves older segment numbers as current.
    const freshness = await storyFreshnessFor(root, story, sym, now);
    if (freshness.state !== 'stale') return { text, asOf: `조사 ${researched}`, entities: [sym] };
    const when = freshness.newReport ? `${freshness.newReport} 새 실적 발표` : `${freshness.newQuarterEnd}에 끝난 분기 공시`;
    const stale = `${when} 이전 조사입니다. 아래 사업부 숫자는 그 전 보고서 기준이고, 새 숫자는 fundamentals·consensus 도구에 있습니다.`;
    return { text: `${stale}\n${text}`, asOf: `조사 ${researched} · ${freshness.newReport ? `새 실적 ${freshness.newReport}` : `분기 종료 ${freshness.newQuarterEnd}`}`, entities: [sym] };
  }
};

// The three records the 종목 screen hands storyFreshness (src/ui/pages/entity.js): the earnings calendar, the earnings
// briefs and the SEC quarter string for this symbol, loaded through the same shared artifacts. A record that does not
// load leaves the state 'unknown', and the tool then says nothing about freshness, as the screen does.
async function storyFreshnessFor(root, story, sym, now) {
  let quarters = root?._aioSecQuarterHistory?.[sym] || '';
  await waitFor((done) => Promise.all([
    refreshSharedArtifact(root, EARNINGS_CALENDAR).catch(() => null),
    refreshSharedArtifact(root, EVENT_BRIEFS).catch(() => null),
    quarters ? null : loadArtifact(root, 'sec-fiscal-history.json').then((artifact) => { quarters = String(artifact?.quarters?.[sym] || ''); }).catch(() => null)
  ]).then(done, done), 5000);
  const today = new Date(Number.isFinite(now) ? now : Date.now()).toISOString().slice(0, 10);
  return storyFreshness(story, root?.[EARNINGS_CALENDAR.key]?.earnings || [], today, { briefs: root?.[EVENT_BRIEFS.key]?.briefs || [], quarters });
}

// A KRX listing's fundamentals or consensus: what the app holds (screener row, researched story) and one line naming what
// it does not collect. The story's numbers carry the 종목 screen's freshness warning when a newer report is out.
async function krStockTool(root, sym, now, format) {
  if (!companyStoryFor(root, sym) && !(root?.[COMPANY_PROFILE_INDEX.key] && !companyProfileEntry(root, sym))) {
    await waitFor((done) => requestCompanyStory(root, sym, done), 5000);
  }
  const story = companyStoryFor(root, sym);
  const researched = day(story?.researchedAt);
  const row = screenRowFor(root, sym)?.row || null;
  const { text, held } = format(sym, { row, story: researched ? story : null });
  const freshness = researched ? await storyFreshnessFor(root, story, sym, now) : null;
  const stale = freshness?.state === 'stale' ? `${freshness.newReport ? `${freshness.newReport} 새 실적 발표` : `${freshness.newQuarterEnd}에 끝난 분기 공시`} 이전 조사라 아래 조사 숫자는 그 전 보고서 기준입니다.\n` : '';
  const session = day(row?.factorSessionDate);
  const today = new Date(Number.isFinite(now) ? now : Date.now()).toISOString().slice(0, 10);
  const asOf = [session ? `${session} 종가` : '', researched ? `조사 ${researched}` : ''].filter(Boolean).join(' · ') || `${today} 조회, 수집 자료 없음`;
  return { text: `${stale}${text}`, asOf, entities: held ? [sym] : [] };
}

// The next scheduled earnings release within 60 days ('' when the calendar has none or cannot be read).
async function nextEarningsLine(root, sym, now) {
  try {
    const from = new Date(now).toISOString().slice(0, 10);
    const to = new Date(now + 60 * 86400000).toISOString().slice(0, 10);
    const next = (await root?.AIO?.readPublicEarnings?.(sym, from, to))?.[0];
    if (!next?.date) return '';
    const hour = { bmo: '장 시작 전', amc: '장 마감 후', dmh: '장중' }[next.hour] || '시간 미정';
    const estimate = readNumber(next.epsEstimate);
    const eps = estimate == null ? '' : `, 예상 EPS $${estimate.toFixed(2)}`;
    return `${sym} 다음 실적 발표 예정: ${next.date} ${hour}${eps} (일정은 바뀔 수 있음)`;
  } catch (_) { return ''; }
}

const consensus = {
  name: 'consensus',
  description: '미국 상장 종목의 애널리스트 컨센서스(향후 4개 분기 예상 EPS, Forward PER, 최근 4주 추정치 변경)와 다음 실적 발표 예정일을 돌려준다. 한국 종목은 조사된 예상치 메모·회사 가이던스와 수집하지 않는 항목을 돌려준다.',
  parameters: objectSchema({ symbol: SYMBOL }),
  label: (args, root) => `${symbolLabel(root, resolveToolSymbol(root, args?.symbol) || args?.symbol)} 시장 예상치`,
  async run({ symbol }, { root, now }) {
    const sym = resolveToolSymbol(root, symbol);
    if (!sym) return { error: unknownSymbolText(symbol) };
    if (instrumentOnlyText(sym)) return { error: instrumentOnlyText(sym) };
    if (isKrSymbol(sym)) return krStockTool(root, sym, now, krConsensusText);
    if (!root?.[CONSENSUS_KEY]) await requestConsensusEstimates(root);
    const row = screenRowFor(root, sym)?.row || null;
    const point = buildConsensusPoint(row, consensusRowFor(root, sym), { now });
    // The 종목 개요 reading of what the price discounts (with the peak-earnings condition), the same facts.
    const priced = buildPricedInRead(row, consensusRowFor(root, sym), { now });
    const earnings = await nextEarningsLine(root, sym, now);
    const hasPoint = !!(point?.text && day(point.asOf));
    if (!hasPoint && !earnings) return { error: `${sym}의 현재 컨센서스 자료가 없습니다(수집되지 않았거나 오래됨).` };
    const text = [hasPoint ? `${sym} ${point.title}: ${point.text}` : '', hasPoint && priced ? `${sym} 이 주가가 반영하는 것: ${priced.text}` : '', earnings].filter(Boolean).join('\n');
    return { text, asOf: hasPoint ? `예상치 수집 ${day(point.asOf)}` : `${new Date(now).toISOString().slice(0, 10)} 조회한 실적 일정`, entities: [sym] };
  }
};

export const STOCK_TOOLS = [priceHistory, technicals, trend, fundamentals, companyStory, consensus];

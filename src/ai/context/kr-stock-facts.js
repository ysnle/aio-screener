// What the app holds for a Korean listing when the chat asks for its financials or the market's estimates: the screener
// row's dividend and return fields (the 종목 screen's values) and the researched company story's reported quarter,
// guidance and estimate note (public-data/company-profiles). The US tools read SEC filings and an estimates feed the app
// does not collect for KRX listings; each text says that in one line instead of refusing.
import { readRowNumber } from '../../data/contracts/screener.js';
import { moneyText, pctText, upcomingStoryItems } from '../../domain/entity/company-story.js';
import { signedText } from '../../domain/shared/number.js';
import { stampDay } from '../../domain/shared/session-date.js';

// A gap line tells the model what to do about the gap, not only that it exists (2026-12-01 live: asked to compare two
// Korean companies' valuations, the model read "웹검색 출처가 있을 때만 쓴다" as permission to skip the search).
const SEARCH_THE_GAP = '질문에 이 값이 필요하면 web_search로 찾아 출처와 기준일을 붙여 쓰고, 찾지 못한 값은 확인하지 못했다고 쓴다.';
export const KR_FUNDAMENTALS_GAP = `한국 종목은 공시 재무 시계열(DART)·PER·PBR·ROE·매출 성장률을 앱이 수집하지 않는다 — ${SEARCH_THE_GAP}`;
export const KR_CONSENSUS_GAP = `한국 종목은 애널리스트 컨센서스(예상 EPS·Forward PER·추정치 변경)와 종목별 외국인·기관 수급을 앱이 수집하지 않는다(투자자별 수급은 코스피·코스닥 시장 전체만 있다) — ${SEARCH_THE_GAP}`;
export const FUND_GAP = `ETF는 기업 공시 재무가 없다. 총보수·편입 종목과 비중·섹터 구성·운용 전략(커버드콜 등)·순자산은 앱이 수집하지 않는다 — ${SEARCH_THE_GAP} 운용사 공식 페이지를 먼저 본다.`;

const wonText = (value) => `${Math.round(value).toLocaleString('en-US')}원`;
const dollars = (value) => `$${value.toFixed(2)}`;

/** A fund's row: sector or index 'ETF' on a published row, the listing directory's flag on one read on demand. */
export const isFundRow = (found) => !!found && (found.etf === true || found.row?.sector === 'ETF' || found.row?.index === 'ETF' || found.row?.populationExclusion === 'fund');

/** The fundamentals tool's text for a fund: its distributions and period returns from the row, then what is not collected. */
export function fundFactsText(symbol, row) {
  const line = krRowLine(symbol, row, dollars);
  return { text: [`【${symbol} — ETF, 앱에 있는 값】`, line, FUND_GAP].filter(Boolean).join('\n'), held: line ? 1 : 0 };
}

/** The 종목 screen's row facts for a listing: dividends (ex-date basis, last 12 months) and period returns. */
export function krRowLine(symbol, row, won = wonText) {
  if (!row) return '';
  const number = (key) => readRowNumber(row, key, 'display');
  const parts = [];
  const ttm = number('dividendTtm'), yieldPct = number('dividendYieldPct'), count = number('dividendCount12m');
  const exDate = stampDay(String(row.dividendLastExDate || ''));
  if (ttm != null || yieldPct != null) parts.push(`배당(배당락일 기준 최근 12개월) 주당 ${ttm != null ? won(ttm) : '미확인'}${count != null ? `, ${count}회` : ''}${yieldPct != null ? `, 배당수익률 ${yieldPct.toFixed(2)}%` : ''}${exDate ? `, 최근 배당락일 ${exDate}` : ''}`);
  const rets = [['ret1m', '1개월'], ['ret3m', '3개월'], ['ret12m', '12개월']].map(([key, label]) => (number(key) != null ? `${label} ${signedText(number(key), 1)}%` : null)).filter(Boolean);
  if (rets.length) parts.push(`수익률 ${rets.join(', ')}`);
  const day = stampDay(String(row.factorSessionDate || ''));
  return parts.length ? `${symbol} 종목 화면 스크리너 행(${day || '기준일 미확인'} 종가): ${parts.join('; ')}` : '';
}

/** The researched story's reported period: revenue, margins, cash flow and segments, with the research day. */
export function krStoryEarningsLines(symbol, story) {
  const e = story?.earnings;
  if (!e?.revenue) return [];
  const money = (item) => (item ? moneyText(item.value, item.unit) : null);
  const metrics = [
    `매출 ${money(e.revenue) || '미확인'}${e.revenue.yoy != null ? `(전년 대비 ${signedText(e.revenue.yoy, 0)}%)` : ''}`,
    e.grossMargin != null ? `매출총이익률 ${pctText(e.grossMargin)}` : null,
    e.operatingMargin != null ? `영업이익률 ${pctText(e.operatingMargin)}` : null,
    e.netMargin != null ? `순이익률 ${pctText(e.netMargin)}` : null,
    money(e.operatingCashFlow) ? `영업현금흐름 ${money(e.operatingCashFlow)}` : null,
    money(e.freeCashFlow) ? `잉여현금흐름 ${money(e.freeCashFlow)}` : null
  ].filter(Boolean);
  const lines = [`${symbol} 조사된 실적(${e.period || '기간 미상'}, AIO 조사 ${story.researchedAt}, 회사 실적발표·IR 출처): ${metrics.join(', ')}`];
  const segments = (e.segments || []).filter((s) => s?.revenue != null).slice(0, 4).map((s) => {
    const notes = [s.share != null ? `비중 ${pctText(s.share)}` : null, s.operatingMargin != null ? `영업이익률 ${pctText(s.operatingMargin)}` : null].filter(Boolean);
    return `${s.name} ${moneyText(s.revenue, s.unit) || '미확인'}${notes.length ? `(${notes.join(', ')})` : ''}`;
  });
  if (segments.length) lines.push(`${symbol} 사업부: ${segments.join(' / ')}`);
  return lines;
}

/** The fundamentals tool's text for a KRX listing (null when the app holds nothing for it). */
export function krFundamentalsText(symbol, { row = null, story = null } = {}) {
  const lines = [krRowLine(symbol, row), ...krStoryEarningsLines(symbol, story)].filter(Boolean);
  return { text: [`【${symbol} 재무 — 한국 상장 종목, 앱에 있는 값】`, ...lines, KR_FUNDAMENTALS_GAP].join('\n'), held: lines.length };
}

/**
 * The consensus tool's text for a KRX listing: the researched estimate note, company guidance and the calendar notes still
 * ahead (upcomingStoryItems, as 재무 공시 lists them; `reportDay` the storyFreshness newReport).
 */
export function krConsensusText(symbol, { story = null, today = new Date().toISOString().slice(0, 10), reportDay = null } = {}) {
  const lines = [];
  if (story?.estimates?.text) lines.push(`${symbol} 조사된 예상치 메모(AIO 조사 ${story.researchedAt}): ${story.estimates.text}`);
  const guidance = (story?.guidance?.latest || []).slice(0, 4).map((g) => `${g.period} ${g.metric} ${g.value}${g.givenOn ? `(${g.givenOn} 제시)` : ''}`);
  if (guidance.length) lines.push(`${symbol} 회사 가이던스: ${guidance.join(' / ')}`);
  const calendar = upcomingStoryItems(story?.trading?.calendar, { today, reportDay, researchedAt: story?.researchedAt }).slice(0, 3).map((item) => `${item.date} ${item.event}`);
  if (calendar.length) lines.push(`${symbol} 조사 시점의 일정 메모: ${calendar.join(' / ')}`);
  return { text: [`【${symbol} 시장 예상치 — 한국 상장 종목】`, ...lines, KR_CONSENSUS_GAP].join('\n'), held: lines.length };
}

#!/usr/bin/env node
// Producer for public-data/market-temperature.json — per-market price temperature (src/domain/market/sentiment/
// market-temperature.js) for KOSPI, KOSDAQ, S&P 500, Nasdaq Composite and Nikkei 225 from long daily closes.
// Runs only in GitHub Actions (refresh-data, every full refresh, skipped while the artifact is under 4 hours old).
// A session counts only after its market has closed (fetch-data isSessionComplete), so an intraday Seoul/Tokyo print is
// never ranked as a close. Yahoo lists some KRX sessions with an empty close — for KOSPI/KOSDAQ the exchange
// daily series fetch-data already reconciles stock closes with (KR_EXCHANGE_CLOSE_SOURCE) replaces and fills the last
// ~100 sessions. A session still empty after that is dropped and listed in the market's gaps, never carried forward.
// On any fetch failure the market keeps its previous body; with no market at all the artifact is left unchanged.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { fetchTextWithDeadline } from './lib/http-fetch.mjs';
import { YAHOO_BROWSER_HEADERS, chartSessionDate, fetchDailyBars } from './lib/yahoo-chart.mjs';
import { isSessionComplete } from './fetch-data.mjs';
import { readKrDailySeries } from './producer/kr-exchange.mjs';
import { resolveMarketCalendarSession } from '../src/domain/market/session/market-calendar.js';
import { MARKET_TEMPERATURE_SCHEMA, TEMPERATURE_MARKETS, TEMPERATURE_RULES, buildMarketTemperature } from '../src/domain/market/sentiment/market-temperature.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public-data', 'market-temperature.json');
const REFRESH_AFTER_MS = 4 * 3600000;
const PERIOD1 = Date.UTC(1990, 0, 1) / 1000;
const SEGMENT = { kospi: 'kr', kosdaq: 'kr', nikkei: 'jp', spx: 'us', nasdaq: 'us' };
const KR_EXCHANGE_SYMBOL = { kospi: 'KOSPI', kosdaq: 'KOSDAQ' };
const EXCHANGE_LOOKBACK_DAYS = 150;

async function chartRows(symbol, query) {
  // v58.77 (pipeline audit DATA-04): a provider that never answers must not hold the refresh job (Naver below has 12 s).
  const read = await fetchDailyBars(symbol, { query, timeoutMs: 30000, accept: () => true });
  if (!read) return [];
  const { bars, meta } = read;
  const rows = bars.map((bar) => [bar.date, bar.close > 0 ? bar.close : null]);
  // An empty last bar whose session the quote block says has printed its regular close (TLT 2026-10-13) takes that close.
  const last = rows.at(-1);
  if (last && last[1] == null && Number.isFinite(meta.regularMarketPrice) && meta.regularMarketPrice > 0 && Number.isFinite(meta.regularMarketTime)
    && chartSessionDate(meta.regularMarketTime, meta) === last[0]) last[1] = meta.regularMarketPrice;
  return rows;
}

// The decades-long request sometimes lists a recent session with an empty close that a short-range request has
// (KRX and Tokyo on 2026-10-13); the short range fills those dates and nothing else.
async function dailyCloses(symbol) {
  const rows = await chartRows(symbol, `period1=${PERIOD1}&period2=${Math.floor(Date.now() / 1000)}`);
  if (rows.filter((row) => row[1] != null).length < TEMPERATURE_RULES.minRankSample + 252) return [];
  const recent = new Map((await chartRows(symbol, 'range=3mo')).filter((row) => row[1] != null));
  return rows.map(([date, close]) => [date, close ?? recent.get(date) ?? null]);
}

// Two feeds of the same index close agree to float rounding (KOSPI 12/1–12/10/2026, Yahoo ^KS11 against the exchange series:
// every session equal to 1e-6%). A gap past this is not rounding: it is a different number (a misread column, a provisional
// print), so neither close is confirmed for that session.
export const KR_INDEX_CLOSE_TOLERANCE_PCT = 0.1;

async function krExchangeCloses(marketId) {
  const symbol = KR_EXCHANGE_SYMBOL[marketId];
  if (!symbol) return { rows: [], status: null };
  const ymd = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
  try {
    const url = `https://api.finance.naver.com/siseJson.naver?symbol=${symbol}&requestType=1&startTime=${ymd(Date.now() - EXCHANGE_LOOKBACK_DAYS * 86400000)}&endTime=${ymd(Date.now() + 86400000)}&timeframe=day`;
    const { rows, shape } = readKrDailySeries(await fetchTextWithDeadline(url, { timeoutMs: 12000, init: { headers: YAHOO_BROWSER_HEADERS } }));
    return { rows: rows.map((row) => [row.date, row.close]), status: shape ? `shape-changed:${shape}` : rows.length ? 'ok' : 'empty' };
  } catch (error) { return { rows: [], status: `unavailable:${String(error?.message || error).slice(0, 60)}` }; }
}

/**
 * Pure: provider rows (close may be null) + exchange rows → completed sessions, oldest first, the dates still empty, and the
 * sessions where both feeds have a close that differs by more than KR_INDEX_CLOSE_TOLERANCE_PCT. The exchange series fills
 * a session the provider left empty and replaces a close it agrees with; on a disagreement the provider's close (the
 * artifact's named source) is kept and the session is listed as unconfirmed with both values.
 */
export function mergeSessions(rows, exchangeRows, marketId, nowMs = Date.now()) {
  const byDate = new Map();
  const disagreed = new Map();
  for (const [date, close] of rows) byDate.set(date, close);
  for (const [date, close] of exchangeRows) {
    if (!(Number.isFinite(close) && close > 0)) continue;
    const primary = byDate.get(date);
    const deviationPct = Number.isFinite(primary) && primary > 0 ? Math.abs(close / primary - 1) * 100 : null;
    if (deviationPct != null && deviationPct > KR_INDEX_CLOSE_TOLERANCE_PCT) { disagreed.set(date, { date, close: primary, exchangeClose: close, deviationPct: Math.round(deviationPct * 1000) / 1000 }); continue; }
    byDate.set(date, close);
  }
  const segment = SEGMENT[marketId] || 'us';
  // A session is a day the exchange opened: a weekend row is never one, and a registered holiday of the US or Korean
  // exchange is not either (a Saturday or Thanksgiving row passed isSessionComplete and counted as a session or a gap).
  const calendarMarket = segment === 'kr' ? 'KR' : segment === 'us' ? 'US' : null;
  const opened = (date) => {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) return false;
    return !calendarMarket || resolveMarketCalendarSession({ market: calendarMarket, date }).status !== 'closed';
  };
  const sessions = [...byDate].filter(([date]) => opened(date) && isSessionComplete(date, segment, nowMs)).sort((a, b) => a[0].localeCompare(b[0]));
  const recentFrom = sessions.length > 100 ? sessions[sessions.length - 100][0] : '';
  const unconfirmed = sessions.filter(([date]) => disagreed.has(date)).map(([date]) => disagreed.get(date));
  return { rows: sessions.filter(([, close]) => close != null), gaps: sessions.filter(([date, close]) => close == null && date >= recentFrom).map(([date]) => date), unconfirmed };
}

/**
 * Pure: the body to publish for one market. v60.18 (weekly audit D11): while Tokyo trades, Yahoo blanks the previous
 * session's close, so the merged series ended a session early and the Nikkei basis stepped back every Tokyo morning (11/10
 * 01:22Z: 11-09 → 11-06 with the 11/6 change -5.96%). A body whose basis is older than the published one is not newer
 * information: the published body stays (listed as retained), as it does on a failed fetch.
 */
export function nextMarketBody(body, previousBody = null) {
  if (body && !(previousBody?.asOf && body.asOf && body.asOf < previousBody.asOf)) return { body, retained: false };
  return previousBody ? { body: previousBody, retained: true } : { body: null, retained: false };
}

async function main() {
  let previous = null;
  try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  if (previous?.status === 'current' && Date.now() - Date.parse(previous.generatedAt || '') < REFRESH_AFTER_MS && process.env.MARKET_TEMPERATURE_FORCE !== '1') {
    console.log(`[market-temperature] fresh (${previous.generatedAt}) — skipping`); return;
  }
  const markets = {};
  const failed = [];
  for (const market of TEMPERATURE_MARKETS) {
    const exchange = await krExchangeCloses(market.id);
    const { rows, gaps, unconfirmed } = mergeSessions(await dailyCloses(market.symbol), exchange.rows, market.id);
    const built = buildMarketTemperature(rows);
    // KOSPI/KOSDAQ carry the exchange-series check: its read status (a changed answer is not "no sessions") and the
    // sessions whose two closes disagreed (the provider close published, marked unconfirmed with both values).
    const check = exchange.status ? { exchangeCheck: { status: exchange.status, unconfirmed } } : {};
    const next = nextMarketBody(built && { label: market.label, symbol: market.symbol, region: market.region, ...built, gaps, ...check }, previous?.markets?.[market.id] || null);
    if (next.body) markets[market.id] = next.body;
    if (!next.body || next.retained) failed.push(market.id);
  }
  if (!Object.keys(markets).length || failed.length === TEMPERATURE_MARKETS.length) { console.warn('[market-temperature] no market fetched — artifact unchanged'); return; }
  const payload = {
    schemaVersion: MARKET_TEMPERATURE_SCHEMA, status: 'current', generatedAt: new Date().toISOString(),
    source: 'Yahoo Finance 일봉 종가 (^GSPC, ^IXIC, ^KS11, ^KQ11, ^N225) · 코스피·코스닥 최근 종가는 거래소 일봉으로 보정', sourceKind: 'T3_PUBLIC_DELAYED', sourceLabel: '장기 일봉 기록',
    allowedUse: 'reference', rules: TEMPERATURE_RULES, retained: failed,
    returnBasis: '가격 수익률(배당 제외), 거래일 기준 · 극단 구간의 첫날만 표본(21거래일 안의 재진입은 같은 구간)', markets
  };
  await atomicWriteFile(OUT, JSON.stringify(payload));
  console.log(`[market-temperature] ${Object.entries(markets).map(([id, m]) => `${id} ${m.asOf} ${m.state}${m.state !== 'none' ? `(${m.streak})` : ''}`).join(' · ')}${failed.length ? ` · retained ${failed.join(',')}` : ''}`);
  for (const [id, m] of Object.entries(markets)) {
    const check = m.exchangeCheck;
    if (check && (check.status !== 'ok' || check.unconfirmed?.length)) console.warn(`::warning::[market-temperature] ${id} exchange series ${check.status}${check.unconfirmed?.length ? `; unconfirmed ${check.unconfirmed.map((row) => `${row.date} ${row.close} vs ${row.exchangeClose} (${row.deviationPct}%)`).join(', ')}` : ''}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`[market-temperature] ${error?.message || error}`); process.exitCode = 0; });
}

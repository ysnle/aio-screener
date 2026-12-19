#!/usr/bin/env node
// Briefs for the market's biggest scheduled events, written to
// public-data/event-briefs.json by .github/workflows/event-briefs.yml (producers run only in Actions; locally this runs
// only with --fixture and --out).
//
// Events and sources (primary first):
// - FOMC decision: the statement on federalreserve.gov (and the previous statement, for the wording changes). The chair's
//   press conference is summarised from reports first (basis 'news-report'); the Fed's transcript link is attached
//   once it appears. v59.85: the transcript PDF is parsed (lib/pdf-text.mjs) and, once readable, the summary is rewritten
//   from it (basis 'transcript', 'preliminary' until the final copy).
// - Earnings of the fixed mover list (src/domain/briefing/event-briefs.js MARKET_MOVERS): US issuers from the 8-K
//   Item 2.02 Ex.99.1 on EDGAR (a foreign issuer's results 6-K exhibit, once it reads like quarterly results); Korean issuers from the DART 연결재무제표기준영업(잠정)실적 공정공시,
//   whose table is parsed directly. The call is summarised from the issuer's pages and wires (basis 'news-report').
//
// The shared Worker AI writes the Korean summary as structured items, each with the source sentence it
// came from. An item whose quote is not in the fetched source, or whose figure is not in its quote, is dropped; a call
// or press-conference point whose figure is not in the fetched source is dropped. Each brief records its AI usage and
// estimated cost on the Worker rate card; a brief costs about $0.003 without search and $0.015-0.02 with one search.
import { readFile } from 'node:fs/promises';
import { researchListings } from './lib/research-listings.mjs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { fedStatementRangeQuote } from './lib/official-calendars.mjs';
import { loadThemeMaps } from './build-scenario-state.mjs';
import { readTickerNameRegistry, koreanTickerNames } from './lib/classic-registries.mjs';
import { pdfText, readableEnglish } from './lib/pdf-text.mjs';
import { chartSessionDate, dailyBarsFromChart } from './lib/yahoo-chart.mjs';
import { createSecClient, requireSecUserAgent, filingIndexUrl } from './lib/sec-edgar.mjs';
import { SEC_TICKERS_URL, submissionsUrl, submissionTextUrl, tickerCikMap, filingRowsWithItems, isResultsFiling, periodicFilingNotice, resultsExhibit, looksLikeQuarterlyResults, htmlToText } from './lib/sec-results-filings.mjs';
import { requestSharedJson, parseSharedJsonPayload, SHARED_AI_TIMEOUT_MS } from './lib/ai-shared-analysis.mjs';
import { EARNINGS_SCHEMA, FOMC_SCHEMA, POINTS_SCHEMA, TRANSCRIPT_SCHEMA, REASONS_SCHEMA, earningsPrompt, fomcPrompt, transcriptPrompt, presserPrompt, callPrompt, reasonsPrompt,
  fomcStatementBody, fomcTranscriptBody, earningsReleaseBody, presserSearchBody, callSearchBody, reasonsSearchBody, capSourceText } from './lib/event-brief-prompts.mjs';

export { EARNINGS_SCHEMA, FOMC_SCHEMA, POINTS_SCHEMA, TRANSCRIPT_SCHEMA, REASONS_SCHEMA, earningsPrompt, fomcPrompt, transcriptPrompt, presserPrompt, callPrompt, reasonsPrompt };
import {
  EVENT_BRIEFS_SCHEMA, withoutTradeMarks, MARKET_MOVERS, NEWS_REPORT_DOMAINS, REACTION_REPORT_DOMAINS, isNoReasonText, onReportDomain, normalizeSourceText, verifyQuotedItems, verifyFreeText, unverifiedNumbers, sourceNumberSet,
  parseDartPreliminaryResults, formatKrw, parseUsdAmount, parseUsdPerShare, surprisePct, epsComparisonBasis, estimateAiCostUsd, AI_RATE_CARD,
  MOVER_BY_SYMBOL, briefHeadline, isKoreanHeadline, provisionalHeadline, PROVISIONAL_SUMMARY_WAIT_MS, releaseSession, earningsReaction, reactionPct, CALL_SEARCH_MAX_ATTEMPTS, statedReportingCurrency, consensusComparable, consensusQuantityMatches, preReportSeenAt, watchItem, figureWithEstimate,
  searchRetryDue, withoutNoAnswerPoints, isNoAnswerPoint, revenueAmount, acceptReactionReason
} from '../src/domain/briefing/event-briefs.js';
import { readNumber, usdScaleWords } from '../src/domain/shared/number.js';
import { isIsoDay } from '../src/domain/shared/session-date.js';
import { fomcStatementUrl } from '../src/domain/briefing/schedule.js';
import { etWallClockToMs } from '../src/domain/briefing/et-clock.js';
import { scaleUnproven } from '../src/domain/briefing/brief-figures.js';
import { captionScaledValue, quoteTable } from '../src/domain/briefing/quote-scale.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public-data/event-briefs.json');
const DAY = 86400000;
const RETAIN_DAYS = 120;
// The home screen reads the file whole (1 MiB client cap, src/data/artifact-registry.js). Past this budget the oldest briefs go
// first, but never one inside the fetch lookback (it would be fetched and summarised again) or one with this month's AI cost
// (the month ledger is summed from kept briefs) (artifact audit).
const BRIEF_BYTE_BUDGET = 640 * 1024;
const FIRST_RUN_LOOKBACK_DAYS = 12; // the first run reaches back to 10/18, so META's 10/21 report is in
const LOOKBACK_DAYS = 4;
const CALL_SEARCH_AFTER_MS = 2 * 3600000; // the call starts ~1.5 h after an after-close release
const PRESSER_AFTER_MS = 105 * 60000; // 14:30 ET start, about an hour long
const MAX_SEARCH_ATTEMPTS = CALL_SEARCH_MAX_ATTEMPTS; // shared with the screen, which says "not found" after the last try
// v60.85 (owner 2026-12-02, MRVL 12/1): the quote check read a results table's caption scale and the exhibit's percents
// from this version (src/domain/briefing/quote-scale.js). A brief summarised under the earlier check inside the fetch
// lookback, with rows dropped for a figure or its scale, is summarised once more (one call without search, about $0.003).
// 3 (v61.00): a table value is restated at its caption's scale (quote-scale.js captionScaledValue); a brief showing a
// bare table amount is summarised once more.
// `verifier` is the last version that succeeded; a failed try is `reverify: { version, failedAt, reason, sha256 }` and
// leaves `verifier` where it was, so the brief stays queued. The paid call is not repeated for the same version and the
// same exhibit (sha256); a later version or a changed exhibit tries again. An exhibit that could not be read records no
// sha256, so the next run reads it again (free) before deciding.
export const VERIFIER_VERSION = 3;
export const needsReverify = (brief) => brief?.kind === 'earnings' && !brief.source?.rcpNo && (brief.verifier || 1) < VERIFIER_VERSION
  && ((brief.dropped || []).some((drop) => drop.reason === 'number-not-in-source' || drop.reason === 'unit-not-in-quote')
    || ['figures', 'details'].some((key) => (brief[key] || []).some(scaleUnproven)));
export const reverifyTried = (brief, sha) => !!sha && (brief?.reverify?.version || 0) >= VERIFIER_VERSION && brief.reverify.sha256 === sha;
const failedReverify = (prior, { nowIso, reason, sha = null, ai = prior.ai }) => ({ ...prior, ai, reverify: { version: VERIFIER_VERSION, failedAt: nowIso, reason: reason || 'unknown', sha256: sha } });
// Scale recovery: a stored row whose value is a table cell without its caption ("$170,054" from a table in thousands)
// takes its scale from the brief's own exhibit, read again. The scale is a fact of the filing, so this is no model
// call and no cost: the quoted row is found verbatim and the caption reading of the summary check (captionScaledValue,
// quoteTable) is applied. It does not raise `verifier` (the content was not re-checked); the try is
// `rescale: { version, at, basis, sha256, rows, missing, noScale, reason? }` (basis = the summarised exhibit's hash).
// A brief whose exhibit was read at this version for the same summary is not fetched again; a fetch that failed, a
// later version or a re-summarised brief (new source.sha256) tries again. Oldest first, a few per run.
export const RESCALE_VERSION = 1;
export const RESCALE_PER_RUN = 6;
const ROW_KEYS = ['figures', 'details', 'guidance'];
export const rescaleDue = (brief) => brief?.kind === 'earnings' && !!brief.source?.accession && !brief.source?.rcpNo
  && ROW_KEYS.some((key) => (brief[key] || []).some(scaleUnproven))
  && !((brief.rescale?.version || 0) >= RESCALE_VERSION && !!brief.rescale.sha256 && brief.rescale.basis === (brief.source.sha256 || null));

/** The brief's unproven rows read against its exhibit text: { brief, rows, missing, noScale }. */
export function rescaleRows(brief, exhibitText) {
  const cased = normalizeSourceText(exhibitText);
  const lower = cased.toLowerCase();
  const count = { rows: 0, missing: 0, noScale: 0 };
  const next = {};
  for (const key of ROW_KEYS) {
    if (!Array.isArray(brief?.[key])) continue;
    next[key] = brief[key].map((row) => {
      if (!scaleUnproven(row)) return row;
      const quote = normalizeSourceText(row.quote || '');
      if (!quote || !lower.includes(quote.toLowerCase())) { count.missing += 1; return row; }
      const value = captionScaledValue(row.value, quote, cased);
      if (!value) { count.noScale += 1; return row; }
      const table = quoteTable(value, quote, cased);
      count.rows += 1;
      return { ...row, value, ...(table ? { table } : {}) };
    });
  }
  return { ...count, brief: count.rows ? { ...brief, ...next } : brief };
}

// v60.85: a call not found is searched again (searchRetryDue's gaps) only while it is this recent.
const CALL_SEARCH_WINDOW_MS = 36 * 3600000;
const FED = 'https://www.federalreserve.gov';

const REACTION_DAYS = 12; // closes are followed until five sessions have traded on the report
const YAHOO = 'https://query1.finance.yahoo.com/v8/finance/chart';

// v59.44 (owner 2026-10-30, "AI/반도체/DC 관련 종목들 대폭 확장"): every US member of the 테마 screen's AI-chain themes,
// and these AI-power and data-center groups of other themes, has its report summarised beside the story names.
export const AI_EARNINGS_THEMES = Object.freeze(['semiconductor', 'ai_infra', 'photonics', 'software']);
export const AI_EARNINGS_SUBTHEMES = Object.freeze(['원전/독립발전', '원전 연료/설비', '수소/연료전지/ESS', '데이터센터', '채굴/AI 호스팅']);

/**
 * v59.44 (owner 2026-10-29/30): the researched company-story names (US) and the AI-chain theme members outside
 * MARKET_MOVERS, as movers whose release is summarised without a call search. `kr` maps ticker -> Korean name (the
 * shared ticker-name table, read by koreanTickerNames(readTickerNameRegistry()) from scripts/lib/classic-registries.mjs);
 * without one the filed English name is used. A theme-only member carries the layer 'ai-chain'.
 */
export function extendedMovers(index, kr = {}, { themes = [], universe = [], research = [] } = {}) {
  const nameOf = Object.fromEntries((Array.isArray(universe) ? universe : []).filter((row) => row?.sym).map((row) => [row.sym, row.name]));
  const short = (name) => String(name || '').replace(/,?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Holdings?( Co)?|Group Holding Ltd|Ltd\.?|plc|N\.V\.|Co\.?)$/i, '').trim();
  const out = new Map();
  for (const row of Array.isArray(index?.profiles) ? index.profiles : []) {
    if (row?.symbol && !/\.K[SQ]$/.test(row.symbol) && !MOVER_BY_SYMBOL[row.symbol]) out.set(row.symbol, { sym: row.symbol, layer: row.layer || null, name: row.name });
  }
  for (const theme of Array.isArray(themes) ? themes : []) {
    for (const sub of theme?.subThemes || []) {
      if (!AI_EARNINGS_THEMES.includes(theme.id) && !AI_EARNINGS_SUBTHEMES.includes(sub.name)) continue;
      for (const sym of sub.tickers || []) {
        // Theme lists hold ETFs (IBIT, BITO) and foreign lines; only a universe stock with a name joins.
        if (out.has(sym) || MOVER_BY_SYMBOL[sym] || /\.K[SQ]$/.test(sym) || !nameOf[sym]) continue;
        out.set(sym, { sym, layer: 'ai-chain', name: nameOf[sym] });
      }
    }
  }
  for (const row of research) {
    if (!out.has(row.sym) && !MOVER_BY_SYMBOL[row.sym]) out.set(row.sym, { sym: row.sym, name: row.name, layer: null });
  }
  return [...out.values()].map((row) => Object.freeze({ sym: row.sym, tier: 2, extended: true, layer: row.layer, nameKo: kr?.[row.sym] || short(row.name || row.sym), irDomains: [] }));
}

const sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');
const ymdOf = (date) => String(date).replace(/-/g, '');

// ---- clocks -------------------------------------------------------------------------------------------------------
function etWallClockMs(date, hour, minute) {
  const [y, m, d] = String(date).split('-').map(Number);
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false });
  for (const offset of [4, 5]) {
    const ms = Date.UTC(y, m - 1, d, hour + offset, minute);
    if (Number(fmt.format(new Date(ms))) % 24 === hour) return ms;
  }
  return Date.UTC(y, m - 1, d, hour + 4, minute);
}
const kstDate = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

// ---- page shapes ---------------------------------------------------------------------------------------------------
// A scraped page that answered but no longer carries the markup its parser reads is a changed source, not "nothing filed
// today": the run records status '<source>: shape-changed' with failingSince (sourceShape), never a quiet 'ok' with no rows.
export const sourceShapeError = (message) => Object.assign(new Error(message), { sourceShape: true });

/**
 * Pure: the DART disclosure search answer → rows. The list table (tbody id="tbody") must be there; an empty tbody is
 * "no filings in the range". A tbody row that carries a filing number (rcpNo=) but not the title marker, company code
 * and date the parser reads is a changed page: `shapeError` names it and no rows are returned.
 */
export function parseDartList(html) {
  const text = String(html || '');
  const body = text.match(/<tbody[^>]*id="tbody"[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!body) return { rows: [], shapeError: 'has no list table (tbody id="tbody")' };
  const rows = [];
  let unread = 0;
  for (const m of body[1].matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const rcp = m[0].match(/rcpNo=(\d{14})/);
    if (!rcp) continue;
    const title = m[0].match(/title="([^"]+?) 공시뷰어 새창"/);
    const company = m[0].match(/openCorpInfoNew\('(\d{8})'/);
    const date = m[0].match(/(\d{4})\.(\d{2})\.(\d{2})/);
    if (!title || !company || !date) { unread += 1; continue; }
    rows.push({ rcpNo: rcp[1], title: title[1].trim(), corpCode: company[1], date: `${date[1]}-${date[2]}-${date[3]}` });
  }
  // One odd row among readable ones is that row's own form; the page changed when no filing row can be read at all.
  return unread && !rows.length ? { rows: [], shapeError: `${unread} filing row(s) without the title/company/date markers` } : { rows, shapeError: null };
}

/** The shape record carried between runs: a failing source keeps the start of its streak; a clean read clears it. */
export function nextSourceShape(previousShape, failing, nowIso, read = new Set(Object.keys(failing))) {
  const out = {};
  for (const [source, record] of Object.entries(previousShape || {})) if (!read.has(source) && record?.failingSince) out[source] = record;
  for (const [source, detail] of Object.entries(failing)) {
    const since = previousShape?.[source]?.failingSince;
    out[source] = { status: 'shape-changed', failingSince: since || nowIso, detail: String(detail).slice(0, 160) };
  }
  return out;
}

// ---- sources (live or fixture) --------------------------------------------------------------------------------------
function liveSources({ env, fetchImpl = fetch }) {
  let sec = null;
  let secReason = null;
  try { sec = createSecClient({ userAgent: requireSecUserAgent(env), fetchFn: fetchImpl }); } catch { secReason = 'operator_configuration_required: SEC_USER_AGENT'; }
  const get = async (url, { as = 'text', decode = 'utf-8', headers = {} } = {}) => {
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIO-Screener/1.0)', ...headers }, signal: AbortSignal.timeout(30000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status} ${new URL(url).host}`);
    if (as === 'head') return true;
    return decode === 'utf-8' ? response.text() : new TextDecoder(decode).decode(await response.arrayBuffer());
  };
  const dartPace = (() => { let last = 0; return async () => { const wait = last + 600 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); last = Date.now(); }; })();
  return {
    secReason,
    async fedStatement(date) {
      const url = fomcStatementUrl(date);
      const html = await get(url);
      if (!html) return null;
      const article = html.match(/<div[^>]+id="article"[\s\S]*?(?=<div[^>]+id="lastUpdate"|<footer)/i);
      // Without the article block the whole page is read (quotes are still checked against it), and the page is
      // reported as changed (status.fomc 'shape-changed') instead of passing as a normal read.
      return { url, text: htmlToText(article ? article[0] : html), ...(article ? {} : { shapeError: 'statement page has no id="article" block' }) };
    },
    async fedTranscript(date) {
      const url = `${FED}/mediacenter/files/FOMCpresconf${ymdOf(date)}.pdf`;
      const response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIO-Screener/1.0)' }, signal: AbortSignal.timeout(40000) });
      if (!response.ok) return null;
      const text = pdfText(Buffer.from(await response.arrayBuffer()));
      return { url, text, readable: readableEnglish(text) };
    },
    async secTickers() { return sec ? tickerCikMap(await sec.json(SEC_TICKERS_URL)) : null; },
    async secFilings(cik) { return sec ? filingRowsWithItems(await sec.json(submissionsUrl(cik))) : []; },
    async secExhibit(cik, accession) {
      if (!sec) return null;
      const exhibit = resultsExhibit(await sec.text(submissionTextUrl(cik, accession)));
      return exhibit ? { type: exhibit.type, url: `${filingIndexUrl(cik, accession)}`, text: htmlToText(exhibit.text) } : null;
    },
    async dartList(corpCode, fromDate, toDate) {
      await dartPace();
      const body = new URLSearchParams({ currentPage: '1', maxResults: '30', maxLinks: '10', sort: 'date', series: 'desc', textCrpCik: corpCode, startDate: ymdOf(fromDate), endDate: ymdOf(toDate), finalReport: 'recent' });
      const response = await fetchImpl('https://dart.fss.or.kr/dsab007/detailSearch.ax', { method: 'POST', body, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIO-Screener/1.0)', Referer: 'https://dart.fss.or.kr/dsab007/main.do', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`DART list HTTP ${response.status}`);
      const { rows, shapeError } = parseDartList(await response.text());
      if (shapeError) throw sourceShapeError(`DART list ${shapeError}`);
      return rows;
    },
    async dartDocument(rcpNo) {
      await dartPace();
      const main = await get(`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rcpNo}`);
      const view = main && main.match(/viewDoc\("(\d+)",\s*"(\d+)",\s*"(\d+)",\s*"(\d+)",\s*"(\d+)",\s*"([A-Za-z0-9.]+)"/);
      // A viewer page that answered without the viewDoc(...) call the document address is read from is a changed page.
      if (main && !view) throw sourceShapeError(`DART viewer ${rcpNo} has no viewDoc call`);
      if (!view) return null;
      await dartPace();
      const html = await get(`https://dart.fss.or.kr/report/viewer.do?rcpNo=${view[1]}&dcmNo=${view[2]}&eleId=${view[3]}&offset=${view[4]}&length=${view[5]}&dtd=${view[6]}`, { decode: 'euc-kr' });
      return html ? { url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rcpNo}`, text: htmlToText(html) } : null;
    },
    // Daily closes in exchange dates, and the latest trade (extended hours included) while no session has closed since.
    async prices(symbol, { extended = false } = {}) {
      const read = async (query) => {
        const text = await get(`${YAHOO}/${encodeURIComponent(symbol)}?${query}`);
        return text ? JSON.parse(text)?.chart?.result?.[0] || null : null;
      };
      const daily = await read('range=1mo&interval=1d&includePrePost=false');
      if (!daily) return null;
      const meta = { ...daily.meta, exchangeTimezoneName: daily.meta?.exchangeTimezoneName || 'America/New_York' };
      // While the regular session is open, its daily bar is a live price, not a close: it is left out.
      const regular = meta.currentTradingPeriod?.regular;
      const nowSec = Date.now() / 1000;
      const openDay = regular && nowSec >= regular.start && nowSec < regular.end ? chartSessionDate(regular.start, meta) : null;
      // The reaction day's volume against the 20 before
      const bars = (dailyBarsFromChart({ ...daily, meta }) || []).map((bar) => ({ date: bar.date, close: bar.close, volume: bar.volume > 0 ? bar.volume : null })).filter((row) => row.close > 0 && row.date !== openDay);
      let last = null;
      if (extended) {
        const intraday = await read('range=1d&interval=5m&includePrePost=true');
        const times = intraday?.timestamp || [];
        const prices = intraday?.indicators?.quote?.[0]?.close || [];
        for (let i = times.length - 1; i >= 0; i -= 1) if (Number(prices[i]) > 0) { last = { price: prices[i], atMs: times[i] * 1000 }; break; }
      }
      return { bars, extended: last };
    },
    // The shared transport (scripts/lib/ai-shared-analysis.mjs); the brief keeps its short purpose ('earnings-NVT')
    // and the Worker log gets the lane prefix. Structured summaries read up to SOURCE_CHAR_CAP characters, so every
    // event-brief request keeps the search deadline.
    async ai(body, purpose) {
      return requestSharedJson(body, { env, fetchImpl, purpose: `event-brief-${purpose}`, timeoutMs: SHARED_AI_TIMEOUT_MS.search });
    }
  };
}

export async function fixtureSources(dir) {
  const manifest = JSON.parse(await readFile(resolve(dir, 'fixture.json'), 'utf8'));
  const file = async (name) => (name ? readFile(resolve(dir, name), 'utf8') : null);
  return {
    manifest,
    secReason: manifest.secTickers ? null : 'operator_configuration_required: SEC_USER_AGENT',
    async fedStatement(date) { const name = manifest.fed?.[ymdOf(date)]; return name ? { url: `${FED}/newsevents/pressreleases/monetary${ymdOf(date)}a.htm`, text: await file(name) } : null; },
    async fedTranscript(date) {
      const name = manifest.fedTranscript?.[ymdOf(date)];
      if (!name) return null;
      const text = await file(name);
      return { url: `${FED}/mediacenter/files/FOMCpresconf${ymdOf(date)}.pdf`, text, readable: readableEnglish(text, { minChars: 200 }) };
    },
    async secTickers() { return manifest.secTickers ? new Map(Object.entries(manifest.secTickers)) : null; },
    async secFilings(cik) { return manifest.secFilings?.[String(cik)] || []; },
    async secExhibit(cik, accession) { const name = manifest.secExhibits?.[accession]; return name ? { type: 'EX-99.1', url: filingIndexUrl(cik, accession), text: await file(name) } : null; },
    async dartList(corpCode) { return manifest.dartLists?.[corpCode] || []; },
    async dartDocument(rcpNo) { const name = manifest.dartDocs?.[rcpNo]; return name ? { url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rcpNo}`, text: await file(name) } : null; },
    async prices(symbol) { return manifest.prices?.[symbol] || null; },
    async ai(_body, purpose) { const payload = manifest.ai?.[purpose]; return payload ? parseAiPayload(payload) : { reason: 'fixture-missing' }; }
  };
}

// The fixture path parses recorded payloads with the same parser as the live transport.
export const parseAiPayload = parseSharedJsonPayload;

// ---- AI request bodies: scripts/lib/event-brief-prompts.mjs (schemas, prompts and their shared rules) ----------------

/** A calendar row that already carries actuals, shown before the filing is summarised (basis 'provider'). */
export function provisionalBrief(row, mover, { source = null, sourceUrl = null, nowMs = null } = {}) {
  const at = row.hour === 'bmo' ? etWallClockMs(row.date, 7, 0) : row.hour === 'amc' ? etWallClockMs(row.date, 16, 5) : etWallClockMs(row.date, 12, 0);
  const figures = [];
  // v59.45 (pipeline review P21-PROVISIONAL-01): a numeric string from the provider is a number; '' and null stay missing.
  const num = readNumber;
  const revenueActual = num(row.revenueActual), epsActual = num(row.epsActual);
  const vs = (actual, estimate) => (Number.isFinite(actual) && num(estimate) != null && num(estimate) !== 0 ? { value: num(estimate), surprisePct: surprisePct(actual, num(estimate)), source: source || 'Finnhub', basis: 'provider-consensus-reference', seenBeforeReportAt: preReportSeenAt(row, new Date(at).toISOString()) } : null);
  if (revenueActual != null) {
    const estimate = vs(revenueActual, row.revenueEstimate);
    // A sub-billion revenue (OKLO $1.86 million) printed "$0.00 billion" and read as zero revenue on 오늘.
    figures.push({ metric: 'revenue', label: '매출', value: usdScaleWords(revenueActual), text: '', ...(estimate ? { estimate } : {}) });
  }
  if (epsActual != null) {
    const estimate = vs(epsActual, row.epsEstimate);
    figures.push({ metric: 'eps_diluted', label: '주당순이익(제공처 기준)', value: `$${epsActual}`, text: '', ...(estimate ? { estimate } : {}) });
  }
  return { id: `calendar-${mover.sym}-${row.date}`, kind: 'earnings', status: 'provisional', basis: 'provider', symbol: mover.sym, nameKo: mover.nameKo, tier: mover.tier,
    ...(mover.layer ? { layer: mover.layer } : {}), eventDate: row.date, publishedAt: new Date(at).toISOString(),
    // No report hour: before or after the close is unknown, so no session can be named for the price (reviewer).
    ...(row.hour === 'bmo' || row.hour === 'amc' ? {} : { timing: 'unknown' }),
    headline: provisionalHeadline(mover.nameKo, new Date(at).toISOString(), nowMs), figures, details: [], guidance: [], watch: [], dropped: [], ai: [],
    source: { kind: 'PROVIDER', title: `${source || 'Finnhub'} 실적 집계`, url: sourceUrl } };
}

// ---- brief assembly ------------------------------------------------------------------------------------------------
let ledgerAt = null;
function aiLedger(purpose, usage) {
  return { purpose, at: ledgerAt || new Date().toISOString(), ...usage, estimatedUsd: estimateAiCostUsd(usage) };
}

function urlAllowed(url, domains) {
  try { const host = new URL(url).hostname.toLowerCase(); return domains.some((domain) => host === domain || host.endsWith(`.${domain}`)); } catch { return false; }
}

/** Search points: url on an allowed domain, every figure in the fetched primary source. */
export function acceptPoints(json, { sourceText, domains }) {
  const points = (Array.isArray(json?.points) ? json.points : []).map((point) => ({ text: String(point?.text || '').trim(), url: String(point?.url || '').trim() })).filter((point) => point.text);
  const offDomain = points.filter((point) => !urlAllowed(point.url, domains));
  const { kept, dropped } = verifyFreeText(points.filter((point) => urlAllowed(point.url, domains)), sourceText);
  return { points: kept.slice(0, 6), dropped: [...dropped, ...offDomain.map((point) => ({ reason: 'url-not-allowed', text: point.text.slice(0, 120) }))], speaker: String(json?.speaker || '').trim() || null };
}

function safeWatch(list, sourceText) {
  const numbers = sourceNumberSet(sourceText);
  return (Array.isArray(list) ? list : []).map(watchItem).filter((text) => text && !unverifiedNumbers(text, numbers).length).slice(0, 4);
}

// A headline that does not read as Korean (two Hangul syllables) falls back, so the stored brief always passes
// the headline-translation preflight gate.
// The producer's own FOMC headline, dated by the decision ("10/28 FOMC 결정").
const fomcFallbackHeadline = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} FOMC 결정`;

function safeHeadline(text, sourceText, fallback) {
  const value = String(text || '').trim();
  return value && isKoreanHeadline(value) && !unverifiedNumbers(value, sourceNumberSet(sourceText)).length ? value : fallback;
}

export const CASH_METRICS = Object.freeze(['capex', 'free_cash_flow', 'operating_cash_flow']);

/** The AI earnings extraction, checked. `estimate` is the provider calendar row (reference). */
export function assembleEarningsSections(json, sourceText, estimate = null) {
  const figures = verifyQuotedItems(json?.figures, sourceText);
  const segments = verifyQuotedItems(json?.segments, sourceText);
  const guidance = verifyQuotedItems(json?.guidance, sourceText);
  const strip = ({ quote, ...rest }) => ({ ...rest, quote });
  // One comparison rule with the screens' read-time fill (event-briefs.js figureWithEstimate).
  const outFigures = figures.kept.map(strip).map((figure, _, all) => figureWithEstimate(figure, all, estimate));
  // The cash lines (at most two) survive the cap of six, so a capex-heavy quarter keeps what the market priced.
  const cash = outFigures.filter((figure) => CASH_METRICS.includes(figure.metric)).slice(0, 2);
  return {
    figures: [...outFigures.filter((figure) => !CASH_METRICS.includes(figure.metric)).slice(0, 6 - cash.length), ...cash], segments: segments.kept.map(strip).slice(0, 6), guidance: guidance.kept.map(strip).slice(0, 4),
    watch: safeWatch(json?.watch, sourceText),
    dropped: [...figures.dropped, ...segments.dropped, ...guidance.dropped]
  };
}

/** The DART table → figures (direct parse) and the text the call-point check reads (raw + its unit conversions). */
export function dartFigures(parsed) {
  const figures = [];
  for (const [key, metric] of [['revenue', 'revenue'], ['operatingIncome', 'operating_income'], ['netIncome', 'net_income']]) {
    const row = parsed.accounts[key];
    if (!row || row.current == null) continue;
    const value = formatKrw(row.current, parsed.unit);
    const parts = [row.qoqPct != null ? `전분기 대비 ${row.qoqPct > 0 ? '+' : ''}${row.qoqPct}%` : null, row.yoyPct != null ? `전년 대비 ${row.yoyPct > 0 ? '+' : ''}${row.yoyPct}%` : null].filter(Boolean);
    figures.push({ metric, label: row.label, value, text: parts.join(', '), quote: row.raw, derived: `${row.current.toLocaleString('en-US')} ${parsed.unitLabel} 환산` });
  }
  return figures;
}

function previousDecision(decisions, date) {
  return [...decisions].filter((d) => d < date).sort().pop() || null;
}

// ---- the run -------------------------------------------------------------------------------------------------------
// EDGAR's acceptance time is when the 8-K was filed, not when the results were announced: a pre-market release can be
// filed after the open (the first trading day would move a session later) and an after-close release can be filed the
// next morning before the open. When the earnings calendar names the release's side of the session (bmo / amc) and the
// acceptance falls on the other side of that boundary, the announcement is placed at the calendar's filter clock for
// that side (08:00 / 16:05 ET, et-clock.js) with publishedBasis 'calendar-session'; otherwise the acceptance time is used
// and marked 'sec-acceptance', and the brief carries secAcceptedAt either way.
const etDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const etHour = (ms) => { const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((part) => [part.type, part.value])); return Number(parts.hour) + Number(parts.minute) / 60; };
export function announcementOf(filing, estimate = null) {
  const accepted = Date.parse(filing?.acceptedAt || '');
  if (!Number.isFinite(accepted)) return { publishedAt: `${filing?.filingDate}T00:00:00Z`, publishedDateOnly: true, publishedBasis: 'sec-filing-date' };
  const base = { publishedAt: new Date(accepted).toISOString(), publishedBasis: 'sec-acceptance', secAcceptedAt: new Date(accepted).toISOString() };
  const hour = String(estimate?.hour || '').toLowerCase();
  const day = String(estimate?.date || '');
  if (!isIsoDay(day)) return base;
  const acceptedDay = etDay(accepted);
  const acceptedHour = etHour(accepted);
  if (hour === 'bmo' && acceptedDay === day && acceptedHour >= 9.5) return { ...base, publishedAt: new Date(etWallClockToMs(day, [8, 0])).toISOString(), publishedBasis: 'calendar-session' };
  if (hour === 'amc' && acceptedDay > day && acceptedHour < 9.5 && Date.parse(`${acceptedDay}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`) <= 4 * DAY) {
    return { ...base, publishedAt: new Date(etWallClockToMs(day, [16, 5])).toISOString(), publishedBasis: 'calendar-session' };
  }
  return base;
}

export async function buildEventBriefs({ previous = null, sources, nowMs = Date.now(), fomcDecisions = [], earningsRows = [], earningsSource = null, earningsSourceUrl = null, extended = [] } = {}) {
  const briefs = new Map((previous?.schemaVersion === EVENT_BRIEFS_SCHEMA && Array.isArray(previous.briefs) ? previous.briefs : []).map((brief) => [brief.id, brief]));
  const skipped = new Set(Array.isArray(previous?.skippedFilings) ? previous.skippedFilings : []);
  const filingsByAccession = new Map((previous?.periodicFilings || []).map((row) => [row.accession, row]));
  const firstRun = !previous?.generatedAt;
  const lookbackMs = (firstRun ? FIRST_RUN_LOOKBACK_DAYS : LOOKBACK_DAYS) * DAY;
  const status = { fomc: 'idle', sec: 'idle', dart: 'idle', ai: 'idle' };
  const shapeFailing = {}; // source -> what its page lacked this run (see sourceShapeError)
  const shapeRead = new Set(); // sources whose pages were read this run; an unread source keeps its previous record
  const errors = [];
  const nowIso = new Date(nowMs).toISOString();
  ledgerAt = nowIso;
  let aiReason = null;
  const runAi = async (body, purpose) => {
    const result = await sources.ai(body, purpose);
    if (result.reason) { aiReason = result.reason; status.ai = result.reason; }
    else status.ai = 'ok';
    return result;
  };

  // FOMC
  for (const date of fomcDecisions) {
    const statementAt = etWallClockMs(date, 14, 0);
    // A new brief within 3 days of the decision; an existing one keeps checking for the final transcript for 10 days.
    const id = `fomc-${date}`;
    if (nowMs < statementAt || nowMs - statementAt > (briefs.has(id) ? 10 : 3) * DAY) continue;
    let brief = briefs.get(id) || { id, kind: 'fomc', symbol: null, nameKo: 'FOMC', eventDate: date, publishedAt: new Date(statementAt).toISOString(), status: 'pending', ai: [] };
    try {
      if (!brief.source || brief.status === 'pending') {
        const statement = await sources.fedStatement(date);
        if (statement) shapeRead.add('fomc');
        if (statement?.shapeError) shapeFailing.fomc = statement.shapeError;
        if (!statement?.text) { status.fomc = 'statement-not-yet-published'; briefs.set(id, brief); continue; }
        const prevDate = previousDecision(fomcDecisions, date);
        const prev = prevDate ? await sources.fedStatement(prevDate) : null;
        const verifyText = `${statement.text}\n${prev?.text || ''}`;
        const result = await runAi(fomcStatementBody(date, statement.text, prev?.text), 'fomc-statement');
        const statementHash = sha256(statement.text);
        brief = { ...brief, policyRateQuote: fedStatementRangeQuote(normalizeSourceText(statement.text))?.[0] || null,
          source: { kind: 'T1_OFFICIAL', title: 'FOMC statement (federalreserve.gov)', url: statement.url, fetchedAt: brief.source?.sha256 === statementHash ? brief.source.fetchedAt : nowIso, sha256: statementHash },
          previousSource: prev ? { url: prev.url, date: prevDate } : null };
        if (result.json) {
          const figures = verifyQuotedItems(result.json.figures, statement.text);
          const changesChecked = verifyQuotedItems(result.json.changes, statement.text);
          // v59.45 (pipeline review P21-LIFECYCLE-01): a "changed" sentence must not stand word for word in the previous statement.
          const previousText = prev?.text ? normalizeSourceText(prev.text).toLowerCase() : '';
          const unchanged = previousText ? changesChecked.kept.filter((item) => previousText.includes(normalizeSourceText(item.quote).toLowerCase())) : [];
          const changes = { kept: changesChecked.kept.filter((item) => !unchanged.includes(item)),
            dropped: [...changesChecked.dropped, ...unchanged.map((item) => ({ reason: 'quote-also-in-previous-statement', text: String(item.text || item.label || '').slice(0, 120) }))] };
          const dissents = verifyQuotedItems(result.json.dissents, statement.text);
          brief = { ...brief, status: 'partial', basis: 'primary-source',
            headline: safeHeadline(result.json.headline, verifyText, fomcFallbackHeadline(date)),
            figures: figures.kept.slice(0, 4), details: changes.kept.slice(0, 5), detailTitle: '직전 성명 대비 바뀐 문구', dissents: dissents.kept.slice(0, 3),
            watch: safeWatch(result.json.watch, verifyText), dropped: [...figures.dropped, ...changes.dropped, ...dissents.dropped],
            ai: [...brief.ai, aiLedger('fomc-statement', result.usage)] };
        } else {
          brief = { ...brief, status: 'pending', aiReason: result.reason, ai: result.usage ? [...brief.ai, aiLedger('fomc-statement', result.usage)] : brief.ai };
          briefs.set(id, brief);
          continue;
        }
      }
      status.fomc = 'statement-ok';
      // The Fed's transcript (preliminary the same day, final later) replaces a report-based summary once it reads as text.
      const stage = brief.callPoints?.basis === 'transcript' ? (brief.callPoints.preliminary ? 'preliminary' : 'final') : null;
      // v59.45 (pipeline review P21-LIFECYCLE-01): the transcript summary count lives on the brief, so a try before any
      // call points exist, or a report-based search that rebuilds callPoints, does not reset it (at most six AI tries).
      const transcriptTries = () => Math.max(brief.transcriptAttempts || 0, brief.callPoints?.transcriptAttempts || 0);
      if (nowMs >= statementAt + PRESSER_AFTER_MS && stage !== 'final' && transcriptTries() < 6) {
        const transcript = await sources.fedTranscript(date);
        const preliminary = transcript ? /\bPRELIMINARY\b/.test(transcript.text.slice(0, 400)) : null;
        if (transcript && transcript.readable && !(stage === 'preliminary' && preliminary)) {
          const result = await runAi(fomcTranscriptBody(date, transcript.text), 'fomc-transcript');
          const statementText = (await sources.fedStatement(date))?.text || '';
          const checked = result.json ? verifyFreeText((result.json.points || []).map((point) => ({ text: String(point?.text || '').trim(), url: transcript.url })).filter((point) => point.text), `${transcript.text}\n${statementText}`) : { kept: [], dropped: [] };
          const tries = transcriptTries() + 1;
          brief = { ...brief, transcriptAttempts: tries, ai: result.usage ? [...brief.ai, aiLedger('fomc-transcript', result.usage)] : brief.ai };
          if (checked.kept.length) {
            brief = { ...brief, callPoints: { title: '의장 기자회견', basis: 'transcript', preliminary: !!preliminary, speaker: String(result.json.speaker || '').trim() || null,
              points: checked.kept.slice(0, 6), attempts: brief.callPoints?.attempts || 0, transcriptAttempts: tries, done: true,
              searchedAt: nowIso, dropped: checked.dropped, transcriptUrl: transcript.url } };
          } else if (brief.callPoints) brief = { ...brief, callPoints: { ...brief.callPoints, transcriptAttempts: tries, transcriptUrl: transcript.url } };
        } else if (transcript && brief.callPoints && !brief.callPoints.transcriptUrl) brief = { ...brief, callPoints: { ...brief.callPoints, transcriptUrl: transcript.url } };
      }
      if (nowMs >= statementAt + PRESSER_AFTER_MS && searchRetryDue(brief.callPoints, nowMs)) {
        const domains = ['federalreserve.gov', ...NEWS_REPORT_DOMAINS];
        const body = presserSearchBody(date, domains);
        const result = await runAi(body, 'fomc-presser');
        if (!result.json) {
          briefs.set(id, { ...brief, status: 'partial', callPoints: { ...brief.callPoints, failedAt: nowIso, reason: result.reason } });
          continue;
        }
        const statementText = brief.source ? (await sources.fedStatement(date))?.text || '' : '';
        const raw = acceptPoints(result.json, { sourceText: statementText, domains });
        const accepted = { ...raw, ...withoutNoAnswerPoints({ points: raw.points, dropped: raw.dropped }) };
        brief = { ...brief, ai: result.usage ? [...brief.ai, aiLedger('fomc-presser', result.usage)] : brief.ai,
          callPoints: { title: '의장 기자회견', basis: 'news-report', speaker: accepted.speaker, points: accepted.points, attempts: (brief.callPoints?.attempts || 0) + 1,
            done: accepted.points.length > 0, searchedAt: nowIso, dropped: accepted.dropped, transcriptUrl: brief.callPoints?.transcriptUrl || null,
            ...(transcriptTries() ? { transcriptAttempts: transcriptTries() } : {}) } };
      }
      brief.status = brief.callPoints?.done ? 'complete' : 'partial';
    } catch (error) { errors.push(`fomc ${date}: ${String(error.message || error).slice(0, 120)}`); status.fomc = 'error'; }
    briefs.set(id, brief);
  }

  // Scale recovery (RESCALE_VERSION above): any age, oldest first, RESCALE_PER_RUN exhibits a run through the same paced
  // SEC client; no model call. It runs before the paid re-verification below, so a row the filing scales is not paid for.
  const rescaleQueue = sources.secReason ? [] : [...briefs.values()].filter(rescaleDue)
    .sort((a, b) => (Date.parse(a.publishedAt) || 0) - (Date.parse(b.publishedAt) || 0)).slice(0, RESCALE_PER_RUN);
  for (const stored of rescaleQueue) {
    const attempt = { version: RESCALE_VERSION, at: nowIso, basis: stored.source.sha256 || null };
    const cik = String(stored.source.url || '').match(/\/edgar\/data\/(\d+)\//)?.[1] || null;
    let exhibit = null;
    try { exhibit = cik ? await sources.secExhibit(cik, stored.source.accession) : null; } catch (error) { errors.push(`rescale ${stored.symbol}: ${String(error.message || error).slice(0, 120)}`); }
    if (!exhibit?.text) { briefs.set(stored.id, { ...stored, rescale: { ...attempt, sha256: null, rows: 0, missing: 0, noScale: 0, reason: cik ? 'exhibit-unavailable' : 'no-cik' } }); continue; }
    const read = rescaleRows(stored, exhibit.text);
    const left = read.missing + read.noScale;
    briefs.set(stored.id, { ...read.brief, rescale: { ...attempt, sha256: sha256(exhibit.text), rows: read.rows, missing: read.missing, noScale: read.noScale, ...(left ? { reason: 'rows-left' } : {}) } });
  }
  // US movers on EDGAR
  // A story name is looked up on EDGAR only when the earnings calendar has its report in the window (or its brief is
  // still pending), so ~90 extra names do not each cost a submissions request every 20 minutes. A name stays watched for
  // the lookback after its calendar day (the artifact keeps the list), so a Friday report is still found after the
  // calendar has rolled to the next week.
  const watch = Object.fromEntries(Object.entries(previous?.reportWatch || {}).filter(([, until]) => Date.parse(until) >= nowMs));
  for (const row of earningsRows) {
    const day = Date.parse(row?.date || '');
    if (!row?.symbol || !Number.isFinite(day) || Math.abs(day - nowMs) > lookbackMs + DAY) continue;
    const until = new Date(day + LOOKBACK_DAYS * DAY + DAY).toISOString();
    if (!watch[row.symbol] || watch[row.symbol] < until) watch[row.symbol] = until;
  }
  const dueSymbols = new Set([...Object.keys(watch), ...[...briefs.values()].filter((brief) => brief.status === 'pending').map((brief) => brief.symbol)]);
  const us = [...MARKET_MOVERS.filter((mover) => mover.market !== 'KR'), ...extended.filter((mover) => dueSymbols.has(mover.sym))];
  let ciks = null;
  if (sources.secReason) status.sec = sources.secReason;
  else {
    try { ciks = await sources.secTickers(); status.sec = 'ok'; } catch (error) { errors.push(`sec tickers: ${error.message}`); status.sec = 'error'; }
  }
  for (const mover of ciks ? us : []) {
    const cik = ciks.get(mover.sym);
    if (!cik) { if (!mover.extended) errors.push(`sec: no CIK for ${mover.sym}`); continue; }
    try {
      const recent = (await sources.secFilings(cik)).filter((row) => Date.parse(row.acceptedAt || row.filingDate || '') >= nowMs - lookbackMs);
      for (const filing of recent) {
        const notice = periodicFilingNotice(filing, cik, mover.sym, nowMs);
        if (notice) filingsByAccession.set(notice.accession, notice);
      }
      // A story name may be a foreign filer (ASML, ARM, CAMT) with no 8-K; its 6-K counts once it reads like results.
      const filings = recent.filter((row) => mover.foreignIssuer ? row.form === '6-K' : isResultsFiling(row) || (mover.extended && row.form === '6-K'));
      for (const filing of filings) {
        const id = `earnings-${mover.sym}-${filing.accession}`;
        if (skipped.has(filing.accession)) continue;
        let brief = briefs.get(id);
        const prior = brief && brief.status !== 'pending' && needsReverify(brief) ? brief : null;
        if (!brief || brief.status === 'pending' || prior) {
          const exhibit = await sources.secExhibit(cik, filing.accession);
          const readable = !!exhibit?.text && !(filing.form === '6-K' && !looksLikeQuarterlyResults(exhibit.text));
          if (!readable && !prior) { skipped.add(filing.accession); continue; }
          const exhibitSha = exhibit?.text ? sha256(exhibit.text) : null;
          // A re-verification that cannot run, or already ran at this version on this same exhibit, keeps the stored brief
          // and its verifier (still queued, no second paid call); the call-point step below still runs.
          if (!readable) brief = failedReverify(prior, { nowIso, reason: exhibit?.text ? 'not-results' : 'exhibit-unavailable', sha: exhibitSha });
          else if (prior && reverifyTried(prior, exhibitSha)) brief = prior;
          else {
            const estimate = earningsRows.find((row) => row?.symbol === mover.sym && Math.abs(Date.parse(row.date) - Date.parse(filing.filingDate)) <= 3 * DAY) || null;
            const result = await runAi(earningsReleaseBody(mover, { kind: `SEC ${filing.form} ${exhibit.type}`, text: exhibit.text }), `earnings-${mover.sym}`);
            const sourceText = capSourceText(exhibit.text);
            const base = { id, kind: 'earnings', symbol: mover.sym, nameKo: mover.nameKo, tier: mover.tier, ...(mover.extended ? { scope: 'release', layer: mover.layer } : {}), eventDate: filing.filingDate,
              // Without EDGAR's acceptance time only the filed date is known (not "00:00 UTC"); with it, the announcement
              // time is read against the calendar's session side (announcementOf).
              ...announcementOf(filing, estimate),
              source: { kind: 'T1_OFFICIAL', title: `SEC ${filing.form} ${exhibit.type}`, url: exhibit.url, accession: filing.accession, fetchedAt: nowIso, sha256: exhibitSha },
              ai: [...(brief?.ai || []), ...(result.usage ? [aiLedger(`earnings-${mover.sym}`, result.usage)] : [])] };
            if (!result.json && !prior) { briefs.set(id, { ...base, status: 'pending', aiReason: result.reason }); continue; }
            if (!result.json) brief = failedReverify(prior, { nowIso, reason: result.reason, sha: exhibitSha, ai: base.ai });
            else {
              // v59.59 (CCJ): a foreign issuer's home-currency release is not compared with the USD consensus.
              const reportingCurrency = statedReportingCurrency(exhibit.text);
              const comparable = consensusComparable({ form: filing.form, currency: reportingCurrency });
              // The estimate's pre-report mark is a sighting at or before the filing's acceptance (preReportSeenAt).
              const sections = assembleEarningsSections(result.json, sourceText, estimate && comparable ? { ...estimate, source: earningsSource, estimateLastSeenAt: preReportSeenAt(estimate, base.publishedAt) } : null);
              brief = { ...base, status: 'partial', basis: 'primary-source', headline: briefHeadline(result.json.headline, { nameKo: mover.nameKo, figures: sections.figures, sourceNumbers: sourceNumberSet(sourceText) }),
                figures: sections.figures, details: sections.segments, detailTitle: '사업부문', guidance: sections.guidance, watch: sections.watch, dropped: sections.dropped,
                checkText: sourceText, verifier: VERIFIER_VERSION, ...(reportingCurrency ? { reportingCurrency } : {}), ...(estimate && !comparable ? { consensusSkipped: 'currency-not-usd' } : {}) };
              // A re-verified brief keeps what later runs gathered (price, reasons, call points) and its status; the attempt record goes.
              if (prior) brief = { ...brief, status: prior.status, ...Object.fromEntries(['reaction', 'reasons', 'reactionReason', 'callPoints', 'firstSeenAt'].filter((key) => prior[key] !== undefined).map((key) => [key, prior[key]])) };
            }
          }
        }
        // A story name's release is summarised without a call search (tier 2, owner 2026-10-29).
        if (mover.extended) brief = brief.status === 'pending' ? brief : { ...brief, status: 'complete' };
        else brief = await withCallPoints(brief, { mover, nowMs, nowIso, sourceText: brief.checkText, sources, runAi });
        briefs.set(id, brief);
      }
    } catch (error) { errors.push(`sec ${mover.sym}: ${String(error.message || error).slice(0, 120)}`); status.sec = 'partial-error'; }
  }


  // Korean movers on DART (public viewer, no key)
  status.dart = 'ok';
  for (const mover of MARKET_MOVERS.filter((row) => row.market === 'KR')) {
    try {
      shapeRead.add('dart');
      const list = await sources.dartList(mover.dartCorpCode, kstDate(nowMs - lookbackMs), kstDate(nowMs));
      // The newest filing (a [기재정정] correction replaces the original), and only for the same company.
      const filing = list.filter((row) => /영업\(잠정\)실적/.test(row.title) && row.corpCode === mover.dartCorpCode).sort((a, b) => b.rcpNo.localeCompare(a.rcpNo))[0];
      if (!filing) continue;
      const id = `earnings-${mover.sym}-${filing.rcpNo}`;
      let brief = briefs.get(id);
      if (!brief) {
        const doc = await sources.dartDocument(filing.rcpNo);
        const parsed = doc ? parseDartPreliminaryResults(doc.text) : null;
        // A fetched 잠정실적 document whose results table the parser cannot read is a changed form, not a missing filing.
        if (doc && !parsed) shapeFailing.dart = `${mover.sym} ${filing.rcpNo}: results table not read`;
        if (!parsed || !normalizeSourceText(doc.text).includes(mover.dartName)) { errors.push(`dart ${mover.sym}: ${filing.rcpNo} not parsed`); continue; }
        const figures = dartFigures(parsed);
        const op = figures.find((figure) => figure.metric === 'operating_income');
        brief = { id, kind: 'earnings', symbol: mover.sym, nameKo: mover.nameKo, tier: mover.tier, eventDate: filing.date, publishedAt: `${filing.date}T00:00:00+09:00`, publishedDateOnly: true,
          source: { kind: 'T1_OFFICIAL', title: `DART ${filing.title}`, url: doc.url, rcpNo: filing.rcpNo, fetchedAt: nowIso, sha256: sha256(doc.text) },
          status: 'partial', basis: 'primary-source', period: parsed.quarter,
          headline: `${parsed.quarter || ''} 잠정 실적${op ? `: 영업이익 ${op.value}(${op.text})` : ''}`.replace(/\s+/g, ' ').trim(),
          figures, details: [], detailTitle: '사업부문', guidance: [], watch: [], dropped: [], firstSeenAt: nowIso,
          checkText: `${doc.text}\n${figures.map((figure) => `${figure.value} ${figure.text}`).join('\n')}`, ai: [] };
      }
      // v59.45 (pipeline review P21-LIFECYCLE-01): a [기재정정] of the same quarter replaces the earlier filing's brief instead
      // of standing beside it; the price follow-up (a price fact) carries over, the summary is the new filing's.
      for (const [otherId, other] of briefs) {
        if (!brief.period || otherId === id || other.symbol !== mover.sym || !other.source?.rcpNo || other.source.rcpNo >= filing.rcpNo || other.period !== brief.period) continue;
        briefs.delete(otherId);
        brief = { ...brief, supersedes: otherId, reaction: brief.reaction || other.reaction };
      }
      brief = await withCallPoints(brief, { mover, nowMs, nowIso, sourceText: brief.checkText, sources, runAi });
      briefs.set(id, brief);
    } catch (error) {
      errors.push(`dart ${mover.sym}: ${String(error.message || error).slice(0, 120)}`);
      if (error?.sourceShape) shapeFailing.dart = String(error.message || error);
      else status.dart = 'partial-error';
    }
  }
  // A changed page outranks every other reading of its source this run (rows=[] is not "nothing filed").
  for (const source of Object.keys(shapeFailing)) status[source] = 'shape-changed';
  const sourceShape = nextSourceShape(previous?.sourceShape, shapeFailing, nowIso, shapeRead);

  // v59.44 (owner 2026-10-30, "근거를 못 찾아서 걍 빠지면 이것도 문제"): a report the calendar already shows with actuals is
  // on 오늘 before its filing is summarised (basis 'provider'); the filing's brief replaces it and keeps its price and reasons.
  const listed = new Map([...MARKET_MOVERS.filter((mover) => mover.market !== 'KR'), ...extended].map((mover) => [mover.sym, mover]));
  const summaryOf = (sym, date) => [...briefs.values()].find((brief) => brief.symbol === sym && brief.status !== 'provisional' && brief.status !== 'pending'
    && Math.abs((Date.parse(brief.publishedAt) || 0) - Date.parse(date)) <= 4 * DAY);
  for (const [id, brief] of briefs) {
    const real = brief.status === 'provisional' ? summaryOf(brief.symbol, brief.eventDate) : null;
    if (!real) continue;
    briefs.delete(id);
    briefs.set(real.id, { ...real, reaction: real.reaction || brief.reaction, reasons: real.reasons || brief.reasons, ...(real.reactionReason || brief.reactionReason ? { reactionReason: real.reactionReason || brief.reactionReason } : {}) });
  }
  for (const row of earningsRows) {
    const mover = listed.get(row?.symbol);
    // A calendar date after today cannot carry a reported result yet (a provider row ahead of time is not a report).
    if (!mover || (row.epsActual == null && row.revenueActual == null) || nowMs - Date.parse(row.date) > lookbackMs + DAY || Date.parse(row.date) - nowMs > DAY || summaryOf(row.symbol, row.date)) continue;
    const id = `calendar-${mover.sym}-${row.date}`;
    // v59.45 (pipeline review P21-PROVISIONAL-01): the provider's figures can still change before the filing is summarised;
    // each run rebuilds them from the latest row and keeps the price follow-up and reasons already gathered.
    const prior = briefs.get(id);
    const fresh = provisionalBrief(row, mover, { source: earningsSource, sourceUrl: earningsSourceUrl, nowMs });
    if (!prior) briefs.set(id, fresh);
    else if (prior.status === 'provisional' && JSON.stringify(prior.figures) !== JSON.stringify(fresh.figures)) {
      briefs.set(id, { ...prior, figures: fresh.figures, headline: fresh.headline, source: fresh.source, providerRevisedAt: nowIso });
    }
  }
  // A stored calendar-only brief past the wait (its calendar row may have rolled off) closes its "정리 중" headline.
  for (const [id, brief] of briefs) {
    if (brief.status !== 'provisional') continue;
    const headline = provisionalHeadline(brief.nameKo, brief.publishedAt, nowMs);
    if (headline !== brief.headline) briefs.set(id, { ...brief, headline });
  }

  // A headline copied in English from the release, or the bare "실적 발표", is rebuilt from the checked figures.
  // v59.45 (pipeline review P21-AMOUNT-01/EPS-01): a stored comparison is re-read with the current parser — a unitless table
  // figure ("$1,902,418", "$ 173.0") or "$12.1B" printed -99.9% / -100% against the consensus.
  const recompared = (figure, actual) => {
    if (actual == null) return (({ estimate, ...rest }) => rest)(figure);
    const pct = surprisePct(actual, Number(figure.estimate.value));
    return pct == null ? (({ estimate, ...rest }) => rest)(figure) : pct === figure.estimate.surprisePct ? figure : { ...figure, estimate: { ...figure.estimate, surprisePct: pct } };
  };
  for (const [id, brief] of briefs) {
    // An FOMC brief stored with a headline that does not read as Korean gets the producer's dated line (no AI call).
    if (brief.kind === 'fomc') {
      if (brief.headline && !isKoreanHeadline(brief.headline) && isIsoDay(brief.eventDate)) briefs.set(id, { ...brief, headline: fomcFallbackHeadline(brief.eventDate) });
      continue;
    }
    // The DART table is read from the filing (its headline is built from it); a date-only SEC brief is rechecked too.
    if (brief.kind !== 'earnings' || !brief.headline || brief.source?.rcpNo) continue;
    const headline = briefHeadline(brief.headline, { nameKo: brief.nameKo, figures: brief.figures || [] });
    const figures = (brief.figures || []).map((figure) => {
      if (!figure.estimate || (figure.estimate.basis && figure.estimate.basis !== 'provider-consensus-reference') || brief.status === 'provisional') return figure;
      // v59.59 (CCJ): briefs stored before the currency check — a foreign issuer's release without a stated USD basis
      // loses the provider comparison (the release text is not kept, so its currency cannot be re-read).
      if (!consensusComparable({ form: brief.source?.title, currency: brief.reportingCurrency || null })) return (({ estimate, ...rest }) => rest)(figure);
      // A stored annual or cumulative row loses the quarter's consensus (POWL 연간 EPS, RGTI 첫 9개월 매출).
      if (!consensusQuantityMatches(figure)) return (({ estimate, ...rest }) => rest)(figure);
      if (figure.metric === 'eps_diluted') {
        const comparison = epsComparisonBasis(figure, brief.figures || []);
        if (!comparison) return (({ estimate, ...rest }) => rest)(figure);
        const next = recompared(figure, comparison.actual);
        if (!next.estimate) return next;
        const named = { actualBasis: comparison.basis, ...(comparison.amount ? { comparedAmount: comparison.amount } : {}) };
        return next.estimate.actualBasis === named.actualBasis && next.estimate.comparedAmount === named.comparedAmount ? next : { ...next, estimate: { ...next.estimate, ...named } };
      }
      if (figure.metric === 'revenue') return recompared(figure, revenueAmount(figure.value));
      return figure;
    });
    if (headline !== brief.headline || figures.some((figure, i) => figure !== brief.figures[i])) briefs.set(id, { ...brief, headline, figures });
  }

  // v59.70 (refactor step 2, one surprise per report): the calendar row's actual is on the consensus basis (adjusted EPS,
  // the quarter's revenue) and is what 오늘 (market-day facts) prints. It is stamped on the brief's estimate so the
  // briefing line and the reaction read (figureSurprise) compare the same amount; the brief's own figure stays as quoted.
  for (const [id, brief] of briefs) {
    if (brief.kind !== 'earnings' || brief.status === 'provisional' || brief.source?.rcpNo || !brief.symbol) continue;
    const row = earningsRows.find((candidate) => candidate?.symbol === brief.symbol && Math.abs(Date.parse(candidate.date) - Date.parse(brief.eventDate)) <= 3 * DAY);
    if (!row) continue;
    let changed = false;
    const figures = (brief.figures || []).map((figure) => {
      const estimate = figure.estimate;
      const actual = figure.metric === 'revenue' ? readNumber(row.revenueActual) : figure.metric === 'eps_diluted' ? readNumber(row.epsActual) : null;
      if (actual == null || !estimate || (estimate.basis && estimate.basis !== 'provider-consensus-reference') || estimate.providerActual === actual) return figure;
      changed = true;
      return { ...figure, estimate: { ...estimate, providerActual: actual } };
    });
    if (changed) briefs.set(id, { ...brief, figures });
  }

  // Closes around each recent report (and the latest trade until a session has closed on it), until settled.
  status.prices = 'idle';
  for (const [id, brief] of briefs) {
    if (brief.kind !== 'earnings' || brief.status === 'pending' || brief.timing === 'unknown' || brief.reaction?.settled || nowMs - (Date.parse(brief.publishedAt) || 0) > REACTION_DAYS * DAY || typeof sources.prices !== 'function') continue;
    const market = /\.K[SQ]$/.test(brief.symbol) ? 'KR' : 'US';
    const session = releaseSession(brief.publishedAt, { market, dateOnly: !!brief.publishedDateOnly });
    try {
      const quote = await sources.prices(brief.symbol, { extended: market === 'US' && !(brief.reaction?.sessions > 0) });
      const reaction = quote ? earningsReaction(quote.bars, session, { extended: quote.extended, releaseMs: Date.parse(brief.publishedAt) }) : null;
      // v59.45 (pipeline review P21-WORKFLOW-01): an unchanged reaction keeps its checkedAt, so a re-check alone is not a
      // commit (the workflow skips a file whose only change is generatedAt).
      const same = reaction && brief.reaction && JSON.stringify({ ...brief.reaction, checkedAt: null }) === JSON.stringify({ ...reaction, checkedAt: null });
      if (reaction && !same) briefs.set(id, { ...brief, reaction: { ...reaction, checkedAt: nowIso } });
      if (reaction && status.prices !== 'partial-error') status.prices = 'ok';
    } catch (error) { errors.push(`prices ${brief.symbol}: ${String(error.message || error).slice(0, 120)}`); status.prices = 'partial-error'; }
  }

  // Why it moved, once the price has answered (one search per brief, at most two tries, an hour after release).
  // A move that reverses after the search (after-hours down, first session up) is searched once more, so the reasons
  // never explain the opposite of the price beside them.
  const sign = (brief) => Math.sign(reactionPct(brief) ?? 0);
  for (const [id, stored] of briefs) {
    // A stored line that only says nothing was found, or that came from outside the current outlets, is dropped; with none
    // left the brief is searched once more.
    const previousPoints = stored.reasons?.points || [];
    const cleanPoints = previousPoints.filter((point) => !isNoReasonText(point.text) && onReportDomain(point.url));
    const brief = stored.reasons && cleanPoints.length !== previousPoints.length
      ? { ...stored, reasons: { ...stored.reasons, points: cleanPoints, done: cleanPoints.length > 0 } } : stored;
    if (brief !== stored) briefs.set(id, brief);
    const reversed = !!brief.reasons?.done && !brief.reasons.redone && Number.isFinite(brief.reasons.direction) && sign(brief) !== 0 && sign(brief) !== brief.reasons.direction;
    if (brief.kind !== 'earnings' || brief.status === 'pending' || !brief.reaction || (!reversed && !searchRetryDue(brief.reasons, nowMs))) continue;
    const published = Date.parse(brief.publishedAt) || 0;
    if (nowMs - published > 4 * DAY || nowMs < published + 3600000) continue;
    const mover = listed.get(brief.symbol) || MOVER_BY_SYMBOL[brief.symbol] || { irDomains: [] };
    const domains = REACTION_REPORT_DOMAINS;
    const known = [brief.checkText || '', ...['figures', 'details', 'guidance'].flatMap((key) => (brief[key] || []).map((item) => `${item.label || ''} ${item.value || ''} ${item.text || ''} ${item.quote || ''}`))].join('\n');
    const result = await runAi(reasonsSearchBody(brief, domains), `reasons-${brief.symbol}`);
    if (!result.json) {
      briefs.set(id, { ...brief, ...(reversed ? { reactionReason: null } : {}),
        reasons: { ...brief.reasons, ...(reversed ? { done: false, points: [] } : {}), failedAt: nowIso, reason: result.reason } });
      continue;
    }
    const checked = acceptPoints({ points: result.json.reasons }, { sourceText: known, domains });
    const accepted = { points: checked.points.filter((point) => !isNoAnswerPoint(point.text)),
      dropped: [...checked.dropped, ...checked.points.filter((point) => isNoAnswerPoint(point.text)).map((point) => ({ reason: 'no-reason-found', text: point.text }))] };
    // The one reason clause the screens quote (event-briefs.js acceptReactionReason); a new search replaces the old one.
    const reason = acceptReactionReason(result.json.reason, { domains });
    const { reactionReason: _old, ...rest } = brief;
    briefs.set(id, { ...rest, ...(reason ? { reactionReason: reason } : {}), reasons: { basis: 'news-report', points: accepted.points.slice(0, 4), done: accepted.points.length > 0 || reversed, attempts: (brief.reasons?.attempts || 0) + 1, searchedAt: nowIso, dropped: accepted.dropped,
      direction: sign(brief), ...(reversed || brief.reasons?.redone ? { redone: true } : {}) },
      ai: [...(brief.ai || []), ...(result.usage ? [aiLedger(`reasons-${brief.symbol}`, result.usage)] : [])] });
  }

  // Keep the window; newest first.
  const kept = [...briefs.values()].filter((brief) => nowMs - (Date.parse(brief.publishedAt) || 0) <= RETAIN_DAYS * DAY)
    .sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  const month = nowIso.slice(0, 7);
  pruneBriefsToBudget(kept, { nowMs, month });
  const monthEntries = kept.flatMap((brief) => brief.ai || []).filter((entry) => entry.at ? entry.at.startsWith(month) : true);
  // A rejected request body is refused on every run until the code changes, so a run that asked nothing keeps the
  // standing reason. "idle" on the runs between flipped the file each time: three commits an hour on 2026-12-11/12, each
  // landing inside the hour's Pages release and leaving it stale.
  if (status.ai === 'idle' && /^provider-http-400-invalid-request/.test(String(previous?.status?.ai || ''))) {
    status.ai = previous.status.ai;
    aiReason = previous.aiReason ?? previous.status.ai;
  }
  return {
    schemaVersion: EVENT_BRIEFS_SCHEMA,
    generatedAt: nowIso,
    producer: 'scripts/fetch-event-briefs.mjs',
    cadence: 'every 20 minutes (.github/workflows/event-briefs.yml); AI runs only for a new source document or a pending call summary',
    sourceKind: 'T1_OFFICIAL',
    allowedUse: 'reference',
    basis: 'Primary sources: federalreserve.gov statements, SEC EDGAR 8-K/6-K Ex.99, DART 공정공시. Call and press-conference points are report-based until a transcript is available. Figures not found in the fetched source are dropped.',
    status, aiReason, errors: errors.slice(0, 20),
    // A scraped page that changed shape: { <source>: { status: 'shape-changed', failingSince, detail } }; empty when every read page parsed.
    sourceShape,
    // The wait after which a calendar-only brief stops saying "정리 중" (the artifact gate reads it).
    provisionalWaitMs: PROVISIONAL_SUMMARY_WAIT_MS,
    costLedger: { month, requests: monthEntries.length, estimatedUsd: Math.round(monthEntries.reduce((sum, entry) => sum + (entry.estimatedUsd || 0), 0) * 1e4) / 1e4,
      rateCard: AI_RATE_CARD, perBriefEstimateUsd: { withoutSearch: 0.0015, withOneSearch: 0.013 } },
    skippedFilings: [...skipped].slice(-200),
    periodicFilings: [...filingsByAccession.values()].filter((row) => Date.parse(row.date) >= nowMs - 12 * DAY)
      .sort((a, b) => b.date.localeCompare(a.date) || a.accession.localeCompare(b.accession)),
    reportWatch: Object.fromEntries(Object.entries(watch).filter(([sym]) => extended.some((mover) => mover.sym === sym))),
    // The release text stays only while a call summary is still to be checked against it.
    // A release-only brief (story names) has no call summary to check, so its release text is not kept.
    // Shown fields carry no trademark signs; checkText stays as fetched for the quote check.
    briefs: kept.map(({ checkText, ...brief }) => ({ ...withoutTradeMarks(brief), ...(checkText && brief.status !== 'pending' && brief.scope !== 'release' && !brief.callPoints?.done && (brief.callPoints?.attempts || 0) < MAX_SEARCH_ATTEMPTS ? { checkText } : {}) }))
  };
}

async function withCallPoints(stored, { mover, nowMs, nowIso, sourceText, sources, runAi }) {
  // v60.85: a stored point that only says the call could not be confirmed is dropped; with none left the call is searched again.
  const cleaned = stored?.callPoints ? withoutNoAnswerPoints(stored.callPoints) : null;
  const brief = cleaned && cleaned !== stored.callPoints ? { ...stored, callPoints: cleaned, status: cleaned.done ? stored.status : 'partial' } : stored;
  if (!brief || brief.status === 'pending' || !searchRetryDue(brief.callPoints, nowMs)) return brief;
  const releasedMs = Date.parse(brief.firstSeenAt || brief.publishedAt) || nowMs;
  if (nowMs < releasedMs + CALL_SEARCH_AFTER_MS || nowMs - releasedMs > CALL_SEARCH_WINDOW_MS) return brief;
  const domains = [...mover.irDomains, ...NEWS_REPORT_DOMAINS];
  const body = callSearchBody(mover, brief.eventDate, domains);
  const result = await runAi(body, `call-${mover.sym}`);
  if (!result.json) return { ...brief, callPoints: { ...brief.callPoints, failedAt: nowIso, reason: result.reason } };
  // The call's figures are checked against the fetched release, kept on the brief until the call summary is settled.
  const checkText = sourceText || '';
  const raw = acceptPoints(result.json, { sourceText: checkText, domains });
  const accepted = withoutNoAnswerPoints({ points: raw.points, dropped: raw.dropped }) || raw;
  const callPoints = { title: '컨퍼런스콜 핵심', basis: 'news-report', speaker: raw.speaker, points: accepted.points, attempts: (brief.callPoints?.attempts || 0) + 1,
    done: accepted.points.length > 0, ...(accepted.points.length ? {} : { status: 'not-found' }), searchedAt: nowIso, dropped: accepted.dropped || [] };
  return { ...brief, callPoints, status: callPoints.done ? 'complete' : 'partial', ai: [...(brief.ai || []), ...(result.usage ? [aiLedger(`call-${mover.sym}`, result.usage)] : [])] };
}

/**
 * The briefs whose event is still active, which size pruning never drops: the newest FOMC decision's brief until a later
 * decision's brief exists (data.json policyRates.fed and the artifact gates read the policy rate from it through
 * latestFedStatementRate for the whole gap between meetings, up to ~8 weeks), and every brief inside the fetch lookback.
 */
export function activeBriefIds(kept, nowMs) {
  const fomc = kept.filter((brief) => brief.kind === 'fomc' && isIsoDay(brief.eventDate)).sort((a, b) => b.eventDate.localeCompare(a.eventDate))[0];
  return new Set([...(fomc ? [fomc.id] : []), ...kept.filter((brief) => nowMs - (Date.parse(brief.publishedAt) || 0) <= FIRST_RUN_LOOKBACK_DAYS * DAY).map((brief) => brief.id)]);
}

// Drops the oldest briefs (newest-first list, in place) until the briefs fit the byte budget; see BRIEF_BYTE_BUDGET.
// A brief inside its event's active window (activeBriefIds) or carrying this month's AI cost is never dropped.
export function pruneBriefsToBudget(kept, { nowMs, month, budget = BRIEF_BYTE_BUDGET }) {
  let bytes = kept.reduce((sum, brief) => sum + JSON.stringify(brief).length, 0);
  const active = activeBriefIds(kept, nowMs);
  for (let i = kept.length - 1; i >= 0 && bytes > budget; i -= 1) {
    const brief = kept[i];
    if (active.has(brief.id) || (brief.ai || []).some((entry) => !entry.at || entry.at.startsWith(month))) continue;
    bytes -= JSON.stringify(brief).length;
    kept.splice(i, 1);
  }
  return kept;
}

// ---- CLI -----------------------------------------------------------------------------------------------------------
async function readJson(path) { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return null; } }

async function main() {
  const args = process.argv.slice(2);
  const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const fixtureDir = arg('--fixture');
  const outPath = arg('--out') ? resolve(arg('--out')) : OUT;
  if (outPath === OUT && process.env.GITHUB_ACTIONS !== 'true') {
    console.error('[event-briefs] producers run only in GitHub Actions; locally pass --fixture <dir> --out <file>');
    process.exit(2);
  }
  if (!fixtureDir && process.env.GITHUB_ACTIONS !== 'true') {
    console.error('[event-briefs] live sources are read only in GitHub Actions; locally pass --fixture <dir>');
    process.exit(2);
  }
  const sources = fixtureDir ? await fixtureSources(resolve(fixtureDir)) : liveSources({ env: process.env });
  const nowMs = Date.parse(arg('--now') || sources.manifest?.now || '') || Date.now();
  const macro = sources.manifest?.macroCalendar ? { schedules: sources.manifest.macroCalendar } : await readJson(resolve(ROOT, 'public-data/macro-calendar.json'));
  const calendar = sources.manifest?.earnings ? { earnings: sources.manifest.earnings, source: 'Finnhub (fixture)' } : await readJson(resolve(ROOT, 'public-data/earnings-calendar.json'));
  const previous = fixtureDir ? (sources.manifest.previous || null) : await readJson(OUT);
  // A fixture manifest may carry the registry's source text as coreText; without it the fixture run has no Korean names.
  const extended = sources.manifest ? extendedMovers(sources.manifest.companyProfiles || null, sources.manifest.coreText ? koreanTickerNames(readTickerNameRegistry({ source: sources.manifest.coreText })) : {})
    : extendedMovers(await readJson(resolve(ROOT, 'public-data/company-profiles/index.json')), koreanTickerNames(readTickerNameRegistry({ rootDir: ROOT })),
      { themes: loadThemeMaps(ROOT).usThemes, universe: (await readJson(resolve(ROOT, 'public-data/screener-universe.json')))?.universe || [], research: await researchListings() });
  const artifact = await buildEventBriefs({ previous, sources, nowMs, fomcDecisions: macro?.schedules?.['us-fomc'] || [], earningsRows: calendar?.earnings || [], earningsSource: calendar?.source || null, earningsSourceUrl: calendar?.sourceUrl || null, extended });
  await atomicWriteFile(outPath, `${JSON.stringify(artifact)}\n`); // compact: indentation was 36% of the file
  console.log(`[event-briefs] ${artifact.briefs.length} briefs; status ${JSON.stringify(artifact.status)}; month AI ~$${artifact.costLedger.estimatedUsd}${artifact.errors.length ? `; errors: ${artifact.errors.join(' | ')}` : ''}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`[event-briefs] failed: ${error?.stack || error}`); process.exit(1); });
}

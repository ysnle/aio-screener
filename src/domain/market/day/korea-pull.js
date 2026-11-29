// The KOSPI's stock pull as cause candidates. The ledger (market-day.json) carries US stocks only, so the Korean
// session's pull is read here from the screener rows and the published KOSPI weights, through the cause model's one rule
// (day-cause.js pullCandidates). Each candidate carries the item published around that session: its event brief (the
// filing itself), else a headline that names the company by the shared keyword rule, else a Telegram post's extracted
// fact about the exact symbol. The item is what was published then, not proof it moved the price.
import { keywordHit } from '../../news/keyword-match.js';
import { reportIsUnconfirmed } from '../../news/report-verification.js';
import { MOVER_BY_SYMBOL } from '../../briefing/market-movers.js';
import { channelLineFor } from '../../news/channel-lines.js';
import { pullCandidates } from './day-cause.js';

const HOUR = 3600000;

/** Weights as [{ sym, name, weightPct }] from kr-index-weights.json. */
export function krWeightRows(artifact, market = 'KOSPI') {
  const rows = artifact?.schemaVersion === 'kr-index-weights.v1' ? artifact.markets?.[market]?.rows : null;
  return Array.isArray(rows) ? rows.map((row) => ({ sym: `${row.code}.${market === 'KOSDAQ' ? 'KQ' : 'KS'}`, name: row.name, weightPct: Number(row.weightPct) })) : [];
}

const clip = (text, max = 60) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

function namesFor(sym, name) {
  const list = [...(MOVER_BY_SYMBOL[sym]?.newsNames || []), name].filter(Boolean).map(String);
  // Too-short names hit inside unrelated words or other companies; they are not used for headline matching.
  return [...new Set(list)].filter((value) => (/^[\x20-\x7e]+$/.test(value) ? value.trim().length >= 4 : value.length >= 3));
}

/**
 * One dated item for a stock, published in [sessionCloseMs − 30 h, sessionCloseMs + 1 h].
 * @returns {{ kind: 'brief'|'telegram'|'news', text, atMs, dateText?, url, unconfirmed? } | null}
 */
export function datedItemFor({ sym, name }, { sessionCloseMs, briefs = [], telegram = [], signals = [], news = [] } = {}) {
  if (!Number.isFinite(sessionCloseMs)) return null;
  const inWindow = (ms) => Number.isFinite(ms) && ms >= sessionCloseMs - 30 * HOUR && ms <= sessionCloseMs + HOUR;
  const key = String(sym).toUpperCase();
  const brief = (briefs || []).find((item) => String(item?.symbol || '').toUpperCase() === key && inWindow(Date.parse(item.publishedAt)));
  // The brief's own eventDate is the day; an after-close report is published early the next KST morning.
  const eventMd = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(brief?.eventDate || ''));
  if (brief) return { kind: 'brief', text: `${brief.period ? `${brief.period} ` : ''}실적 발표`, atMs: Date.parse(brief.publishedAt), dateText: eventMd ? `${Number(eventMd[1])}/${Number(eventMd[2])}` : null, url: brief.source?.url || null };
  const names = namesFor(sym, name);
  // A market wrap tags many symbols (and a tag can be wrong); a post counts for this name only when it is about it: at
  // most five tags and the name in its opening text.
  const post = (telegram || []).filter((item) => Array.isArray(item?.tickers) && item.tickers.map((t) => String(t).toUpperCase()).includes(key) && inWindow(Date.parse(item.datetime))
    && item.tickers.length <= 5 && names.some((value) => keywordHit(String(item.summary || '').slice(0, 120).toLowerCase(), value)))
    .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))[0];
  const headline = (news || []).filter((item) => inWindow(Date.parse(item?.pubDate || item?.eventTime || '')) && names.some((value) => keywordHit(String(item.title || '').toLowerCase(), value)))
    .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))[0];
  // A headline (a named publisher) before a channel post; a rumour or anonymous-source headline keeps its label.
  if (headline) {
    const unconfirmed = headline.verification === 'unconfirmed' || reportIsUnconfirmed(headline.title);
    return { kind: 'news', text: `${unconfirmed ? '[미확인] ' : ''}${clip(headline.title)}`, atMs: Date.parse(headline.pubDate || headline.eventTime), url: headline.link || null, unconfirmed };
  }
  // The post's extracted fact about this name, never its own text.
  const line = post ? channelLineFor(key, post, signals) : null;
  return line ? { kind: 'telegram', text: clip(line), atMs: Date.parse(post.datetime), url: post.url || null } : null;
}

/**
 * The KOSPI session's pull candidates with their dated items (completed sessions only: a row of another session is no
 * contribution to this move).
 * @returns {{ sessionDate, indexChange, candidates: object[], explainedPp } | null}
 */
export function koreaPull({ rows = [], krWeights = null, sessionDate, indexChange = null, sessionCloseMs = null, briefs, telegram, signals, news } = {}) {
  const weights = krWeightRows(krWeights);
  if (!sessionDate || !weights.length) return null;
  const bySym = new Map((Array.isArray(rows) ? rows : []).filter((row) => row?.sym).map((row) => [String(row.sym).toUpperCase(), row]));
  const parts = weights.map((weight) => {
    const row = bySym.get(String(weight.sym).toUpperCase());
    const ret = Number(row?.ret1d);
    return row && Number.isFinite(ret) && row.factorSessionDate === sessionDate ? { id: `stock:${row.sym}:${sessionDate}`, sym: row.sym, name: row.name || weight.name, bp: weight.weightPct * ret, change: ret } : null;
  }).filter(Boolean);
  const way = Number.isFinite(indexChange) && indexChange !== 0 ? Math.sign(indexChange) : Math.sign(parts.reduce((sum, part) => sum + part.bp, 0)) || 1;
  const candidates = pullCandidates(parts, { asOf: sessionDate, way, index: '코스피' })
    .map((row) => ({ ...row, dated: datedItemFor({ sym: row.subject, name: row.name }, { sessionCloseMs, briefs, telegram, signals, news }) }));
  if (!candidates.length) return null;
  return { sessionDate, indexChange, candidates, explainedPp: Math.round(candidates.reduce((sum, row) => sum + row.checks[0].value, 0) * 10) / 10 };
}

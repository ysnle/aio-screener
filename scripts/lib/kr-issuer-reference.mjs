import { fetchWithDeadline, withRetry } from './http-fetch.mjs';

const kind = 'https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13';
const dart = 'https://opendart.fss.or.kr/disclosureinfo/fnltt/cmpnyacnt/';
const fields = { 자산총계: 'assets', 부채총계: 'liabilities', 자본총계: 'equity',
  매출액: 'revenue', 영업이익: 'operatingIncome', 당기순이익: 'netIncome' };
const clean = value => value.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const rows = html => [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
const cells = row => [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
const key = (venue, name) => venue + '|' + name;

export function parseListings(html) {
  const entries = new Map();
  for (const row of rows(html)) {
    const [name, market, code, industry, products, listed] = cells(row).map(clean);
    const venue = market === '유가' ? 'KS' : market === '코스닥' ? 'KQ' : null;
    if (!venue || !name || !/^[0-9A-Z]{6}$/.test(code)) continue;
    const id = key(venue, name);
    entries.set(id, entries.has(id) ? null : { symbol: code + '.' + venue, name,
      industry: industry?.slice(0, 130), products: products?.slice(0, 280), listed });
  }
  return entries;
}

// OpenDART comparative statements. Match exact exchange + unique listed name from KIND.
// No inference from aliases, foreign-currency reports, non-December fiscal years or standalone accounts.
export function parseComparisons(html, registry, year) {
  const pages = html.match(/class="page_info"[^>]*>\s*\[(\d+)\/(\d+)\]/);
  const headers = [...html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(m => clean(m[1]));
  const keys = headers.slice(1).map(label => fields[label]);
  if (!pages || headers[0] !== '회사명' || !keys.includes('revenue') || !keys.includes('assets')
      || new Set(keys.filter(Boolean)).size !== keys.filter(Boolean).length) throw Error('OpenDART account layout changed');
  const records = [];
  for (const row of rows(html)) {
    const [label, ...values] = cells(row);
    if (!label || values.length !== keys.length || !/\(원,\s*12월결산\)/.test(clean(label))) continue;
    const venue = label.includes('tagCom_kospi') ? 'KS' : label.includes('tagCom_kosdaq') ? 'KQ' : null;
    const name = clean(label.match(/openCorpInfo\('\d+'\)[^>]*>([^<]+)<\/span>/)?.[1] ?? '');
    const listing = registry.get(key(venue, name));
    if (!listing) continue;
    const amounts = {}, receipts = new Set();
    for (const [i, cell] of values.entries()) {
      if (!keys[i]) continue;
      const receipt = cell.match(/openReportViewerDetail\('(\d{14})'/)?.[1];
      const value = clean(cell).replaceAll(',', '');
      if (!receipt || !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) continue;
      receipts.add(receipt);
      amounts[keys[i]] = Number(value);
    }
    if (receipts.size !== 1 || (amounts.revenue == null && amounts.netIncome == null)) continue;
    const receipt = [...receipts][0];
    if (+receipt.slice(0, 4) <= year) continue;
    records.push({ symbol: listing.symbol, receipt, periodEnd: year + '-12-31', ...amounts });
  }
  return { page: Number(pages[1]), total: Number(pages[2]), records };
}

// Always re-read page 1 to detect a changed page count. Finish the back half first
// after a timeout so a slow overseas runner never starves issuers at the end of the list.
export function comparisonQueue(total, previous, year, asOf) {
  const progress = previous?.progress;
  const resume = progress?.year === year && progress.total === total &&
    Date.parse(asOf) - Date.parse(progress.started) >= 0 &&
    Date.parse(asOf) - Date.parse(progress.started) < 7 * 86400000;
  const completed = new Set(resume ? progress.pages : []);
  const pending = Array.from({ length: total - 1 }, (_, i) => i + 2).filter(p => !completed.has(p));
  return { started: resume ? progress.started : asOf, completed,
    pending: previous?.complete === false ? pending.reverse() : pending };
}

// One public directory and a weekly, sequential comparison read. Keep the last dated
// result on publisher/network failures. Never change screener ranks or call paid AI.
export async function krIssuerReference(symbols, previous, now = new Date()) {
  const asOf = now.toISOString().slice(0, 10);
  if (previous?.complete && now - Date.parse(previous.checkedAt) < 7 * 86400000) return previous;
  const deadline = Date.now() + 720000;
  let freshDirectory = true;
  const request = (url, init, encoding = 'utf8') => withRetry(() => fetchWithDeadline(url, {
    init, timeoutMs: Math.max(1, Math.min(45000, deadline - Date.now())), read: async response => new TextDecoder(encoding).decode(await response.arrayBuffer())
  }), { tries: 2, deadlineAt: deadline });
  let registry;
  try {
    registry = parseListings(await request(kind, {}, 'euc-kr'));
    if (registry.size < 1000) throw Error('KIND listing layout changed');
  } catch (error) {
    console.warn('[kr-reference] KIND unavailable:', error.message);
    if (!previous) return null;
    // A listing service outage need not prevent exact DART matches against a recent
    // directory. Never advance listing dates or retain ambiguous names.
    freshDirectory = false;
    registry = new Map();
    for (const entry of Object.values(previous.companies ?? {})) {
      const age = Date.parse(asOf) - Date.parse(entry.asOf);
      if (!(age >= 0 && age < 7 * 86400000) || !/^[0-9A-Z]{6}\.(KS|KQ)$/.test(entry.symbol)) continue;
      const id = key(entry.symbol.slice(-2), entry.name);
      registry.set(id, registry.has(id) ? null : entry);
    }
    if (!registry.size) return { ...previous, complete: false };
  }
  const companies = {};
  for (const entry of registry.values()) {
    if (!entry || !symbols.has(entry.symbol)) continue;
    const old = previous?.companies?.[entry.symbol];
    companies[entry.symbol] = { ...entry, asOf: freshDirectory ? asOf : entry.asOf, ...(old?.name === entry.name && old.statement ? { statement: old.statement } : {}) };
  }
  const previousRows = Object.values(previous?.companies ?? {}).filter(row => symbols.has(row.symbol));
  const retained = previousRows.filter(row => !companies[row.symbol] && ![...registry.values()].some(item => item?.symbol === row.symbol));
  for (const row of retained) companies[row.symbol] = row;
  const year = now.getUTCFullYear() - (now.getUTCMonth() < 3 ? 2 : 1);
  let total = 1, complete = false, queue;
  const seen = new Set();
  const pending = [1];
  try {
    while (pending.length) {
      const page = pending.shift();
      if (Date.now() >= deadline) throw Error('comparison time budget reached');
      await new Promise(resolve => setTimeout(resolve, 900));
      const body = new URLSearchParams({ pageIndex: String(page), recordCountPerPage: '100',
        selectYear: String(year), rptId: '11011', indCd: '0311', selectToc: '0', sortOrdr: 'asc' });
      for (const account of ['3', '6', '9', '10', '13', '11']) body.append('accountGubun', account);
      const started = Date.now();
      let result;
      try {
        const html = await request(dart + 'list.do', { method: 'POST', body,
          headers: { Referer: dart + 'main.do', Accept: 'text/html', 'Accept-Language': 'ko-KR,ko;q=0.9', 'Accept-Encoding': 'gzip, deflate' } });
        result = parseComparisons(html, registry, year);
      } catch (error) {
        // One slow page must not starve all later issuers. Respect provider denials.
        if (page === 1 || Date.now() >= deadline || (error.status && error.status < 500) || error.retryAfterMs != null) throw error;
        console.warn('[kr-reference] OpenDART pending page', page, error.name);
        continue;
      }
      if (page === 1) console.log('[kr-reference] OpenDART first page ms', Date.now() - started);
      if (result.page !== page || result.total < page || result.total > 60) throw Error('unexpected pagination');
      if (page === 1) {
        total = result.total;
        queue = comparisonQueue(total, previous, year, asOf);
        pending.push(...queue.pending);
      } else if (total !== result.total) throw Error('comparison pages changed during collection');
      for (const { symbol, ...statement } of result.records) {
        if (!companies[symbol]) continue;
        const old = companies[symbol].statement;
        if (old && (old.periodEnd > statement.periodEnd || (old.periodEnd === statement.periodEnd && old.receipt > statement.receipt))) continue;
        const sameReport = old?.periodEnd === statement.periodEnd && old.receipt === statement.receipt;
        companies[symbol].statement = { ...(sameReport ? old : {}), ...statement, asOf };
        seen.add(symbol);
      }
      queue.completed.add(page);
    }
    const priorCount = previousRows.filter(row => row.statement).length;
    const checked = Object.values(companies).filter(row => row.statement?.periodEnd === year + '-12-31' &&
      row.statement?.asOf >= queue.started).length;
    complete = queue.completed.size === total && freshDirectory && !retained.length && checked >= Math.max(1, Math.floor(priorCount * 0.9), Math.floor(symbols.size * 0.04));
  } catch (error) {
    console.warn('[kr-reference] OpenDART partial:', error.message, error.cause?.code || error.name, 'matched', seen.size);
  }
  console.log('[kr-reference] KIND', Object.keys(companies).length, 'OpenDART', seen.size, 'FY', year);
  const progress = queue ? (queue.completed.size < total
    ? { year, total, started: queue.started, pages: [...queue.completed] } : undefined) : previous?.progress;
  return { checkedAt: now.toISOString(), complete, companies, ...(progress ? { progress } : {}) };
}

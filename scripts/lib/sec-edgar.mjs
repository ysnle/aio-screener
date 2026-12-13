import { readNumber } from '../../src/domain/shared/number.js';
const PLACEHOLDER_CONTACT = /(?:example\.com|contact@|research@|your[-_.]?email|localhost)/i;
const SEC_FORMS = /^(13F-(?:HR|NT))(?:\/A)?$/;
// v58.71 (pipeline audit): EDGAR files structured Schedules as 'SCHEDULE 13D/G' since 2024-12-18; the old 'SC' prefix alone froze discovery at 2024-12-17.
const OWNERSHIP_FORMS = /^(?:SC|SCHEDULE) 13(?:D|G)(?:\/A)?$/;

export function requireSecUserAgent(env = process.env) {
  const value = String(env.SEC_USER_AGENT || '').trim();
  if (!value || PLACEHOLDER_CONTACT.test(value) || !/@/.test(value)) {
    throw new Error('SEC_USER_AGENT must identify AIO Screener and include a monitored contact email; placeholders are rejected.');
  }
  return value;
}

export function normalizeCik(value) {
  return String(value || '').replace(/\D/g, '').padStart(10, '0');
}

export function archiveBase(cik, accession) {
  return `https://www.sec.gov/Archives/edgar/data/${normalizeCik(cik).replace(/^0+/, '')}/${String(accession).replace(/-/g, '')}`;
}

export function filingIndexUrl(cik, accession) {
  return `${archiveBase(cik, accession)}/${accession}-index.html`;
}

function submissionRows(payload) {
  const recent = payload?.filings?.recent || {};
  const forms = Array.isArray(recent.form) ? recent.form : [];
  return forms.map((form, index) => ({
    form,
    baseForm: String(form).replace(/\/A$/, ''),
    isAmendment: /\/A$/.test(String(form)),
    accession: recent.accessionNumber?.[index] || null,
    filedAt: recent.filingDate?.[index] || null,
    acceptedAt: recent.acceptanceDateTime?.[index] || null,
    periodOfReport: recent.reportDate?.[index] || null,
    primaryDocument: recent.primaryDocument?.[index] || null,
    primaryDocDescription: recent.primaryDocDescription?.[index] || null
  }));
}

export function recentSubmissionRows(payload) {
  return submissionRows(payload).filter((row) => SEC_FORMS.test(String(row.form)) && row.accession && row.periodOfReport);
}

export function recentOwnershipRows(payload) {
  return submissionRows(payload)
    .filter((row) => OWNERSHIP_FORMS.test(String(row.form)) && row.accession && row.filedAt)
    .sort((a, b) => String(b.filedAt).localeCompare(String(a.filedAt)) || String(b.accession).localeCompare(String(a.accession)));
}

function byNewest(a, b) {
  return String(b.periodOfReport).localeCompare(String(a.periodOfReport))
    || String(b.filedAt).localeCompare(String(a.filedAt))
    || String(b.accession).localeCompare(String(a.accession));
}

export function select13fFilings(payload) {
  const rows = recentSubmissionRows(payload).sort(byNewest);
  const latestSubmission = rows[0] || null;
  const holdingsRows = rows.filter((row) => row.baseForm === '13F-HR');
  const latestHoldings = holdingsRows[0] || null;
  const priorHoldings = holdingsRows.find((row) => row.periodOfReport < String(latestHoldings?.periodOfReport || '')) || null;
  // v58.71 (pipeline audit): keyed on the holdings period. A lagging manager's newer-period 13F-NT used to leave the latest
  // holdings amendment composed without its original.
  const latestPeriodSubmissions = latestHoldings
    ? rows.filter((row) => row.periodOfReport === latestHoldings.periodOfReport)
    : [];
  const priorPeriodSubmissions = priorHoldings
    ? rows.filter((row) => row.periodOfReport === priorHoldings.periodOfReport)
    : [];
  return { rows, latestSubmission, latestHoldings, priorHoldings, latestPeriodSubmissions, priorPeriodSubmissions };
}

export function withArchiveUrls(cik, filing) {
  if (!filing) return null;
  const base = archiveBase(cik, filing.accession);
  const primaryDocumentUrl = filing.primaryDocument ? `${base}/${filing.primaryDocument}` : null;
  return {
    ...filing,
    indexUrl: filingIndexUrl(cik, filing.accession),
    primaryDocumentUrl,
    primaryDocumentXml: /\.xml(?:$|\?)/i.test(primaryDocumentUrl || '') ? primaryDocumentUrl : null
  };
}

// Every attempt carries a wall-clock deadline that also covers the body read; a provider that stalls
// after the headers can no longer hold the whole 13F lane until the job timeout.
export function createSecClient({ userAgent = requireSecUserAgent(), minIntervalMs = 125, maxRetries = 3, requestTimeoutMs = 60000, fetchFn = globalThis.fetch } = {}) {
  if (typeof fetchFn !== 'function') throw new Error('fetch is unavailable');
  let lastRequestAt = 0;
  let requestQueue = Promise.resolve();
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function requestNow(url, accept) {
    const delay = Math.max(0, lastRequestAt + minIntervalMs - Date.now());
    if (delay) await wait(delay);
    lastRequestAt = Date.now();
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      // v58.71 (pipeline audit): a dropped connection is retried like a 5xx; a request that hit its own deadline is not
      // (four 60 s waits would hold the lane), so a timeout still fails at once.
      let response;
      try {
        response = await fetchFn(url, {
          headers: {
            'User-Agent': userAgent,
            'Accept-Encoding': 'gzip, deflate',
            Accept: accept
          },
          signal: AbortSignal.timeout(requestTimeoutMs)
        });
      } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || attempt === maxRetries) throw error;
        await wait(500 * (2 ** attempt));
        continue;
      }
      if (response.ok) return response;
      if (![403, 429, 500, 502, 503, 504].includes(response.status) || attempt === maxRetries) {
        throw new Error(`${response.status} ${url}`);
      }
      await wait(500 * (2 ** attempt));
    }
    throw new Error(`SEC request failed: ${url}`);
  }
  function request(url, accept) {
    const pending = requestQueue.then(() => requestNow(url, accept));
    requestQueue = pending.catch(() => {});
    return pending;
  }
  return {
    async json(url) { return (await request(url, 'application/json')).json(); },
    async text(url) { return (await request(url, 'application/xml,text/xml,text/html;q=0.9,*/*;q=0.8')).text(); }
  };
}

export function findInformationTableFiles(directoryIndex, primaryDocument = '') {
  const names = (directoryIndex?.directory?.item || [])
    .map((item) => item?.name)
    .filter(Boolean)
    .filter((name) => /\.xml$/i.test(name))
    .filter((name) => name !== primaryDocument)
    .filter((name) => !/^(?:submission|header|metadata|.*\.xsd)$/i.test(name));
  return [...new Set(names)];
}

function secCoverTagValue(source, name) {
  const qualified = `(?:[A-Za-z_][\\w.-]*:)?${name}`;
  const match = String(source || '').match(new RegExp(`<${qualified}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${qualified}>`, 'i'));
  return match ? String(match[1]).replace(/<[^>]+>/g, '').trim() : null;
}

function checkedHtmlOption(source, labelPattern) {
  const checkbox = `<td[^>]*class=["'][^"']*CheckBox[^"']*["'][^>]*>\\s*(?:<span[^>]*>)?\\s*X\\s*(?:<\\/span>)?\\s*<\\/td>`;
  const label = `<td[^>]*class=["'][^"']*FormText[^"']*["'][^>]*>\\s*${labelPattern}`;
  return new RegExp(`${checkbox}\\s*${label}`, 'i').test(String(source || ''));
}

// The page a reader opens for a filing's information table: the filing index the collector read (it lists the table
// and renders it). The '.html' twin of the table's XML name was a guessed path that SEC does not serve (404).
export function informationTablePageUrl(filing) {
  return filing?.indexUrl || null;
}

// A tag's inner XML as filed (child tags kept), with or without a namespace prefix.
export function xmlTagBlock(xml, name) {
  const qualified = `(?:[A-Za-z_][\\w.-]*:)?${name}`;
  return String(xml ?? '').match(new RegExp(`<${qualified}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${qualified}>`, 'i'))?.[1] ?? null;
}

/** One information-table row's voting authority: Sole, Shared and None are children of votingAuthority (a reader that
 *  stripped child tags from the block first left all three null). */
export function parseVotingAuthority(rowXml = '') {
  const block = xmlTagBlock(rowXml, 'votingAuthority');
  const count = (name) => {
    const inner = block == null ? null : xmlTagBlock(block, name);
    const text = inner == null ? '' : inner.replace(/<[^>]+>/g, '').replace(/[,\s]/g, '');
    const value = text === '' ? null : Number(text);
    return Number.isFinite(value) ? value : null;
  };
  return { votingSole: count('Sole'), votingShared: count('Shared'), votingNone: count('None') };
}

export function parse13fAmendmentMetadata(source = '') {
  const taggedType = secCoverTagValue(source, 'amendmentType');
  const taggedFlag = secCoverTagValue(source, 'isAmendment');
  const taggedNumber = secCoverTagValue(source, 'amendmentNo');
  const restatementChecked = checkedHtmlOption(source, 'is\\s+a\\s+restatement\\.');
  const newHoldingsChecked = checkedHtmlOption(source, 'adds\\s+new\\s+holdings\\s+entries\\.');
  const amendmentChecked = /Check here if Amendment<\/td>\s*<td[^>]*class=["'][^"']*CheckBox[^"']*["'][^>]*>\s*(?:<span[^>]*>)?\s*X/i.test(String(source || ''));
  const amendmentNumberText = String(source || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ');
  const fallbackNumber = amendmentNumberText.match(/Amendment Number:\s*(\d+)/i)?.[1] || null;
  return Object.freeze({
    isAmendment: taggedFlag != null ? String(taggedFlag).toLowerCase() === 'true' : amendmentChecked || restatementChecked || newHoldingsChecked,
    amendmentType: taggedType || (restatementChecked ? 'RESTATEMENT' : newHoldingsChecked ? 'NEW HOLDINGS' : null),
    amendmentNumber: Number(taggedNumber ?? fallbackNumber) || null
  });
}

export function assertNoPlaceholderSecUserAgents(source, label = 'source') {
  if (/research@example\.com|contact@example\.com|AIO Dashboard contact@example\.com/i.test(String(source))) {
    throw new Error(`${label} contains a placeholder SEC User-Agent`);
  }
}

// A 13D/G line with only a form and a date gives no reason to read it. The SEC
// header names the subject company; the cover page states the percent of class. Both are parsed best
// effort — a value that is not found stays null and the screen says so; it is never estimated.
export function parseOwnershipHeader(sgml = '') {
  const text = String(sgml);
  // The .hdr.sgml file uses tag form (<SUBJECT-COMPANY> … <CONFORMED-NAME>, <CIK>); the full .txt
  // submission uses the colon form (SUBJECT COMPANY: … COMPANY CONFORMED NAME:). Read both.
  const subject = (text.split(/<SUBJECT-COMPANY>|SUBJECT COMPANY:/i)[1] || '').split(/<\/SUBJECT-COMPANY>|<FILED-BY>|FILED BY:/i)[0];
  const name = subject.match(/(?:COMPANY CONFORMED NAME:|<CONFORMED-NAME>)[ \t]*([^\r\n<]+)/i)?.[1]?.trim() || null;
  const cik = subject.match(/(?:CENTRAL INDEX KEY:|<CIK>)[ \t]*(\d+)/i)?.[1] || null;
  // The filer (FILED BY): who reported the holding. A manager's submission list also carries filings where the manager
  // is the subject (someone reporting a stake in it), so the row needs the filer to say who holds what.
  const filer = (text.split(/<FILED-BY>|FILED BY:/i)[1] || '').split(/<\/FILED-BY>|<SUBJECT-COMPANY>|SUBJECT COMPANY:/i)[0];
  const filedBy = filer.match(/(?:COMPANY CONFORMED NAME:|<CONFORMED-NAME>)[ \t]*([^\r\n<]+)/i)?.[1]?.trim() || null;
  const filedByCik = filer.match(/(?:CENTRAL INDEX KEY:|<CIK>)[ \t]*(\d+)/i)?.[1] || null;
  return { subjectCompany: name, subjectCik: cik, filedBy, filedByCik };
}

/**
 * Every reporting person's percent of class on a 13D/G cover page, in document order. A group filing lists one cover per
 * person (the parent and each subsidiary); 0 is a real answer (a filing that reports the stake is gone). Values outside
 * 0–100 are not percents of a class and are dropped.
 */
export function parsePercentsOfClass(document = '') {
  const source = String(document);
  const inRange = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
  const xml = [...source.matchAll(/<(?:\w+:)?(?:percentOfClass|classPercent)>\s*([\d.]+)\s*</gi)].map((match) => readNumber(match[1])).filter((value) => value != null && inRange(Number(value))).map(Number);
  if (xml.length) return xml;
  const text = source.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ');
  const out = [];
  const marker = /percent of class represented/gi;
  let hit;
  while ((hit = marker.exec(text))) {
    const match = text.slice(hit.index, hit.index + 400).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    const value = match ? Number(match[1]) : null;
    if (value != null && inRange(value)) out.push(value);
  }
  return out;
}

/** The filing's percent of class: the largest any reporting person states (the group's aggregate), 0 when that is all
 *  it states, null when no cover states one. */
export function parsePercentOfClass(document = '') {
  const values = parsePercentsOfClass(document);
  return values.length ? Math.max(...values) : null;
}

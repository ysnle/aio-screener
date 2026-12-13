// One evidence-publication policy shared by the legacy adapter and native ESM.
import { isoDay, stampDay } from '../../domain/shared/session-date.js';
import { printedValueAgrees, signAgrees, directionAgrees, dayAgrees } from '../../domain/shared/figure-agreement.js';
import { splitAnswerText } from './answer-envelope.js';
import { escapeRegExp } from '../../domain/shared/regexp.js';
export function claimEvidenceId(row) {
  return String(row && (row.evidenceId || row.documentId || row.id) || '').trim();
}

export function claimEvidenceTuple(row) {
  row = row || {};
  return JSON.stringify({
    source: String(row.source || row.publisher || row.canonicalUrl || row.sourceUrl || '').trim(),
    asOf: String(row.asOf || row.publishedAt || row.retrievedAt || '').trim(),
    metric: String(row.metric || row.metricId || '').trim(),
    entity: String(row.entity || row.entityId || row.ticker || row.symbol || '').trim(),
    value: row.value == null ? null : (typeof row.value === 'number' ? row.value : String(row.value).trim()),
    unit: String(row.unit || '').trim(),
    scale: String(row.scale || 'raw').trim()
  });
}

export function evidenceCanPublish(row, nowMs = Date.now()) {
  var status = String(row && (row.status || row.truthStatus) || '').toLowerCase();
  var rights = String(row && row.rights || '').toUpperCase();
  var allowedUse = String(row && row.allowedUse || '').toLowerCase();
  var asOfTime = Date.parse(row && (row.asOf || row.observedAt || row.publishedAt || row.retrievedAt) || '');
  var futureAsOf = Number.isFinite(asOfTime) && asOfTime > nowMs + 60000;
  return !!claimEvidenceId(row) &&
    /^(ok|verified|fresh|live|reference|results_found)$/.test(status) &&
    !/(blocked|missing|stale|mismatch|invalid|refresh_required|unavailable|conflict|contradicted)/.test(status) &&
    !/^(SNIPPET|SUMMARY)$/.test(String(row && row.contentDepth || '')) &&
    rights !== 'BLOCKED' && allowedUse !== 'none' && !futureAsOf;
}

// QA-CHAT-EVAL-CLAUDE-01 (wrong company name for a ticker: "케이던스(CASY)", "팔로알토네트웍스(PATH)"): the ticker in the
// parentheses is what the app's data was read by, so a name written before it that the registry gives to another company
// is replaced by the ticker's own registry name (Korean for a Hangul name, English for a Latin one), or dropped when the
// ticker has none. A name of the same company (a share class listed in its aliases: "알파벳(GOOG)") is left alone.
var NAME_INDEX = new WeakMap();
function registryNameIndex(entries) {
  if (!entries || typeof entries !== 'object') return null;
  if (NAME_INDEX.has(entries)) return NAME_INDEX.get(entries);
  var index = new Map();
  Object.keys(entries).forEach(function(ticker) {
    var entry = entries[ticker] || {};
    [entry.kr, entry.en].concat(Array.isArray(entry.alt) ? entry.alt : []).forEach(function(name) {
      var key = String(name || '').normalize('NFKC').trim().toLowerCase();
      if (key.length < 2 || key === ticker.toLowerCase()) return;
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(ticker.toUpperCase());
    });
  });
  NAME_INDEX.set(entries, index);
  return index;
}
var TICKER_IN_PARENS = /([가-힣]+|[A-Za-z][A-Za-z0-9&.'’ -]*?)(\*\*)?\(\s*([A-Z][A-Z0-9]{0,4}(?:[.-][A-Z]{1,2})?)\s*(\)|\s*[,·]\s*)/g;
export function reconcileTickerNames(text, entries) {
  var index = registryNameIndex(entries);
  if (!index || !index.size) return { text: String(text || ''), replaced: 0 };
  var replaced = 0;
  var sameCompany = function(tickers, ticker) {
    return Array.from(tickers).some(function(other) {
      var alt = (entries[other] && Array.isArray(entries[other].alt) ? entries[other].alt : []).map(function(name) { return String(name).toLowerCase(); });
      return other === ticker || alt.indexOf(ticker.toLowerCase()) >= 0;
    });
  };
  var out = String(text || '').replace(TICKER_IN_PARENS, function(all, written, bold, ticker, closed) {
    var hangul = /^[가-힣]+$/.test(written);
    // The longest trailing run of words that is a registry name ("Palo Alto Networks" in "and Palo Alto Networks").
    var words = written.trim().split(/\s+/);
    var name = null, tickers = null;
    for (var start = 0; start < words.length && !tickers; start += 1) {
      var candidate = words.slice(start).join(' ');
      var found = index.get(candidate.normalize('NFKC').toLowerCase());
      if (found) { name = candidate; tickers = found; }
    }
    if (!tickers || sameCompany(tickers, ticker)) return all;
    var own = entries[ticker] || entries[ticker.replace('-', '.')] || null;
    var replacement = own ? (hangul ? own.kr || own.en : own.en || own.kr) : '';
    replaced += 1;
    var head = written.slice(0, written.lastIndexOf(name));
    var paren = all.slice(all.indexOf('(', head.length + name.length));
    // Without a registry name the ticker stands alone: "케이던스(CASY)" → "CASY", "케이던스(CASY, 12/8)" → "CASY(12/8".
    if (!replacement) return closed ? `${head}${ticker}${bold || ''}` : `${head}${ticker}${bold || ''}(`;
    return `${head}${replacement}${bold || ''}${paren}`;
  });
  return { text: out, replaced: replaced };
}

export function claimSourceUrl(value) {
  try {
    var url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    url.hash = '';
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'oc'].forEach(function(key) { url.searchParams.delete(key); });
    return url.toString().replace(/\/$/, '');
  } catch (_) { return ''; }
}

// P1525 (audit H104 class): a current-sensitive sentence carrying a count or a magnitude must be bound to evidence, not
// slip through because its unit was not on the list. Counts (개/곳/건/명/종목) and Korean magnitudes (조/억/만) are
// covered; 개월/개년 stay out so a period like "3개월" is not read as a current figure.
// The particles 가/도/의 joined the metric list ("VIX가 15.2로" published unbound); a period after
// the number ("금리가 3개월") stays out. v58.77 (pipeline audit AI-02): index levels without a unit ("코스피는 2,450이다") are covered.
// A market instrument whose level is quoted without a unit, optionally with an alias or a per-unit word:
// "달러인덱스(DXY)는 104.2입니다", "WTI는 배럴당 71.4입니다", "10년물은 4.15에 마감했다".
var UNITLESS_MARKET_LEVEL = /(?:10년물|2년물|30년물|국채\s*금리|원\/달러|달러\/원|달러인덱스|\b(?:DXY|WTI)\b|브렌트|유가(?!증권)|금\s*가격|금값|비트코인)(?:\s*\([^)]{1,20}\))?\s*(?:는|은|이|가|도|의|:)?\s*(?:배럴당|온스당)?\s*\d[\d,.]*(?!\s*(?:개월|개년|년|분기|주|일|거래일|세션))/i;
// A decimal or comma-grouped number that is not a period, date or count: "182.3", "1,385.2". It counts only in a
// sentence that also reports an observation ("엔비디아는 어제 182.3에 마감했다").
var OBSERVED_PLAIN_NUMBER = /(?<![\d,.])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+)(?![\d,.]|\s*(?:년|월|일|개월|분기|주|쪽|번|차례|회|명|개|곳|건))/;
// Detection reads a normalised copy: NFKC turns full-width digits and "％" into ASCII, and markdown emphasis and backticks
// are removed so "**VIX** 15.2" reads "VIX 15.2".
function normaliseForDetection(value) {
  return String(value || '').normalize('NFKC').replace(/\*\*|__|[*`]/g, '');
}
// Units and currency codes spelled out: "4.1 퍼센트", "72,000 KRW", "182.3 dollars", "4.15 percent", "KRW 72,000", "USD 182.3".
var SPELLED_UNIT_NUMBER = /\d[\d,.]*\s*(?:퍼센트|\b(?:KRW|USD)\b|\bdollars?\b|\bpercent\b)|\b(?:USD|KRW|US\$)\s*\d/i;
// A frequency is a base rate: "과거 20번 중 15번", "12회 가운데 9회" are figures that need evidence.
var FREQUENCY_CLAIM = /\d[\d,]*\s*(?:번(?![째지호])|회|차례)\s*(?:중|가운데)(?:에서?)?\s*\d[\d,]*\s*(?:번(?![째지호])|회|차례)?/;
export function hasCurrentNumericContent(value) {
  var text = normaliseForDetection(value);
  if (UNITLESS_MARKET_LEVEL.test(text) || SPELLED_UNIT_NUMBER.test(text) || FREQUENCY_CLAIM.test(text) || (OBSERVATION_MARKER.test(text) && OBSERVED_PLAIN_NUMBER.test(text))) return true;
  return /(?:[$₩€]\s*\d[\d,.]*|\d[\d,.]*\s*(?:%|bp|bps|원|달러|USD|배|포인트|pt|지수)|(?:VIX(?:\s*지수)?|PER|PBR|PSR|PEG|ROE|RSI|주가|시세|환율|금리|시가총액|매출|영업이익)\s*(?:는|은|이|가|도|의|:)?\s*\d[\d,.]*(?!\s*(?:개월|개년|년|분기|주|일|거래일|세션))|(?:코스피|KOSPI)(?:\s*200)?\s*(?:지수)?\s*(?:는|은|이|가|도|의|:)?\s*\d[\d,.]*(?!\s*(?:개월|개년|년|분기|주|일|거래일|세션))|(?:코스닥|나스닥|다우|닛케이|니케이|러셀\s*2000|S&P\s*500|KOSDAQ|Nasdaq|Dow|Nikkei)\s*(?:지수)?\s*(?:는|은|이|가|도|의|:)?\s*\d[\d,.]*(?!\s*(?:개월|개년|년|분기|주|일|거래일|세션))|(?:현재|최신|지금|오늘)[^.!?。！？\n]{0,40}?\d[\d,.]*|\d[\d,.]*\s*(?:개(?![월년]|\s*분기)|곳|건|명|종목|조|억|만)|\b(?:19|20)\d{2}-\d{2}-\d{2}(?!\d))/i.test(text);
}

// X02: a period/question mark only ends a sentence when it is not glued to the next
// ASCII token — "14.84", "apnews.com" and "?utm_source" stay whole, so a dropped numeric claim
// leaves no "84, 미 10년물 5." fragment and a kept URL is never re-joined with inserted spaces.
export function splitAnswerSentences(line) {
  var text = String(line || '');
  var pieces = [];
  var start = 0;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    var ends = '。！？'.indexOf(ch) >= 0 || ('.!?'.indexOf(ch) >= 0 && !/[A-Za-z0-9_%\/=&#~+\-０-９Ａ-Ｚａ-ｚ]/.test(text[i + 1] || ''));
    if (!ends) continue;
    while (i + 1 < text.length && '.!?。！？'.indexOf(text[i + 1]) >= 0) i++;
    // An emphasis closer glued to the terminator ("…입니다.**") ends this sentence, not the next one.
    while (i + 1 < text.length && text[i + 1] === '*') i++;
    pieces.push(text.slice(start, i + 1));
    start = i + 1;
  }
  if (start < text.length) pieces.push(text.slice(start));
  return pieces.map(function(piece) { return piece.trim(); }).filter(Boolean);
}

// An inline web citation as the search model writes it: "([investor.nvidia.com](https://…?utm_source=openai))". A piece
// that is nothing but citations belongs to the sentence before it, so a removed sentence takes its sources with it.
var INLINE_LINK = /\[([^\[\]\n]*)\]\((https?:\/\/[^)\s]+)\)/g;
var CITATION_ONLY = /^\(?\s*(?:\[[^\[\]\n]*\]\(https?:\/\/[^)\s]+\)\s*[,;·]?\s*)+\)?[.!?。]*$/;
// Bold that runs across sentences ("**A. B.**") is closed and reopened at each sentence end, so every sentence carries
// whole marker pairs and a withheld one never leaves a lone "**" behind.
function answerSentences(line) {
  var open = false;
  return splitAnswerSentences(line).reduce(function(out, piece) {
    if (out.length && CITATION_ONLY.test(piece)) out[out.length - 1] += ' ' + piece;
    else out.push(piece);
    return out;
  }, []).map(function(piece) {
    var text = open ? '**' + piece : piece;
    open = (text.match(/\*\*/g) || []).length % 2 === 1;
    return open ? text + '**' : text;
  });
}
// The tail of a link whose opening bracket is gone ("…dia.com](https://…))") is never published as text: whole links stay
// (the bubble renders them), the broken tail goes (its source is in the reference list under the answer).
var LINK_TAIL = /[A-Za-z0-9.\-]*\]\(https?:\/\/[^)\s]+\)\)?/g;
var LINK_MASK = /\uE000(\d+)\uE001/g;
function maskLinks(value, links) {
  return String(value || '').replace(INLINE_LINK, function(all) { links.push(all); return '\uE000' + (links.length - 1) + '\uE001'; });
}
function hasLinkTail(value) {
  var masked = maskLinks(value, []);
  LINK_TAIL.lastIndex = 0;
  var found = LINK_TAIL.test(masked);
  LINK_TAIL.lastIndex = 0;
  return found;
}
function stripLinkTails(value) {
  var links = [];
  return maskLinks(value, links).replace(LINK_TAIL, '').replace(/[ \t]+$/gm, '').replace(LINK_MASK, function(all, index) { return links[Number(index)]; });
}
// 2026-11-18 (live 2026-11-18, \uC885\uBAA9 KO): a searched answer also arrives with the span between a word and a whole citation
// missing ("\u202664\uB144 \uC5F0\uC18D \uC5F0\uAC04 \uBC30([sec.gov](\u2026))"). Such a piece ends in its citation, glued to a syllable that ends no
// Korean sentence, with nothing after it on its line. Prose lines only: a list item or a heading may end in a noun.
var TRAILING_CITATIONS = /(?:\s*\(?\s*\[[^\[\]\n]*\]\(https?:\/\/[^)\s]+\)\s*[,;\u00B7]?\s*\)?)+[.!?\u3002]*\s*$/;
var SENTENCE_END_SYLLABLE = /(?:\uB2E4|\uC694|\uC8E0|\uAE4C|\uC74C|\uD568|\uC784|\uB428|\uB2C8\uB2E4|\uB124|\uAD70|\uC624|\uB77C|\uC790|\uC9C0)$/;
var STRUCTURED_LINE = /^\s*(?:[-*+\u2022]\s|\d+[.)]\s|#{1,6}\s|\||>)/;
function gluedUnfinished(piece, isLast, structured) {
  if (!isLast || structured) return false;
  var tail = piece.match(TRAILING_CITATIONS);
  if (!tail || /[.!?\u3002]\s*$/.test(tail[0])) return false;
  var head = piece.slice(0, tail.index);
  if (!/[\uAC00-\uD7A3]$/.test(head) || /\s$/.test(head)) return false;
  // A label line ("\uAE30\uC900 \uC2DC\uAC01: \u2026 \uAC80\uC0C9(\uCD9C\uCC98)") is not a sentence; a cut clause names its subject ("\uD68C\uC0AC\uB294 \u2026").
  if (/[:\uFF1A]/.test(head) || !/[\uAC00-\uD7A3](?:\uC740|\uB294|\uC774|\uAC00)\s/.test(head)) return false;
  var word = head.match(/[\uAC00-\uD7A3]+$/)[0];
  return !SENTENCE_END_SYLLABLE.test(word);
}
// Owner 2026-11-17 (a withheld sentence goes whole; nothing is published cut): the one owner of published units. A
// sentence that carries a gap (a link tail without its opening bracket, or the glued citation above) is withheld whole,
// never trimmed to its head ("\u20262026\uB144 \uC218\uCE58\uB294 \uC5F0\uD658\uC0B0\uC561" was the head of "\u2026\uC5F0\uD658\uC0B0\uC561ov](\u2026))"). After the filters a lead
// line left with no body (a heading, a bold line or a "\u2026:" line with nothing under it) goes too. Table cells are not
// sentences: a tail inside a cell is still taken off the cell. Lines with nothing withheld keep their exact text.
function wholeUnits(value) {
  var broken = 0;
  var lines = String(value || '').split('\n').map(function(line) {
    if (!line.trim()) return line;
    if (/^\s*\|.*\|\s*$/.test(line)) return stripLinkTails(line);
    var structured = STRUCTURED_LINE.test(line);
    var pieces = answerSentences(line);
    var kept = [];
    pieces.forEach(function(piece, index) {
      var glued = !hasLinkTail(piece) && gluedUnfinished(piece, index === pieces.length - 1, structured);
      if (!glued && !hasLinkTail(piece)) { kept.push(piece); return; }
      broken += 1;
      // The gap is in the text, not in the link: a whole citation stays with the sentence before it on the line, so
      // the paragraph keeps the source it was written from.
      if (glued && kept.length) kept[kept.length - 1] += ' ' + piece.match(TRAILING_CITATIONS)[0].trim().replace(/[.!?。]+$/, '');
    });
    if (kept.length === pieces.length) return line.replace(/[ \t]+$/, '');
    if (!kept.length) return null;
    var marker = structured ? (line.match(/^\s*(?:[-*+\u2022]\s+|\d+[.)]\s+|#{1,6}\s+|>\s*)/) || [''])[0] : '';
    var text = kept.join(' ');
    return marker && text.indexOf(marker.trim()) !== 0 ? marker + text : text;
  }).filter(function(line) { return line !== null; });
  var units = dropOrphanLeads(lines);
  var joined = units.join('\n');
  return { text: broken || units.length !== lines.length ? joined.replace(/\n{3,}/g, '\n\n').trim() : joined, broken: broken };
}
var HEADING_LINE = /^\s*(#{1,6})\s+\S/;
// "\uD655\uC778\uD560 \uC810\uC740 \uB2E4\uC74C\uACFC \uAC19\uC2B5\uB2C8\uB2E4." introduces a list as a colon does.
var LEAD_LINE = /^\s*(?:\*\*[^*\n]+\*\*|__[^_\n]+__)\s*[:\uFF1A]?\s*$|[:\uFF1A]\s*$|(?:\uB2E4\uC74C|\uC544\uB798)\uACFC\s*\uAC19(?:\uC2B5\uB2C8\uB2E4|\uB2E4)\.?\s*$/;
// A sentence that only qualifies the one before it ("\uB2E4\uB9CC \uC5F0\uAC04 \uACF5\uC2DC \uC218\uCE58\uB77C \uCD5C\uADFC \uBD84\uAE30 \uC2E4\uC801\uACFC\uB294 \uAD6C\uBD84\uD574\uC57C \uD569\uB2C8\uB2E4.") cannot be
// read once that one is withheld. It opens with a connective or a pointer back and has no digit, no ticker or named
// stock and no subject of its own (a word marked \uC740/\uB294/\uC774/\uAC00 that is not the pointer or a compound particle such as
// \uACFC\uB294/\uC5D0\uB294). Anything with its own subject or figure stays: the rule removes only what has nothing left to stand on.
var QUALIFIER_OPENING = /^(?:\uB2E4\uB9CC|\uB2E8(?=[,\s])|\uADF8\uB7EC\uB098|\uD558\uC9C0\uB9CC|\uBC18\uBA74(?:\uC5D0)?|\uB610\uD55C|\uB530\uB77C\uC11C|\uC774\uB294|\uC774\s*\uC218\uCE58\uB294|\uC774\s*\uAC12\uC740|\uC774\uAC83\uC740)[,\s]*/;
var POINTER_SUBJECT = /^(?:\uC774\uB294|\uC774\s*\uC218\uCE58\uB294|\uC774\s*\uAC12\uC740|\uC774\uAC83\uC740)[,\s]*/;
// A demonstrative that points back (\uC774\uB294, \uC774\uAC83\uC740, \uC774 \uC804\uB9DD\uC740, \uC704 \uC218\uCE58\uB294, \uD574\uB2F9 \uAE30\uC5C5\uC740): whatever subject words follow, the sentence is about the one before
// it ("\uC774\uB294 \uC804\uB9DD\uC774\uC9C0 \uD655\uC815 \uC2E4\uC801\uC740 \uC544\uB2D9\uB2C8\uB2E4." was left alone once its antecedent was withheld).
var POINTER_BACK = /^(?:\uC774\uB294|\uC774\uAC83(?:\uC740|\uC774)|\uC774\s*(?:\uC218\uCE58|\uAC12|\uC22B\uC790|\uC804\uB9DD|\uC608\uC0C1|\uCD94\uC815|\uB0B4\uC6A9)(?:\uC740|\uB294|\uC774|\uAC00)|\uC704\s*(?:\uC218\uCE58|\uAC12|\uB0B4\uC6A9|\uC804\uB9DD)(?:\uC740|\uB294)|\uD574\uB2F9\s+[\uAC00-\uD7A3]{1,8}(?:\uC740|\uB294|\uC774|\uAC00))[,\s]*/;
var COMPOUND_PARTICLE = /(?:\uACFC|\uC640|\uC5D0|\uC5D0\uC11C|\uB85C|\uC73C\uB85C|\uC5D0\uAC8C|\uAE4C\uC9C0|\uBCF4\uB2E4|\uBD80\uD130|\uB9CC|\uB3C4|\uC9C0)(?:\uC740|\uB294|\uC774|\uAC00)$/;
export function qualifiesPrevious(sentence, matchers) {
  var bare = normaliseForDetection(String(sentence || '').replace(CITED_URL, ' ')).replace(/^\s*(?:[-*+\u2022]\s+|\d+[.)]\s+)/, '').trim();
  var pointer = bare.match(POINTER_BACK);
  if (pointer) {
    var tail = bare.slice(pointer[0].length);
    return !(/\d/.test(tail) || /\b[A-Z]{2,5}\b/.test(tail) || (matchers && namedEntities(tail, matchers).length));
  }
  var opening = bare.match(QUALIFIER_OPENING);
  if (!opening) return false;
  var rest = bare.slice(opening[0].length).replace(POINTER_SUBJECT, '');
  if (/\d/.test(rest) || /\b[A-Z]{2,5}\b/.test(rest) || (matchers && namedEntities(rest, matchers).length)) return false;
  return !(rest.match(/[\uAC00-\uD7A3]+(?:\uC740|\uB294|\uC774|\uAC00)(?=[\s,]|$)/g) || []).some(function(word) { return word.length >= 2 && !COMPOUND_PARTICLE.test(word); });
}
// The filters' shared tracker: after a withheld sentence, the qualifier that follows (on its line, or opening the next
// prose line or paragraph) goes too, and so does a qualifier of that one. A heading or a table row ends the chain.
function orphanTracker(matchers) {
  var afterRemoved = false;
  return {
    removed: function() { afterRemoved = true; },
    kept: function() { afterRemoved = false; },
    orphan: function(sentence) { return afterRemoved && qualifiesPrevious(sentence, matchers); },
    after: function() { return afterRemoved; }
  };
}
// QA-CHAT-EVAL-CLAUDE-01 (holes left by a withheld sentence): a sentence that has its own subject stays after its neighbour
// is withheld, but the word that tied it to that neighbour goes ("그런데 발표 뒤 첫 거래일 주가는 2.9% 내렸습니다." opened an
// answer whose first sentence was withheld; "둘째, …" followed a withheld "첫째, …").
var LINKING_OPENER = /^((?:\*\*)?)(?:그런데|그래서|그러나|하지만|다만|또한|따라서|그러므로|즉|반면(?:에)?|게다가|결국|이처럼|이렇게|이와\s*달리|둘째|셋째|넷째|다섯째)\s*,?\s+/;
function withoutLinkingOpener(sentence, keptBefore) {
  var text = String(sentence || '');
  var marker = (text.match(/^\s*(?:[-*+•]\s+|\d+[.)]\s+)/) || [''])[0];
  var body = text.slice(marker.length);
  var opener = body.match(LINKING_OPENER);
  if (!opener) return text;
  // An ordinal stays when its first is still published before it.
  if (/^(?:\*\*)?(?:둘째|셋째|넷째|다섯째)/.test(body) && /첫째/.test(keptBefore || '')) return text;
  return marker + opener[1] + body.slice(opener[0].length);
}
// A list item's first sentence is its head (its label and subject: "- **CRWD**: …", "- **12/9(수) 밤**: AVGO …"). When the
// head is withheld, the item's other sentences ("둘 다 미국 장 마감 후 발표입니다.", "1개월 +10.9%이고 …") lost what they are
// about; one stays only when it names its own subject (a ticker or a subject of the question).
var LIST_MARKER = /^\s*(?:[-*+•]\s+|\d+[.)]\s+)/;
function standsAlone(sentence, matchers) {
  var bare = normaliseForDetection(String(sentence || '').replace(CITED_URL, ' ')).replace(LIST_MARKER, '');
  return /\b[A-Z]{2,5}\b/.test(bare.replace(/\b(?:EPS|PER|PBR|PSR|PEG|ROE|RSI|USD|KRW)\b/g, ' ')) || !!(matchers && namedEntities(bare, matchers).length);
}
function dropOrphanLeads(lines) {
  var out = lines.slice();
  for (var i = out.length - 1; i >= 0; i -= 1) {
    var line = out[i];
    if (line == null || !line.trim()) continue;
    var heading = line.match(HEADING_LINE);
    if (!heading && !LEAD_LINE.test(line)) continue;
    var j = i + 1;
    while (j < out.length && (out[j] == null || !out[j].trim())) j += 1;
    var next = j < out.length ? out[j] : null;
    var nextHeading = next ? next.match(HEADING_LINE) : null;
    var orphan = heading ? (!next || (nextHeading && nextHeading[1].length <= heading[1].length))
      : (!next || !!nextHeading || LEAD_LINE.test(next));
    if (orphan) out.splice(i, 1);
  }
  return out;
}
// A current figure the reader asked to be searched is published when its sentence cites one of this request's web
// sources (plan 044: "a current figure must exist in what the model was given — injected evidence, search citations").
// It is not when the sentence derives the figure itself, or when an AIO figure for the same subject, metric and unit
// says otherwise. Table cells and typed claims never take search figures (AGENTS: search never feeds tables or scores).
// "연환산" names a reported annualised figure ("2026년 연환산 배당 $2.12"), not a derivation of the sentence.
var DERIVED_FIGURE = /(?:계산|(?<!연)환산|합치면|합산|더하면|빼면|나누면|곱하면|평균하면|차이(?:는|가)|격차(?:는|가)|이므로|따라서|즉,?\s)/;
function citationUrlSet(citations) {
  var urls = (Array.isArray(citations) ? citations : []).map(function(item) { return claimSourceUrl(typeof item === 'string' ? item : item && item.url); }).filter(Boolean);
  return urls.length ? new Set(urls) : null;
}
function citesSearchSource(sentence, urls) {
  return !!urls && Array.from(String(sentence || '').matchAll(INLINE_LINK)).some(function(match) { return urls.has(claimSourceUrl(match[2])); });
}
function contradictsReference(text, numbers, entities) {
  if (!Array.isArray(numbers) || !numbers.length) return false;
  var matchers = entityMatchers(entities);
  var named = matchers ? namedEntities(text, matchers) : [];
  return readWrittenFigures(text, { subject: named.length === 1 ? named[0] : null }).some(function(figure) {
    var unit = figureUnit(figure.match);
    if (!figure.want.metric || figureSupported(figure.match, numbers, figure.want)) return false;
    return numbers.some(function(number) { return number.metric === figure.want.metric && number.unit === unit && (number.entity || null) === (figure.want.subject || null); });
  });
}
// Owner 2026-11-17 ("validation should not block"): the citation may sit on another sentence of the same block
// (paragraph, list item); a block with no citation of this request still loses its searched figures.
function searchedSentenceKept(sentence, urls, numbers, entities, block) {
  if (!citesSearchSource(sentence, urls) && !citesSearchSource(block, urls)) return false;
  var text = String(sentence).replace(INLINE_LINK, ' $1 ').replace(CITED_URL, ' ');
  return !DERIVED_FIGURE.test(normaliseForDetection(text)) && !contradictsReference(text, numbers, entities);
}

// 2026-11-18 (live 2026-11-18, "코카콜라의 배당수익률 …"): the yield — the first thing asked — was withheld because its
// sentence computes it ("배당 $2.12를 종가 $99.48로 나누면 약 2.1%"), though both operands were supported. A derived
// figure is published, counted as a 계산값, when every operand is supported and the arithmetic checks out: an operand is
// a figure the same block (paragraph, list item) writes in a sentence citing this request's search source, or one the
// app's material supports (a figure written in the block, or the subject's close for a yield). Only these operations
// count: a ratio or yield (a ÷ b), growth (a ÷ b − 1), a sum and a difference, within the rounding the answer writes.
var DERIVED_METRIC = /배당\s*수익률|시가\s*배당률|수익률|증가율|성장률|상승률|하락률|감소율|비율|비중|합계|합산|총액|차이|격차|\byield\b|\bgrowth\b/i;
function figureOperand(match) {
  var digits = match[3].replace(/,/g, '');
  var size = Number(digits);
  if (!isFinite(size)) return null;
  var amount = figureAmount(match);
  if (amount) return { value: amount.value, unit: amount.currency || 'scaled', places: amount.places, scale: amount.scale };
  var unit = writtenUnit(match[4] || String(match[1] || '').trim());
  if (unit === 'unsupported') return null;
  return { value: /^[-−]$/.test(match[2]) ? -size : size, unit: unit, places: (digits.split('.')[1] || '').length, scale: 1 };
}
function operandsOf(text) {
  return writtenFigures(String(text || '').replace(INLINE_LINK, ' $1 ').replace(CITED_URL, ' ')).map(figureOperand).filter(Boolean);
}
function reconciles(target, pool) {
  var tol = Math.max(0.5 * Math.pow(10, -target.places) * target.scale, Math.abs(target.value) * 0.005) + 1e-9;
  var near = function(x) { return isFinite(x) && Math.abs(Math.abs(x) - Math.abs(target.value)) <= tol; };
  for (var i = 0; i < pool.length; i += 1) {
    for (var j = 0; j < pool.length; j += 1) {
      if (i === j) continue;
      var a = pool[i], b = pool[j];
      if (target.unit === 'percent' && a.unit === b.unit && a.unit !== 'percent' && b.value !== 0
        && (near(a.value / b.value * 100) || near((a.value / b.value - 1) * 100))) return true;
      if (target.unit === 'multiple' && a.unit === b.unit && /^(?:USD|KRW)$/.test(a.unit) && b.value !== 0 && near(a.value / b.value)) return true;
      if (target.unit === a.unit && a.unit === b.unit && (near(a.value + b.value) || near(a.value - b.value))) return true;
    }
  }
  return false;
}
// The subject's close on the latest day the material dates one, as operands.
function latestCloses(numbers, subject) {
  var closes = (Array.isArray(numbers) ? numbers : []).filter(function(number) { return number.entity === subject && number.basis === 'close' && /^(?:USD|KRW)$/.test(number.unit); });
  var dayOf = function(number) { return (number.dates || []).filter(function(day) { return /^\d{4}-/.test(day); }).sort().pop() || ''; };
  var latest = closes.map(dayOf).sort().pop() || '';
  return closes.filter(function(number) { return dayOf(number) === latest; }).slice(0, 4).map(function(number) { return { value: number.value, unit: number.unit, places: 2, scale: 1 }; });
}
function derivedSentenceKept(sentence, numbers, entities, block, urls) {
  var text = String(sentence).replace(INLINE_LINK, ' $1 ').replace(CITED_URL, ' ');
  // Without a derivation word the block's figures are not operands (among dozens of prices some pair always lands on
  // any percent); only a price distance is checked, against the sentence's own prices and the subject's latest close.
  var worded = DERIVED_FIGURE.test(normaliseForDetection(text)) || DERIVED_METRIC.test(normaliseForDetection(text));
  if (contradictsReference(text, numbers, entities)) return false;
  var matchers = entityMatchers(entities);
  var subject = matchers ? soleEntity(text, matchers) : null;
  var supported = function(t) { return Array.isArray(numbers) && numbers.length > 0 && figuresSupported(t, numbers, { entities: entities }); };
  var own = readWrittenFigures(text, { subject: subject });
  if (!own.length) return false;
  var ownCited = citesSearchSource(sentence, urls);
  // The block's other sentences: a cited one gives all its figures, an uncited one only those the material supports.
  var pool = [];
  answerSentences(block).forEach(function(other) {
    if (other === sentence) return;
    var cited = citesSearchSource(other, urls);
    var bare = String(other).replace(INLINE_LINK, ' $1 ').replace(CITED_URL, ' ');
    operandsOf(bare).forEach(function(operand, index) {
      var match = writtenFigures(bare)[index];
      if (cited || (match && supported(match[0]))) pool.push(operand);
    });
  });
  // The subject's close from the material, for a yield or a multiple written against "the price".
  (Array.isArray(numbers) ? numbers : []).forEach(function(number) {
    if (number.metric === 'price' && /^(?:USD|KRW)$/.test(number.unit) && (!subject || !number.entity || number.entity === subject) && pool.length < 40) {
      pool.push({ value: number.value, unit: number.unit, places: 2, scale: 1 });
    }
  });
  var ownOperands = own.map(function(figure) { return figureOperand(figure.match); });
  var closes = subject ? latestCloses(numbers, subject) : [];
  var derived = 0;
  var allGood = own.every(function(figure, index) {
    var operand = ownOperands[index];
    if (!operand) return false;
    var direct = figureSupported(figure.match, numbers || [], figure.want);
    // The sentence's own other figures are operands when the sentence cites a source or the material supports them.
    var local = pool.concat(ownOperands.filter(function(item, k) {
      return k !== index && item && (ownCited || figureSupported(own[k].match, numbers || [], own[k].want));
    }));
    if (direct) return true;
    // A figure the sentence repeats from a cited sibling is that sibling's; the sentence's own citation does not make
    // its own figure an operand of itself ("두 집계처의 차이는 3억 달러입니다 (출처)" still needs the two figures).
    if (pool.some(function(item) { return item.unit === operand.unit && Math.abs(item.value - operand.value) <= 1e-9; })) return true;
    if (worded && reconciles(operand, local)) { derived += 1; return true; }
    // "$33.86까지는 약 4.5%": the distance from one supported price to another, whatever words name it.
    if (operand.unit === 'percent') {
      var prices = ownOperands.filter(function(item, k) { return k !== index && item && /^(?:USD|KRW)$/.test(item.unit) && figureSupported(own[k].match, numbers || [], own[k].want); });
      if (prices.some(function(price) { return prices.concat(closes).some(function(other) { return other !== price && other.unit === price.unit && reconciles(operand, [price, other]); }); })) { derived += 1; return true; }
    }
    return false;
  });
  return allGood && derived > 0;
}

// A probability, likelihood or expected-return figure: "확률은 83%", "56% 확률로", "10% 하락할", "a 70% chance".
var FORECAST_FIGURE_SOURCE = '(?:확률|가능성|승률|기대\\s*수익률?|예상\\s*수익률|probability|likelihood|chance|odds|expected\\s+return)[^\\d.!?。]{0,8}?[+\\-−]?\\d[\\d,.]*\\s*(?:%|퍼센트|percent\\b)'
  + '|[+\\-−]?\\d[\\d,.]*\\s*(?:%|퍼센트|percent\\b)\\s*(?:의\\s*)?(?:가량\\s*|정도\\s*|안팎\\s*|내외\\s*)?(?:확률|가능성|승률|chance|probability|odds|likelihood)'
  + '|[+\\-−]?\\d[\\d,.]*\\s*(?:%|퍼센트)\\s*(?:가량\\s*|정도\\s*|안팎\\s*|내외\\s*|가까이\\s*|더\\s*)?(?:오를|오른다|상승할|상승한다|하락할|하락한다|내릴|내린다|떨어질|떨어진다|반등할|반등한다|빠질|뛸)';
// What a withheld figure sentence was about, for the notice line ("배당수익률 문장 1개는 근거 수치가 없어 뺐습니다").
var WITHHELD_TOPICS = [['확률', new RegExp(FORECAST_FIGURE_SOURCE, 'i')], ['배당수익률', /배당\s*수익률|시가\s*배당률|dividend\s*yield/i], ['Forward PER', /forward\s*per|선행\s*PER/i], ['PER', /\bPER\b|\bP\/E\b|주가\s*수익\s*비율/i],
  ['EPS', /\bEPS\b|주당\s*순?이익/i], ['목표주가', /목표\s*주?가/], ['배당', /배당|dividend/i], ['매출', /매출|revenue/i], ['이익', /영업이익|순이익|이익률|마진/],
  ['금리', /금리|국채|수익률\s*곡선/], ['환율', /환율|원\s*\/\s*달러|달러\s*\/\s*원|USD\s*\/?\s*KRW/i], ['주가', /주가|종가|현재가|시세/]];
export function withheldTopic(sentence) {
  var text = normaliseForDetection(String(sentence || '').replace(INLINE_LINK, ' $1 ').replace(CITED_URL, ' '));
  var hit = WITHHELD_TOPICS.filter(function(pair) { return pair[1].test(text); })[0];
  return hit ? hit[0] : '';
}

// A threshold inside a condition ("VIX가 20을 넘으면", "RSI 70 이상이면 과매수로 본다", "if yields top 5%")
// is a rule, not an observation. Stripping every sentence with a number removed exactly the invalidation levels and
// confirmation signals the answer contract asks for. A sentence is a condition only when it has a conditional
// ending and no marker of a present or past observation; "현재 15인 VIX가 20을 넘으면" still carries a current value.
var CONDITIONAL_MARKER = /(?:[가-힣](?:으면|면|라면|이라면)(?=[\s,.!?)]|$)|(?:경우|때)(?:에는|에|는)?(?=[\s,.!?)]|$)|\s시(?:에는|에)?(?=[\s,.!?)]|$)|이상이면|이하이면|넘어서면|웃돌면|밑돌면|\b(?:if|when|unless|above|below)\b)/i;
// v57.92 (internal audit A02): a threshold noun alone made "VIX는 15.2로 기준선 아래입니다" a condition, so an unverified
// current reading survived. The noun now counts only when the number is the threshold it names ("20을 기준선으로",
// "임계값 70", "무효화 가격 95") — not when a metric's own value sits beside it.
var THRESHOLD_NOUN_RULE = /(?:\d[\d,.]*\s*(?:%|bp|포인트|pt)?\s*(?:을|를|이|가|은|는)?\s*(?:기준선|임계|트리거|무효화|조건)|(?:기준선|임계(?:값|치)?|트리거|무효화\s*(?:선|가격|수준|기준)?|조건)\s*(?:은|는|이|가|:|=|으로|로)?\s*\d)/i;
var NON_CONDITIONAL_MYEON = /(?:반면|측면|전면|국면|이면서|표면|화면|단면|정면|방면|양면|평면|내면|외면|지면|장면)(?=[\s,.!?)]|$)/;
var OBSERVATION_MARKER = /(?:현재|지금|오늘|금일|현시점|방금|최근|어제|전일|전날|지난\s*(?:주|달|분기|해)|이번\s*(?:주|달|분기)|마감|종가|기록(?:했|한|하)|나타냈|보였|올랐|내렸|떨어졌|하락했|상승했|급등|급락|발표된|발표했|as of|currently|today|yesterday|closed at|now)/i;
export function isConditionalNumericSentence(sentence) {
  var text = String(sentence || '');
  if (!CONDITIONAL_MARKER.test(text.replace(NON_CONDITIONAL_MYEON, ' ')) && !THRESHOLD_NOUN_RULE.test(text)) return false;
  if (OBSERVATION_MARKER.test(text)) return false;
  return !/\b(?:19|20)\d{2}-\d{2}-\d{2}\b|\b(?:19|20)\d{2}년\s*\d{1,2}월/.test(text);
}

// A conditional ending does not exempt every number in the sentence: "연준이 25bp를 인하하면 다음 달 S&P 500 상승
// 확률은 83%입니다" would otherwise publish a probability no material supports, while the same figure without "면" is
// withheld. The threshold in the condition clause stays a rule; a probability, likelihood or expected-return figure in the
// consequent ("확률은 83%", "56% 확률로", "10% 하락할", "a 70% chance") is a forecast and needs evidence like a current figure.
// FORECAST_FIGURE_SOURCE is defined above WITHHELD_TOPICS, which names such a sentence 확률.
// Where the condition clause ends: after the last conditional ending ("…하면", "…경우"), or after the comma that closes a
// leading "if/when/unless" clause. "above/below" name a level, not a clause, so they do not end a condition.
var CLAUSE_CONDITION_END = /(?:[가-힣](?:으면|면|라면|이라면)(?=[\s,.!?)]|$)|(?:경우|때)(?:에는|에|는)?(?=[\s,.!?)]|$)|\s시(?:에는|에)?(?=[\s,.!?)]|$)|이상이면|이하이면|넘어서면|웃돌면|밑돌면|\b(?:if|when|unless)\b[^,]*,)/gi;
export function conditionalForecastFigures(sentence) {
  var text = normaliseForDetection(String(sentence || '').replace(CITED_URL, ' '));
  var masked = text.replace(new RegExp(NON_CONDITIONAL_MYEON.source, 'g'), function(word) { return ' '.repeat(word.length); });
  var start = 0;
  var match;
  CLAUSE_CONDITION_END.lastIndex = 0;
  while ((match = CLAUSE_CONDITION_END.exec(masked))) start = match.index + match[0].length;
  return Array.from(text.slice(start).matchAll(new RegExp(FORECAST_FIGURE_SOURCE, 'gi'))).map(function(found) { return found[0]; });
}

// A number about the past or a fixed structure is not a current observation. "2008년 금융위기 때 S&P 500은 약 57%
// 하락했습니다" and "S&P 500은 11개 섹터로 구성됩니다" were stripped from current-sensitive answers as unbound current
// figures, which removed the history and definitions a reader asked for. numericClaimKind names what a numeric sentence
// is; only 'current' must be bound to evidence.
// A calendar year in prose ("2008년", "2020년 3월", "1970년대"); "10년물" and "3년" are not calendar years.
var CALENDAR_YEAR = /(?<!\d)((?:19|20)\d{2})\s*년/g;
// A completed period named without a year: a named crisis, or a trailing span of five years or more ("지난 10년간").
var COMPLETED_PERIOD = /(?:금융\s*위기|닷컴\s*버블|블랙\s*먼데이|대공황|외환\s*위기|오일\s*쇼크|석유\s*파동)\s*(?:때|당시|기간|에)/;
var TRAILING_YEARS = /지난\s*(?:[5-9]|[1-9]\d)\s*년\s*(?:간|동안)/;
var CURRENT_MARKER = /(?:현재|지금|오늘|최근|이번\s*(?:주|달|분기)|올해|금일|현\s*시점|어제|전일|전날|방금|\bas of\b|\bcurrently\b|\btoday\b|\byesterday\b)/i;
var RECENT_DATE_DAYS = 60;
var RECENT_REPORT_WORD = /분기|매출|영업이익|순이익|실적|EPS|가이던스|현금흐름|마진|이익률|배당/i;
function todayMs(today) {
  var ms = today instanceof Date ? today.getTime() : typeof today === 'number' ? today : today ? Date.parse(today) : NaN;
  return Number.isFinite(ms) ? ms : Date.now();
}
// A date within the last 60 days (or ahead of today) reads as current: "2026-11-02", "2026년 10월 30일", "2026년 10월".
function namesRecentDate(text, nowMs) {
  var dates = [];
  var match;
  var iso = /(?<!\d)((?:19|20)\d{2})-(\d{2})-(\d{2})(?!\d)/g;
  while ((match = iso.exec(text))) dates.push(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  var korean = /(?<!\d)((?:19|20)\d{2})\s*년\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g;
  while ((match = korean.exec(text))) dates.push(match[3] ? Date.UTC(+match[1], +match[2] - 1, +match[3]) : Date.UTC(+match[1], +match[2], 0));
  return dates.some(function(time) { return nowMs - time <= RECENT_DATE_DAYS * 86400000; });
}
function isDatedPast(text, nowMs) {
  var year = new Date(nowMs).getUTCFullYear();
  var years = Array.from(text.matchAll(CALENDAR_YEAR)).map(function(match) { return +match[1]; });
  if (years.some(function(value) { return value >= year; })) return false;
  // Last year's company results are the newest reported figures, not history: they stay bound to evidence.
  if (years.some(function(value) { return value === year - 1; }) && RECENT_REPORT_WORD.test(text)) return false;
  var past = years.some(function(value) { return value < year; }) || COMPLETED_PERIOD.test(text) || TRAILING_YEARS.test(text);
  return past && !CURRENT_MARKER.test(text) && !namesRecentDate(text, nowMs);
}
// A definition or structural count: "11개 섹터로 구성됩니다", "연 8회 열립니다", "최대 2,100만 개로 제한됩니다". The count
// is the only number, the verb defines, and nothing is observed. "200일선 위 44개 종목이다" is a reading, not a definition:
// a bare copula counts only beside a defining word.
var FIXED_COUNT_SOURCE = '(?:연\\s*)?\\d[\\d,]*\\s*(?:만\\s*)?(?:개(?![월년])|곳|종목|회|차례|명|가지)';
var FIXED_COUNT = new RegExp(FIXED_COUNT_SOURCE);
var DEFINITIONAL_END = /(?:구성(?:됩니다|된다|돼\s*있습니다|되어\s*있습니다)|이루어(?:집니다|진다|져\s*있습니다)|나뉩니다|나뉜다|제한됩니다|제한된다|정해져\s*있습니다|정해집니다|열립니다|열린다|엽니다|발표됩니다|발표된다|뜻합니다|뜻한다|의미합니다|의미한다)[.!?。]*\s*$/;
var COPULA_END = /(?:입니다|이다)[.!?。]*\s*$/;
var DEFINITIONAL_WORD = /(?:구성|이루어|나뉘|나뉜|제한|정해|정의|뜻|의미)/;
var OBSERVATION_VERB = /(?:올랐|내렸|하락했|상승했|마감|기록했|거래)/;
function isFixedFact(text) {
  if (!FIXED_COUNT.test(text) || OBSERVATION_VERB.test(text) || CURRENT_MARKER.test(text)) return false;
  if (!DEFINITIONAL_END.test(text) && !(COPULA_END.test(text) && DEFINITIONAL_WORD.test(text))) return false;
  return !hasCurrentNumericContent(text.replace(new RegExp(FIXED_COUNT_SOURCE, 'g'), ' '));
}
var CITED_URL = /(?:https?:\/\/|www\.)\S+/gi;
// 'current' | 'dated-past' | 'fixed-fact' | 'forecast' | 'conditional' | 'none', checked in that order after the numeric
// test; 'forecast' is a conditional whose consequent writes a forecast figure (conditionalForecastFigures).
export function numericClaimKind(sentence, { today } = {}) {
  // A date or number inside a cited URL path ("…/2026/10/12/fed-…") is not a current claim of the sentence.
  var bare = String(sentence || '').replace(CITED_URL, ' ');
  if (!hasCurrentNumericContent(bare)) return 'none';
  var text = normaliseForDetection(bare);
  var nowMs = todayMs(today);
  if (isDatedPast(text, nowMs)) return 'dated-past';
  if (isFixedFact(text)) return 'fixed-fact';
  if (isConditionalNumericSentence(bare)) return conditionalForecastFigures(bare).length ? 'forecast' : 'conditional';
  return 'current';
}

function countSentences(value) {
  return String(value || '').split('\n').reduce(function(total, line) {
    if (!line.trim() || /^\s*\|[\s\-:|]+\|\s*$/.test(line)) return total;
    return total + (/^\s*\|.*\|\s*$/.test(line) ? 1 : splitAnswerSentences(line).length);
  }, 0);
}

// Supported numbers: the numeric values of the publishable evidence rows the model was given, each with its unit.
// Search results reach this module only as document rows without a numeric value, so they add nothing here.
// A price per unit is written in its quote currency ("1,346.13원", "71.4달러"); a quote row's unit "currency" is the
// row's own currency field.
var ROW_UNITS = { USD: 'USD', KRW: 'KRW', KRW_PER_USD: 'KRW', USD_PER_BARREL: 'USD', USD_PER_OUNCE: 'USD', PERCENT: 'percent', '%': 'percent', PCT: 'percent', PP: 'pp', '%P': 'pp', BP: 'bp', BPS: 'bp', X: 'multiple', MULTIPLE: 'multiple', '배': 'multiple', INDEX: 'point', POINT: 'point', POINTS: 'point', PT: 'point', TIMES: 'times' };
function rowUnit(row) {
  var unit = String(row && row.unit || '').trim().toUpperCase();
  var currency = String(row && row.currency || '').trim().toUpperCase();
  return ROW_UNITS[unit] || (unit === 'CURRENCY' && /^(?:USD|KRW)$/.test(currency) ? currency : '');
}
// A quote row's reader label: a KRX listing by its Korean name, any other by its ticker, then the price basis.
function quoteLabel(row, entities) {
  if (!row || row.metric !== 'price' || !/^(?:close|intraday)$/.test(String(row.basis || ''))) return '';
  var id = String(row.entity || row.ticker || row.symbol || '').trim().toUpperCase();
  if (!id) return '';
  var entity = (Array.isArray(entities) ? entities : []).filter(function(item) { return String(item && item.id || '').toUpperCase() === id; })[0];
  var korean = /^\d{6}\./.test(id) && entity ? (entity.names || []).filter(function(name) { return /[가-힣]/.test(String(name || '')); })[0] : null;
  return `${korean || id} ${row.basis === 'close' ? '종가' : '현재가'}`;
}
// With the question's entities, a row's figure belongs to the entity its ticker/entity field names when that is one of
// them; a row about anything else (an index, a rate) supports every subject.
export function supportedNumbersFromEvidence(rows, nowMs = Date.now(), { entities } = {}) {
  var ids = entityIds(entities);
  var numbers = (Array.isArray(rows) ? rows : []).filter(function(row) {
    return evidenceCanPublish(row, nowMs) && typeof row.value === 'number' && isFinite(row.value) && String(row.scale || 'raw') === 'raw';
  }).map(function(row) {
    var number = { value: row.value, unit: rowUnit(row) };
    // What the row says about its figure (see readWrittenFigures): its metric, basis, direction and day.
    var metricText = String(row.metric || row.metricId || '');
    var metric = figureMetric(metricText + ' ' + String(row.label || ''), number.unit);
    if (metric) number.metric = metric;
    var status = String(row.status || row.truthStatus || '').toLowerCase();
    var basis = row.source === 'close-basis' || /^close\b/i.test(metricText) ? 'close' : status === 'live' ? 'intraday' : null;
    if (basis) number.basis = basis;
    if (CHANGE_METRIC.test(metricText)) number.moves = true;
    var day = dayOf(row.asOf || row.observedAt);
    if (day) number.dates = [day];
    if (ids) {
      var own = String(row.entity || row.entityId || row.ticker || row.symbol || '').trim().toUpperCase();
      // A company row about a listing the question does not name supports no subject: left as common evidence its figure
      // would stand for any subject. An index, rate, currency or coin row (^, =X, =F, -USD) still supports every one.
      var listing = String(row.ticker || row.symbol || '').trim().toUpperCase();
      if (listing && ids.indexOf(own) < 0 && ids.indexOf(listing) < 0 && !/^\^|=|-USD$/.test(listing)) return null;
      number.entity = ids.indexOf(own) >= 0 ? own : null;
    }
    return number;
  }).filter(Boolean);
  return numbers.length ? numbers : null;
}

// The subjects of a question: [{ id, names: [...] }] (a ticker and its registry names). A Latin name matches as a whole
// word (one of three letters or fewer only in capitals, so "ON" or "ALL" is not read in English prose); a Hangul name
// matches inside a word ("엔비디아는"). Longer names are matched first and blanked, so a short name inside a longer one
// does not count twice.
// The subjects as { id, names }: a bare ticker takes its names from the ticker registry entries ({ en, kr, alt }), leaving
// out a name that is itself another registry ticker ('ms' on MSFT is Morgan Stanley's symbol).
export function answerEntities(list, entries) {
  var registry = entries && typeof entries === 'object' ? entries : {};
  return (Array.isArray(list) ? list : []).map(function(item) {
    if (item && typeof item === 'object') return item;
    var id = String(item || '').trim().toUpperCase();
    var entry = registry[id] || {};
    return { id: id, names: [entry.en, entry.kr].concat(Array.isArray(entry.alt) ? entry.alt : []).filter(function(name) {
      var upper = String(name || '').toUpperCase();
      return !!name && (upper === id || !registry[upper]);
    }) };
  }).filter(function(entity) { return !!String(entity.id || '').trim(); });
}
function entityIds(entities) {
  if (!Array.isArray(entities)) return null;
  var ids = answerEntities(entities).map(function(entity) { return String(entity.id).trim().toUpperCase(); });
  return ids.length ? ids : null;
}
function entityMatchers(entities) {
  if (!entityIds(entities)) return null;
  var matchers = [];
  answerEntities(entities).forEach(function(entity) {
    var id = String(entity && entity.id || '').trim().toUpperCase();
    if (!id) return;
    var names = [id].concat(Array.isArray(entity.names) ? entity.names : []);
    Array.from(new Set(names.map(function(name) { return String(name || '').normalize('NFKC').trim(); }))).forEach(function(name) {
      if (name.length < 2 || /^_/.test(name)) return;
      var pattern;
      if (/[가-힣]/.test(name)) pattern = new RegExp('()(' + escapeRegExp(name) + ')', 'g');
      else if (name.length <= 3) pattern = new RegExp('(^|[^A-Za-z0-9])(' + escapeRegExp(name.toUpperCase()) + ')(?=$|[^A-Za-z0-9])', 'g');
      else pattern = new RegExp('(^|[^A-Za-z0-9])(' + escapeRegExp(name) + ')(?=$|[^A-Za-z0-9])', 'gi');
      matchers.push({ id: id, length: name.length, pattern: pattern });
    });
  });
  return matchers.sort(function(a, b) { return b.length - a.length; });
}
function namedEntities(text, matchers) {
  var found = [];
  var rest = normaliseForDetection(text);
  matchers.forEach(function(matcher) {
    matcher.pattern.lastIndex = 0;
    if (!matcher.pattern.test(rest)) return;
    if (found.indexOf(matcher.id) < 0) found.push(matcher.id);
    matcher.pattern.lastIndex = 0;
    rest = rest.replace(matcher.pattern, function(all, before, name) { return before + ' '.repeat(name.length); });
  });
  return found;
}
function soleEntity(text, matchers) {
  var found = namedEntities(text, matchers);
  return found.length === 1 ? found[0] : null;
}

// The reference text cut into pieces that each belong to one subject or to none (null):
// - a quarantined data block ("item[0] … data=\"…\"") is read as the text it quotes, and its pieces never run past it;
// - a section opens at a line starting with a run of ━ and runs to the next one; when its first lines name exactly one
//   subject, the whole section (blank lines included) is that subject's;
// - outside such a section, a top-level "• X …" bullet naming exactly one subject opens a section that runs to the next
//   such bullet, a ━ line or a blank line;
// - anything else is cut at blank lines: a block naming exactly one subject is that subject's, otherwise each line
//   naming exactly one subject is its, and the rest belongs to none.
var QUARANTINED_ITEM = /^item\[\d+\][^\n]*? data=("(?:\\.|[^"\\])*")[ \t]*$/gm;
var SECTION_RULE = /^\s*━{2,}/;
var SECTION_HEAD_LINES = 3;
// Material that declares itself reference-only (the knowledge block, src/ai/retrieval/knowledge.js: "currentClaimsAllowed
// =false", educational definitions and worked examples) supports no current figure: a quoted item or a paragraph that
// carries the marker is left out of the supporting figures.
var REFERENCE_ONLY = /currentClaimsAllowed\s*=\s*false/;
function currentMaterial(text) {
  return REFERENCE_ONLY.test(text) ? text.split(/\n[ \t]*\n/).filter(function(part) { return !REFERENCE_ONLY.test(part); }).join('\n\n') : text;
}
function referenceRegions(text) {
  var regions = [];
  var start = 0;
  var match;
  QUARANTINED_ITEM.lastIndex = 0;
  while ((match = QUARANTINED_ITEM.exec(text))) {
    var decoded = null;
    try { decoded = JSON.parse(match[1]); } catch (_) { decoded = null; }
    if (typeof decoded !== 'string') continue;
    regions.push(currentMaterial(text.slice(start, match.index)));
    regions.push(REFERENCE_ONLY.test(decoded) ? '' : decoded);
    start = match.index + match[0].length;
  }
  regions.push(currentMaterial(text.slice(start)));
  return regions;
}
function blockPieces(lines, matchers, pieces) {
  var blocks = [[]];
  lines.forEach(function(line) {
    if (!line.trim()) { if (blocks[blocks.length - 1].length) blocks.push([]); return; }
    blocks[blocks.length - 1].push(line);
  });
  blocks.forEach(function(block) {
    if (!block.length) return;
    var owner = soleEntity(block.join('\n'), matchers);
    if (owner) { pieces.push({ text: block.join('\n'), entity: owner }); return; }
    block.forEach(function(line) { pieces.push({ text: line, entity: soleEntity(line, matchers) }); });
  });
}
function referencePieces(text, matchers) {
  var pieces = [];
  referenceRegions(String(text || '')).forEach(function(region) {
    var sections = [{ kind: null, lines: [] }];
    region.split('\n').forEach(function(line) {
      var current = sections[sections.length - 1];
      var bulletOwner = current.kind !== 'rule' && /^•/.test(line) ? soleEntity(line, matchers) : null;
      if (SECTION_RULE.test(line)) sections.push({ kind: 'rule', lines: [line] });
      else if (bulletOwner) sections.push({ kind: 'bullet', entity: bulletOwner, lines: [line] });
      else if (current.kind === 'bullet' && !line.trim()) sections.push({ kind: null, lines: [line] });
      else current.lines.push(line);
    });
    sections.forEach(function(section) {
      var owner = section.kind === 'bullet' ? section.entity
        : section.kind === 'rule' ? soleEntity(section.lines.filter(function(line) { return line.replace(/━/g, '').trim(); }).slice(0, SECTION_HEAD_LINES).join('\n'), matchers)
        : null;
      if (!owner) { blockPieces(section.lines, matchers, pieces); return; }
      // Inside a subject's section a line that names exactly one other subject carries that subject's figures: text
      // appended after the last section (a tool result about another company) must not inherit the section's owner.
      var own = [];
      section.lines.forEach(function(line) {
        var named = soleEntity(line, matchers);
        if (named && named !== owner) pieces.push({ text: line, entity: named });
        else own.push(line);
      });
      pieces.push({ text: own.join('\n'), entity: owner });
    });
  });
  return pieces;
}
// What is not a figure of the sentence: a link, a date or clock time, a window length that names a measure ("20거래일",
// "52주", "10년물", "3개월"; "3거래일 연속" is a count and stays), an index name ("S&P 500", "나스닥 100"), a code
// with digits ("US10Y", "H100", "2s10s"; "USD182.3" and "KRW72000" are amounts), a KRX listing code after its name
// ("삼성전자(005930)"), an indicator's parameters ("RSI(14)", "MACD(12,26,9)") and a month/day ("11/12 종가").
var NOT_A_FIGURE = /(?:https?:\/\/|www\.)\S+|(?<=\b[A-Za-z]{2,}\s?)\(\s*\d{1,3}(?:\s*,\s*\d{1,3})*\s*\)|(?<=[가-힣A-Za-z]\s?)\(\s*\d{6}(?:\.K[SQ])?\s*\)|(?<![\d/.,])(?:1[0-2]|0?[1-9])\/(?:3[01]|[12]\d|0?[1-9])(?![\d/.,])|(?<!\d)(?:19|20)\d{2}\s*(?:[-./]|년)\s*(?:1[0-2]|0?[1-9])(?!\d)(?:\s*(?:[-./]|월)\s*\d{1,2}\s*일?)?(?!\d)|(?<!\d)\d{1,2}\s*월\s*\d{1,2}\s*일|(?<!\d)(?:19|20)\d{2}\s*년(?:대)?|(?<!\d)\d{1,2}:\d{2}(?!\d)|(?:S&P|나스닥|러셀|코스피|코스닥|\b(?:Nasdaq|NASDAQ|Russell|KOSPI|KOSDAQ)\b)\s*(?:500|100|2000|200|150)(?![\d,.])|(?<![\d.,])\d+\s*(?:개월|개년|개\s*분기|년물|년간|년|분기|주(?![가식당요])|거래일|일선|일(?![부반정본간]))(?!\s*(?:연속|째|만에))|(?<![A-Za-z])(?!\b(?:USD|KRW|US)\d[\d,.]*(?![\d,.A-Za-z]))[A-Za-z]+\d[\dA-Za-z]*|\d+s\d+s|\d+-\b(?:year|month|week|day)\b/g;
var WRITTEN_FIGURE = /(\$|₩|\b(?:USD|KRW|US\$)\s*)?([+\-−]?)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?<![A-Za-z])(%p(?![A-Za-z])|(?:%|퍼센트)\s*포인트|%|퍼센트|percent\b|bps?\b|배|달러|dollars?\b|USD\b|원|KRW\b|포인트|pt\b|조|억|만|개|곳|건|명|종목|회(?![계사복전수차의담])|번(?![째지호])|차례|(?<=\d)x(?![A-Za-z0-9]))?/gi;
// "41.2x" (an x glued to the digits) is a multiple, as "41.2배" is. "0.5%p" is a difference in percentage points, not a
// 0.5% level, so a percent row does not support it.
var WRITTEN_UNITS = [[/^(?:%p|(?:%|퍼센트)\s*포인트)$/i, 'pp'], [/^(?:%|퍼센트|percent)$/i, 'percent'], [/^bps?$/i, 'bp'], [/^(?:배|x)$/i, 'multiple'], [/^(?:\$|달러|dollars?|USD|US\$)$/i, 'USD'], [/^(?:₩|원|KRW)$/i, 'KRW'], [/^(?:포인트|pt)$/i, 'point'], [/^(?:회|번|차례)$/, 'times'],
  // A count ("61개", "503종목", "6건") is the integer the material wrote, bare ("범위 503") or with a count word.
  [/^(?:개|곳|건|명|종목)$/, 'count'],
  // A magnitude word alone is read by figureAmount (an amount in base units); these names only mark it.
  [/^조$/, 'jo'], [/^억$/, 'eok'], [/^만$/, 'man']];
function writtenUnit(word) {
  if (!word) return '';
  var hit = WRITTEN_UNITS.filter(function(pair) { return pair[0].test(word); })[0];
  return hit ? hit[1] : 'unsupported';
}
// QA-CHAT-EVAL-CLAUDE-01 (2026-12-06 eval: sourced sentences deleted): an amount is one figure however its magnitude is
// written. The material prints "$107.6 billion", "$121.4B" or "1,158억 달러"; the answer restates it as "1,076억 달러" or
// "$107.6B". Before, "억" was its own unit, so a restated amount never matched, and "$121.4B" was read as 121.4 dollars.
// The amount is the number times its magnitude (조·억·만, or B/bn/billion, M/mn/million, T/tn/trillion right after the
// digits) with the currency its sign or word names ('' when none).
var ENGLISH_SCALE = /^\s?(?<![A-Za-z])(?:(T|tn|trillion)|(B|bn|billion)|(M|mn|million))(?![A-Za-z])/;
var KOREAN_SCALE = { '조': 1e12, '억': 1e8, '만': 1e4 };
function figureAmount(match) {
  var tail = typeof match.input === 'string' ? match.input.slice(match.index + match[0].length) : '';
  var word = match[4] || '';
  var scale = KOREAN_SCALE[word] || 0;
  if (!scale && !word) {
    var english = tail.match(ENGLISH_SCALE);
    if (english) { scale = english[1] ? 1e12 : english[2] ? 1e9 : 1e6; tail = tail.slice(english[0].length); }
  }
  if (!scale) return null;
  var sign = String(match[1] || '').trim();
  var currency = /^(?:\$|US\$|USD)$/i.test(sign) ? 'USD' : /^(?:₩|KRW)$/i.test(sign) ? 'KRW' : '';
  if (!currency) {
    var named = tail.match(/^\s*(?<![A-Za-z])(달러|dollars?\b|USD\b|원|KRW\b)/i);
    if (named) currency = /^(?:원|KRW)$/i.test(named[1]) ? 'KRW' : 'USD';
  }
  var digits = match[3].replace(/,/g, '');
  var size = Number(digits);
  if (!isFinite(size)) return null;
  return { value: (/^[-−]$/.test(match[2]) ? -size : size) * scale, size: size, places: (digits.split('.')[1] || '').length, scale: scale, currency: currency };
}
// The unit a figure is compared in: an amount's currency ('amount' when it names none), else its written unit.
function figureUnit(match) {
  var amount = figureAmount(match);
  return amount ? (amount.currency || 'amount') : writtenUnit(match[4] || String(match[1] || '').trim());
}
// A written amount against a supporting figure: the same currency when both name one, the same sign, and the material's
// value rounded to the answer's printed precision ("1,076억" for $107.6 billion; never "$115.23B" for 1,152억).
function amountAgrees(amount, number) {
  if (!number || !isFinite(number.value)) return false;
  var money = number.unit === 'USD' || number.unit === 'KRW';
  if (!(number.scaled === true || number.unit === 'amount' || (money && Math.abs(number.value) >= amount.scale))) return false;
  if (amount.currency && money && number.unit !== amount.currency) return false;
  if (amount.value < 0 && number.value > 0 && number.signed !== false) return false;
  var tolerance = 0.5 * Math.pow(10, -amount.places) * amount.scale * (1 + 1e-9);
  return Math.abs(Math.abs(number.value) - amount.size * amount.scale) <= tolerance;
}

// What a figure is about, read from the words beside it, on both sides of the check (the material the model was given
// and the answer): the metric named closest before it, the price basis (a close or an intraday quote), the direction
// its sentence gives it, and the dates of its material line. A written figure and a supporting one must agree on every
// part both name; a part only one side names does not decide, so grounded prose that leaves a word out is kept.
// The external audit of 2026-11-14 found one boundary in four shapes: a close certifying an "intraday" claim, an RSI
// moved to the other column of a table, a falling figure written as a rise, and a figure from an educational example
// reading as a current one. Each is a figure matched on its value alone.
var METRIC_WORDS = [['ev_ebitda', /EV\s*\/\s*EBITDA/gi], ['peg', /\bPEG\b/gi], ['per', /\bPER\b|\bP\/E\b|주가\s*수익\s*비율/gi],
  ['pbr', /\bPBR\b|\bP\/B\b/gi], ['psr', /\bPSR\b|\bP\/S\b/gi], ['roe', /\bROE\b/gi], ['rsi', /\bRSI\b/gi],
  ['target', /목표\s*주?가|\btarget\b/gi], ['price', /주가|종가|현재가|가격|시세|\bprice\b|\bclose\b/gi]];
// A price word names a metric only for a money figure: "주가 추이 · 5거래일 -8.5%" is a change, not a price.
var MONEY_METRICS = { target: true, price: true };
var MULTIPLE_METRICS = { per: true, pbr: true, psr: true, peg: true, ev_ebitda: true };
function lastWord(pairs, text) {
  var best = null, bestEnd = -1;
  pairs.forEach(function(pair) {
    pair[1].lastIndex = 0;
    var match;
    while ((match = pair[1].exec(text))) { if (match.index + match[0].length > bestEnd) { bestEnd = match.index + match[0].length; best = pair[0]; } }
  });
  return best;
}
function firstWord(pairs, text) {
  var best = null, bestAt = Infinity;
  pairs.forEach(function(pair) {
    pair[1].lastIndex = 0;
    var match = pair[1].exec(text);
    if (match && match.index < bestAt) { bestAt = match.index; best = pair[0]; }
  });
  return best;
}
export function figureMetric(context, unit) {
  var metric = lastWord(METRIC_WORDS, String(context || ''));
  return metric && MONEY_METRICS[metric] && unit !== 'USD' && unit !== 'KRW' ? null : metric;
}
var BASIS_WORDS = [['intraday', /장중|실시간|현재가|intraday|real[- ]?time|\blive\b/gi], ['close', /종가|마감|\bclosed?\b/gi]];
var DIRECTION_WORDS = [[1, /올랐|오른|올라|오르|상승|급등|반등|뛰었|뛴|높아|높습|높은|늘었|늘어|증가|웃돌|\b(?:up|rose|gained|higher)\b/gi],
  [-1, /내렸|내린|내려|내리|하락|급락|떨어|밀렸|빠졌|빠진|낮아|낮습|낮은|줄었|줄어|감소|밑돌|\b(?:down|fell|dropped|lower)\b/gi]];
// A typed row whose metric is a change ("change.pct") carries a direction; a level ("price", "close.us10y") does not.
var CHANGE_METRIC = /change|return|(?<![A-Za-z])(?:chg|delta|diff|gap)(?![A-Za-z])/i;
// The days a material line names: "2026-11-12", "2026년 11월 12일", and a month/day without a year ("11/12", "11월 12일").
function lineDates(line) {
  var days = [];
  var add = function(year, month, day) { days.push((year ? year : '-') + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0')); };
  var match;
  var iso = /(?<!\d)((?:19|20)\d{2})-(\d{2})-(\d{2})(?!\d)/g;
  while ((match = iso.exec(line))) add(match[1], match[2], match[3]);
  var korean = /(?:(?<!\d)((?:19|20)\d{2})\s*년\s*)?(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
  while ((match = korean.exec(line))) add(match[1], match[2], match[3]);
  var short = /(?<![\d/.,])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?![\d/.,])/g;
  while ((match = short.exec(line))) add(null, match[1], match[2]);
  return Array.from(new Set(days));
}
function dayOf(value) {
  var text = String(value || '').trim();
  var day = stampDay(text);
  if (day) return day;
  var ms = Date.parse(text);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}
// A supporting figure against what the written one says about itself (`want`: subject, metric, basis, direction, day).
function contextAgrees(number, want) {
  if (!want) return true;
  if (want.subject && number.entity && number.entity !== want.subject) return false;
  if (want.metric && number.metric && number.metric !== want.metric) return false;
  if (want.basis && number.basis && number.basis !== want.basis) return false;
  if (number.moves === true && !directionAgrees(want.direction, number.value)) return false;
  if (want.day && Array.isArray(number.dates) && number.dates.length && !number.dates.some(function(day) { return dayAgrees(day, want.day); })) return false;
  return true;
}
// The written figures of a text, each with what its own words say about it. `frame` adds what a table row and column
// say (subject, and a label text read for the metric and the basis when the cell itself names neither).
function readWrittenFigures(text, frame) {
  frame = frame || {};
  var bare = normaliseForDetection(text).replace(NOT_A_FIGURE, ' ');
  var matches = Array.from(bare.matchAll(WRITTEN_FIGURE));
  return matches.map(function(match, index) {
    var unit = writtenUnit(match[4] || String(match[1] || '').trim());
    var before = bare.slice(index ? matches[index - 1].index + matches[index - 1][0].length : 0, match.index);
    var after = bare.slice(match.index + match[0].length, index + 1 < matches.length ? matches[index + 1].index : bare.length);
    return { match: match, want: {
      subject: frame.subject || null,
      metric: figureMetric(before, unit) || (frame.label ? figureMetric(frame.label, unit) : null),
      basis: lastWord(BASIS_WORDS, bare.slice(0, match.index)) || (frame.label ? lastWord(BASIS_WORDS, frame.label) : null),
      direction: firstWord(DIRECTION_WORDS, after)
    } };
  });
}
// True when the text writes at least one figure and every figure equals a supported number in a printed form
// (180.25 → "180.25", "180.3", "180"), with the sign it writes and a unit that agrees. An integer under 100 must be
// written with a unit that agrees with its row's unit: a bare "5" is not supported by every row. A count or a
// 조/억/만 magnitude is never supported this way.
// The same for the reference material the model was given as text (the injected data blocks of the prompt): every
// figure written there, with its sign and unit. A figure the answer repeats from that material is supported; one that
// appears nowhere in it is not. Capped so a very long prompt cannot make each sentence check slow.
var REFERENCE_FIGURE_LIMIT = 6000;
// The part of a system prompt that is reference material: everything before the instruction tail, without the blocks
// that quote another day's conversation (their figures were true then, not now).
var REFERENCE_TAIL = '\n\n[AIO EXTERNAL EVIDENCE CONTRACT]';
var OTHER_DAY_BLOCK = /\n\n【(?:이전 대화에서|사용자가 알려준 것)】[\s\S]*?(?=\n\n[【\[]|$)/g;
export function answerReferenceText(systemPrompt) {
  var text = String(systemPrompt || '');
  var tailAt = text.lastIndexOf(REFERENCE_TAIL);
  return (tailAt >= 0 ? text.slice(0, tailAt) : text).replace(OTHER_DAY_BLOCK, '');
}
// With `entities`, each figure also carries the subject it was given for (`entity`: an id, or null for material about no
// single subject: macro lines, rows naming several tickers, generic data). Without them the rows are as before.
export function supportedNumbersFromText(text, { entities } = {}) {
  var matchers = entityMatchers(entities);
  var pieces = matchers ? referencePieces(text, matchers) : referenceRegions(String(text || '')).map(function(region) { return { text: region, entity: undefined }; });
  var numbers = [];
  var seen = new Set();
  // Each figure also carries what its line says about it (readWrittenFigures): the metric named before it, its basis
  // (a basis word before it, else the first one after it on the line: "166.19달러 (2026-11-12 종가)") and the line's days.
  for (var piece of pieces) {
    for (var line of normaliseForDetection(piece.text).split('\n')) {
      var bare = line.replace(NOT_A_FIGURE, ' ');
      var dates = lineDates(line);
      var matches = Array.from(bare.matchAll(WRITTEN_FIGURE));
      for (var index = 0; index < matches.length; index += 1) {
        var match = matches[index];
        var amount = figureAmount(match);
        var unit = figureUnit(match);
        if (unit === 'unsupported') continue;
        var size = Number(match[3].replace(/,/g, ''));
        if (!isFinite(size)) continue;
        var value = amount ? amount.value : /^[-−]$/.test(match[2]) ? -size : size;
        var metric = figureMetric(bare.slice(index ? matches[index - 1].index + matches[index - 1][0].length : 0, match.index), unit);
        var basis = lastWord(BASIS_WORDS, bare.slice(0, match.index)) || firstWord(BASIS_WORDS, bare.slice(match.index + match[0].length));
        var key = [value, unit, matchers ? piece.entity : '', metric, basis, dates.join(',')].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        var number = { value: value, unit: unit, signed: match[2] !== '' };
        if (amount) number.scaled = true;
        if (match[2] !== '') number.moves = true;
        if (metric) number.metric = metric;
        if (basis) number.basis = basis;
        if (dates.length) number.dates = dates;
        if (matchers) number.entity = piece.entity;
        numbers.push(number);
        if (numbers.length >= REFERENCE_FIGURE_LIMIT) break;
      }
      if (numbers.length >= REFERENCE_FIGURE_LIMIT) break;
    }
    if (numbers.length >= REFERENCE_FIGURE_LIMIT) break;
  }
  return numbers.length ? numbers : null;
}
function supportedNumbers(rows, referenceText, nowMs, entities) {
  var all = (supportedNumbersFromEvidence(rows, nowMs, { entities: entities }) || []).concat(supportedNumbersFromText(referenceText, { entities: entities }) || []);
  return all.length ? all : null;
}
// One written figure against the supported numbers; `want` (readWrittenFigures) limits them to the figures that agree
// with what the answer's words say about it: its subject (or a subject-free figure), metric, basis and direction.
function figureSupported(match, numbers, want) {
  var amount = figureAmount(match);
  if (amount) return numbers.some(function(number) { return contextAgrees(number, want) && amountAgrees(amount, number); });
  var unit = writtenUnit(match[4] || String(match[1] || '').trim());
  if (unit === 'unsupported') return false;
  // A count is the same integer the material wrote as a count or bare ("범위 503", "61/503").
  if (unit === 'count') {
    var count = Number(match[3].replace(/,/g, ''));
    return Number.isInteger(count) && numbers.some(function(number) { return (number.unit === 'count' || number.unit === '') && number.scaled !== true && Math.abs(number.value) === count && contextAgrees(number, want); });
  }
  var digits = match[3].replace(/,/g, '');
  var places = (digits.split('.')[1] || '').length;
  var written = Number(digits);
  if (/^\d$/.test(digits) && !unit) return false; // a bare single digit is supported by nothing
  // A bare two-digit integer ("RSI 58") is supported only by a figure the material also wrote without a unit.
  var bareSmall = /^\d{2}$/.test(digits) && !unit;
  var sign = match[2] === '' ? 0 : match[2] === '+' ? 1 : -1;
  return numbers.some(function(number) {
    if (!contextAgrees(number, want)) return false;
    if (bareSmall && number.unit !== '') return false;
    // A spread move in basis points is the same figure in percentage points ("+18bp" is "0.18%p").
    if ((unit === 'pp' && number.unit === 'bp') || (unit === 'bp' && number.unit === 'pp')) {
      var points = unit === 'pp' ? written * 100 : written / 100;
      return signAgrees(sign, number.value, number.signed) && Math.abs(points - Math.abs(number.value)) <= 1e-9 * Math.max(1, points);
    }
    // A valuation multiple the material writes bare ("PER 15.7") is the same figure as the answer's "15.7배".
    if (unit && number.unit !== unit && !(unit === 'multiple' && number.unit === '' && MULTIPLE_METRICS[number.metric])) return false;
    if (number.scaled === true) return false;
    // A figure the material wrote without a sign ("1.2% 하락") carries its direction in words, so it supports either sign.
    if (!signAgrees(sign, number.value, number.signed)) return false;
    return printedValueAgrees(written, places, number.value);
  });
}
// A typed claim's value against the supported numbers: the same subject (or a subject-free figure), the metric and the
// basis its metric and text name, a figure of the claim's day when the material dates the line, an agreeing unit when
// the claim's unit is one the material writes, the claim's sign, and the value as written or rounded.
function claimInReference(claim, numbers, entities) {
  if (!Array.isArray(numbers) || !numbers.length || typeof claim.value !== 'number' || !isFinite(claim.value)) return false;
  var matchers = entityMatchers(entities);
  var subject = matchers && claim.entity ? soleEntity(String(claim.entity), matchers) : null;
  var unitWord = String(claim.unit || '').trim();
  var unit = ROW_UNITS[unitWord.toUpperCase()] || writtenUnit(unitWord);
  if (unit === 'unsupported') unit = '';
  var places = (String(Math.abs(claim.value)).split('.')[1] || '').length;
  var size = Math.abs(claim.value);
  var words = normaliseForDetection(String(claim.metric || '') + ' ' + String(claim.text || ''));
  var want = { subject: subject, metric: figureMetric(claim.metric, unit) || figureMetric(words, unit), basis: lastWord(BASIS_WORDS, words), day: dayOf(claim.asOf) };
  return numbers.some(function(number) {
    if (!contextAgrees(number, want)) return false;
    if (unit ? number.unit !== unit : number.unit !== '') return false;
    if (!signAgrees(Math.sign(claim.value), number.value, number.signed)) return false;
    return printedValueAgrees(size, places, number.value);
  });
}
function writtenFigures(text) {
  return Array.from(normaliseForDetection(text).replace(NOT_A_FIGURE, ' ').matchAll(WRITTEN_FIGURE));
}
// A comparison sentence is checked clause by clause: a comma that is not a thousands separator, "；", "반면", "이고",
// "이며", "but", "while".
var CLAUSE_BREAK = /(?<!\d),|,(?!\d)|[;；]|반면|이고|이며|\bbut\b|\bwhile\b/i;
// With `entities`, a sentence (or a clause of a sentence naming several) that names exactly one subject is supported
// only by that subject's figures and the subject-free ones. `frame` is a table cell's row and column: its subject and
// the label text whose metric and basis the cell's figures take when the cell names none (see stripNumericSentences).
export function figuresSupported(text, numbers, { entities, frame } = {}) {
  if (!Array.isArray(numbers) || !numbers.length) return false;
  var matchers = entityMatchers(entities);
  var named = matchers ? namedEntities(text, matchers) : [];
  var parts = frame ? [{ text: String(text || ''), frame: frame }]
    : named.length > 1 ? String(text || '').split(CLAUSE_BREAK).map(function(clause) { return { text: clause, frame: { subject: soleEntity(clause, matchers) } }; })
    : [{ text: String(text || ''), frame: { subject: named.length === 1 ? named[0] : null } }];
  var total = 0;
  var supported = parts.every(function(part) {
    var figures = readWrittenFigures(part.text, part.frame);
    total += figures.length;
    return figures.every(function(figure) { return figureSupported(figure.match, numbers, figure.want); });
  });
  return total > 0 && supported;
}

// A claim's own text must not write a figure other than its value: "NVDA 오늘 장중 가격 999달러" with value 166.19 is
// not a label of that value. Counts and the entity's own code are not figures of the value; 조/억/만 scale the number.
var LABEL_MAGNITUDE = { '조': 1e12, '억': 1e8, '만': 1e4 };
function claimLabelAgrees(claim) {
  if (typeof claim.value !== 'number' || !isFinite(claim.value)) return true;
  var size = Math.abs(claim.value);
  var code = String(claim.entity || '').match(/^\d{6}/);
  var text = code ? String(claim.text || '').split(code[0]).join(' ') : String(claim.text || '');
  return writtenFigures(text).every(function(match) {
    if (/^(?:개|곳|건|명|종목)$/.test(match[4] || '')) return true;
    var digits = match[3].replace(/,/g, '');
    var written = Number(digits);
    var scale = LABEL_MAGNITUDE[match[4]];
    if (scale) return Math.abs(written * scale - size) <= size * 0.005;
    return printedValueAgrees(written, (digits.split('.')[1] || '').length, size);
  });
}

const APP_TOOL_SOURCE = /(?:앱|\bAIO\b)\s*(?:의\s*)?자료\s*도구/i;
const TREND_BASIS = /주가\s*(?:추이|흐름)|(?:최근\s*)?\d+\s*거래일\s*(?:주가\s*)?(?:추이|흐름)/;
const BARE_CITATION_HOST = /^\((?:[a-z0-9-]+\.)+[a-z]{2,}\)[.!?。]*$/i;
const APP_TREND_CREDIT = 'AIO 앱의 주가 추이 자료';

// A close-basis date written for a ticker's price trend is compared with this request's successful tool rows
// for that ticker (any tool whose asOf is "YYYY-MM-DD 종가": trend, price_history, technicals). The same date keeps the
// sentence as written; another date is replaced by the tool's. A ticker with no such row, several dates, or tickers
// whose dates differ leave the sentence to the normal path. A row naming several tickers (technicals) carries the
// latest of their dates, so it can confirm a written date but never rewrite one. A search citation is not a source for
// the result of the app call: it is taken off a bound sentence.
const CITATION_PIECE = /\(?\s*\[[^\[\]\n]*\]\(https?:\/\/[^)\s]+\)\s*\)?|\((?:[a-z0-9-]+\.)+[a-z]{2,}\)|(?:https?:\/\/|www\.)\S+/gi;
const withoutCitations = (text) => String(text).replace(CITATION_PIECE, ' ').replace(/\s+([.,!?。])/g, '$1').replace(/\s{2,}/g, ' ').trim();
function tickerCloseDates(toolBasis, entity) {
  const rows = toolBasis.filter((row) => row?.entities?.includes(entity) && typeof row.asOf === 'string' && isoDay(row.asOf.slice(0, 10)) && row.asOf.slice(10) === ' 종가');
  const own = rows.filter((row) => row.entities.length === 1);
  return { dates: new Set((own.length ? own : rows).map((row) => row.asOf.slice(0, 10))), shared: !own.length };
}
// The close days ("YYYY-MM-DD 종가") of this request's successful tool reads, oldest first: they label an answer whose
// figures are all prose checked against those reads.
export function toolCloseDays(toolBasis) {
  return Array.from(new Set((Array.isArray(toolBasis) ? toolBasis : []).filter((row) => typeof row?.asOf === 'string' && isoDay(row.asOf.slice(0, 10)) && row.asOf.slice(10) === ' 종가')
    .map((row) => row.asOf.slice(0, 10)))).sort();
}
function bindAppTrendBasis(sentence, bare, toolBasis, matchers) {
  if (!Array.isArray(toolBasis) || !toolBasis.length || !matchers || !TREND_BASIS.test(bare)
      || !/기준일|종가\s*기준/.test(bare) || writtenFigures(bare).length) return null;
  const written = lineDates(bare);
  const tickers = namedEntities(bare, matchers);
  if (!written.length || !tickers.length) return null;
  const found = tickers.map((entity) => tickerCloseDates(toolBasis, entity));
  const dates = new Set(found.flatMap((item) => [...item.dates]));
  if (found.some((item) => item.dates.size !== 1) || dates.size !== 1) return null;
  const [day] = dates;
  // A written day without a year ("11월 13일") agrees on month and day.
  const agrees = written.every((value) => value === day || (value.startsWith('--') && value.slice(1) === day.slice(4)));
  if (agrees) return { text: withoutCitations(sentence), date: `${day} 종가`, kept: true };
  if (found.some((item) => item.shared)) return null;
  const prefix = sentence.match(/^(?:[-*+]\s+|\d+[.)]\s+)/)?.[0] || '';
  return { text: `${prefix}${tickers.join('·')} 주가 추이 기준일은 ${day} 종가입니다. 출처는 ${APP_TREND_CREDIT}입니다.`, date: `${day} 종가`, kept: false };
}

var TABLE_CHANGE_LABEL = /대비|변화|수익률|등락|증감|상승률|하락률|변동/;
function stripNumericSentences(value, today, numbers, entities, searchUrls, toolBasis) {
  var removed = 0;
  var searched = 0;
  var toolDates = 0;
  var derived = 0;
  var topics = {};
  var matchers = entityMatchers(entities);
  var toolMatchers = Array.isArray(toolBasis)
    ? entityMatchers((entities || []).concat(toolBasis.flatMap((row) => row?.entities || [])))
    : null;
  var header = null;
  var orphans = orphanTracker(matchers);
  var orphaned = 0;
  var blanked = 0;
  var tidied = 0;
  var columnPool = [];
  var text = String(value || '').split('\n').map(function(line) {
    if (!line.trim()) { header = null; return ''; }
    if (/^\s*\|/.test(line) || HEADING_LINE.test(line)) orphans.kept();
    // A markdown table keeps its rows; only an unverified current-number cell becomes "확인 필요". Dropping the
    // whole row left a header with no body. A cell whose every figure is a supported number keeps its value.
    // A cell is checked as its row and column read it: the subject its column header (or its row label) names, and the
    // metric and basis of its row label (or its column header). "| RSI | 58 | 26 |" under "| 기준 | NVDA | AMD |" needs
    // NVDA's RSI 58, not any 58 in the material.
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (/^\s*\|[\s\-:|]+\|\s*$/.test(line)) return line;
      var cells = line.split('|');
      var head = header;
      if (!head) header = cells.map(function(cell) { return cell.trim(); });
      const basis = bindAppTrendBasis(line, line.replace(CITED_URL, ' '), toolBasis, toolMatchers);
      if (basis) {
        toolDates += 1;
        return cells.map((cell) => {
          const bare = cell.replace(CITED_URL, ' ');
          const cites = bare !== cell || BARE_CITATION_HOST.test(bare.trim());
          if (basis.kept) return cites ? ` ${withoutCitations(cell) || APP_TREND_CREDIT} ` : cell;
          const hasDate = lineDates(bare).length > 0;
          const hasSource = APP_TOOL_SOURCE.test(bare) || cites;
          if (hasDate && hasSource) return ` ${basis.text} `;
          if (hasDate) return ` ${basis.date} `;
          if (hasSource) return ` ${APP_TREND_CREDIT} `;
          return cell;
        }).join('|');
      }
      var label = String(cells[1] || '').trim();
      if (!head) columnPool = [];
      return cells.map(function(cell, index) {
        if (index === 0 || index === cells.length - 1) return cell;
        var column = head ? String(head[index] || '') : '';
        var frame = index === 1 ? { subject: matchers ? soleEntity(label, matchers) : null }
          : { subject: matchers ? soleEntity(column, matchers) || soleEntity(label, matchers) : null, label: [column, label].join(' ') };
        var checked = hasCurrentNumericContent(cell) || /^\s*[+\-−]?\d[\d,.]*\s*$/.test(cell);
        var operands = operandsOf(cell);
        var pool = columnPool[index] || (columnPool[index] = []);
        if (!checked || figuresSupported(cell, numbers, { entities: entities, frame: frame })) { pool.push.apply(pool, operands); return cell; }
        // QA-CHAT-EVAL-CLAUDE-01 ("저점 대비 12/4까지 | 확인 필요"): a change cell computed from two supported prices of its own
        // column (a row or column named as a change: 대비, 변화, 수익률, 등락) is the table's arithmetic, not a new figure.
        var own = readWrittenFigures(cell, frame);
        var prices = pool.concat(operands.filter(function(operand, k) { return operand && /^(?:USD|KRW)$/.test(operand.unit) && own[k] && figureSupported(own[k].match, numbers || [], own[k].want); }))
          .filter(function(item) { return item && /^(?:USD|KRW)$/.test(item.unit); });
        if (index > 1 && TABLE_CHANGE_LABEL.test(label + ' ' + column) && operands.length === own.length && operands.some(function(operand) { return operand && operand.unit === 'percent'; }) && operands.every(function(operand, k) {
          if (!operand) return false;
          if (operand.unit === 'percent') return reconciles(operand, prices);
          return /^(?:USD|KRW)$/.test(operand.unit) && figureSupported(own[k].match, numbers || [], own[k].want);
        })) {
          derived += 1;
          return cell;
        }
        blanked += 1;
        return ' 확인 필요 ';
      }).join('|');
    }
    header = null;
    var appBasisBefore = false;
    let boundAttribution = -1;
    var pieces = answerSentences(line);
    var listItem = LIST_MARKER.test(line);
    var headWithheld = false;
    var keptSoFar = '';
    var kept = pieces.flatMap(function(sentence, index, sentences) {
      var afterRemoval = orphans.after();
      var out = keepSentence(sentence, index, sentences);
      if (listItem && index === 0 && !out.length) headWithheld = true;
      out = out.map(function(text) {
        var tidy = afterRemoval ? withoutLinkingOpener(text, keptSoFar) : text;
        if (tidy !== text) tidied += 1;
        return tidy;
      });
      keptSoFar += ' ' + out.join(' ');
      return out;
    });
    function keepSentence(sentence, index, sentences) {
      if (index === boundAttribution) return [];
      if (appBasisBefore && BARE_CITATION_HOST.test(sentence)) return [];
      appBasisBefore = false;
      if (orphans.orphan(sentence)) { orphaned += 1; return []; }
      if (headWithheld && !standsAlone(sentence, matchers || toolMatchers)) { orphaned += 1; orphans.removed(); return []; }
      // A current sentence stays when every figure it writes is in the evidence; one figure that is not removes it.
      var bare = sentence.replace(CITED_URL, ' ');
      let basis = bindAppTrendBasis(sentence, bare, toolBasis, toolMatchers);
      const next = sentences[index + 1];
      const attribution = next?.search(APP_TOOL_SOURCE) === 0;
      if (!basis && attribution) basis = bindAppTrendBasis(sentence, `${bare} ${next.replace(CITED_URL, ' ')}`, toolBasis, toolMatchers);
      if (basis) {
        // The app attribution sentence after it belongs to it: kept without its web link, or folded into the rewrite.
        if (attribution) boundAttribution = index + 1;
        appBasisBefore = true;
        toolDates += 1;
        orphans.kept();
        return basis.kept && attribution ? [basis.text, withoutCitations(next)] : [basis.text];
      }
      // With reference material in hand, a sentence whose only numbers are dates or window lengths ("11월 12일 종가
      // 기준 자료입니다") states no figure to check and stays.
      var nothingToCheck = Array.isArray(numbers) && numbers.length > 0 && writtenFigures(bare).length === 0;
      var kind = numericClaimKind(sentence, { today: today });
      // A conditional's threshold stays a rule; only the forecast figures of its consequent must be in the material.
      var current = kind === 'forecast' ? !conditionalForecastFigures(bare).every(function(span) { return figuresSupported(span, numbers, { entities: entities }); })
        : kind === 'current' && !nothingToCheck && !figuresSupported(bare, numbers, { entities: entities });
      if (current && searchedSentenceKept(sentence, searchUrls, numbers, entities, line)) { searched += 1; orphans.kept(); return [sentence]; }
      if (current && derivedSentenceKept(sentence, numbers, entities, line, searchUrls)) { derived += 1; orphans.kept(); return [sentence]; }
      if (current) { removed += 1; var topic = withheldTopic(sentence); topics[topic] = (topics[topic] || 0) + 1; orphans.removed(); return []; }
      orphans.kept();
      return [sentence];
    }
    var keptText = kept.join(' ');
    // A line that lost or changed nothing keeps its exact text.
    if (keptText === pieces.join(' ')) return line;
    if (!keptText) return null;
    // A list item that lost its first sentence keeps its marker, so the rest still reads as the item it was.
    var marker = listItem ? (line.match(LIST_MARKER) || [''])[0] : '';
    return marker && !LIST_MARKER.test(keptText) ? marker + keptText : keptText;
  }).filter(function(line) { return line !== null; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: text, removed: removed, searched: searched, toolDates: toolDates, derived: derived, topics: topics, orphaned: orphaned, blanked: blanked, tidied: tidied };
}

export function stripUnverifiedCurrentNumericSentences(value, { today } = {}) {
  return stripNumericSentences(value, today).text;
}

// v57.92 (internal audit A03): the numeric checks never saw a current event without a number — "연준이 금리를 인하했고 신용
// 스트레스도 해소됐다" stayed in an answer plan bound to no evidence at all. With zero publishable evidence, a sentence that
// reports a completed market event is dropped; a dated history ("2020년 3월"), a general pattern ("과거에는", "보통") and
// a condition stay, so general explanation is untouched.
var CURRENT_EVENT = /(?:인하|인상|동결|발표|해소|급등|급락|상승|하락|반등|폭락|폭등|돌파|붕괴|경신|확대|축소|완화|악화|개선|둔화|가속|진정|전환)(?:했|됐|되었|하였|되면서|하면서)|(?:올랐|내렸|떨어졌|뛰었|밀렸|꺾였|풀렸)/;
var GENERAL_OR_HISTORICAL = /(?:\b(?:19|20)\d{2}\s*년|역사적으로|과거에|과거\s|예전에|일반적으로|보통|대체로|흔히|전형적으로|사례|예를\s*들어|가령|historically|typically|in\s+general)/i;
// v58.77 (pipeline audit AI-01): one unrelated evidence row (an AAPL price) switched the rule off for every sentence, so
// "연준이 금리를 인하했고 신용 스트레스도 해소됐다" was published next to it. With evidence present, a current event sentence
// stays only when an evidence row names one of its subjects (a word of two or more letters, particles trimmed).
var EVENT_STOPWORDS = /^(?:시장|증시|오늘|현재|지금|이번|지난|최근|이후|이전|우리|투자|투자자|가격|흐름|상황|분위기|기대|우려|영향|가능성|정도|수준|부분|전체|모두|함께|다시|계속|크게|소폭|일부|the|and|for|with|market|markets|today|now)$/i;
var PARTICLE_TAIL = /(?:으로|에서|에게|까지|부터|이라|라는|이며|하고|이고|으며|이나|은|는|이|가|을|를|의|도|로|에|와|과|고|만|며)$/;
function eventSubjects(sentence) {
  return (String(sentence || '').match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9&.]{1,}/g) || [])
    .map(function(word) { return /[가-힣]/.test(word) && word.length > 2 ? word.replace(PARTICLE_TAIL, '') : word; })
    .filter(function(word) { return word.length >= 2 && !EVENT_STOPWORDS.test(word) && !CURRENT_EVENT.test(word); });
}
export function eventBoundToEvidence(sentence, rows) {
  var subjects = eventSubjects(sentence).map(function(word) { return word.toLowerCase(); });
  if (!subjects.length) return false;
  return (Array.isArray(rows) ? rows : []).some(function(row) {
    var text = Object.keys(row || {}).map(function(key) { return typeof row[key] === 'string' ? row[key] : ''; }).join(' ').toLowerCase();
    return subjects.some(function(word) { return text.indexOf(word) >= 0; });
  });
}
// A dated or completed past ("지난 10년간 약 100% 올랐습니다") and a fixed structure are history, not an unbound current event.
export function stripUnverifiedCurrentEventSentences(value, isBound, { today } = {}) {
  var dropped = 0;
  var nowMs = todayMs(today);
  var orphans = orphanTracker(null);
  var text = String(value || '').split('\n').map(function(line) {
    if (!line.trim()) return line;
    if (/^\s*\|.*\|\s*$/.test(line)) { orphans.kept(); return line; }
    if (HEADING_LINE.test(line)) orphans.kept();
    var pieces = answerSentences(line);
    var kept = pieces.filter(function(sentence) {
      if (orphans.orphan(sentence)) return false;
      var bare = sentence.replace(CITED_URL, ' ');
      var normalised = normaliseForDetection(bare);
      var event = CURRENT_EVENT.test(bare) && !GENERAL_OR_HISTORICAL.test(bare) && !isConditionalNumericSentence(bare) && !CONDITIONAL_MARKER.test(bare.replace(NON_CONDITIONAL_MYEON, ' '))
        && !isDatedPast(normalised, nowMs) && !isFixedFact(normalised)
        && !(typeof isBound === 'function' && isBound(bare, sentence, line));
      if (event) { dropped += 1; orphans.removed(); } else orphans.kept();
      return !event;
    });
    if (kept.length === pieces.length) return line;
    return kept.join(' ') || null;
  }).filter(function(line) { return line !== null; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: text, dropped: dropped };
}
// P11-AI-01: the same event rule, read as "would this text lose a sentence against these rows".
function currentEventSentenceUnbound(value, rows) {
  return stripUnverifiedCurrentEventSentences(value, function(sentence) { return eventBoundToEvidence(sentence, rows); }).dropped > 0;
}

// v58.63 (architecture audit SEC02): the fallback path (a plan that failed to parse) stripped only unverified numbers, so
// "연준이 금리를 인하했고 신용 스트레스도 해소됐다" was dropped from a structured plan but published from the same text when
// the plan block broke. With zero publishable evidence on a current-sensitive question, the fallback applies the same
// current-event rule as the plan path. `options.evidenceCount` omitted keeps the old two-argument behaviour.
// The result carries what the filters removed: { text, removedNumericSentences, removedEventSentences, sentencesTotal }.
// A model table row often drops its closing pipe ("| 항목 | A | B"); it is closed here so the row filters below keep it as
// a row instead of reading it as a sentence (answer-markdown.js renders the same lines as rows).
export function closeTableRows(text) {
  return String(text || '').split('\n').map((line) => (/^\s*\|.*\|/.test(line) && !/\|\s*$/.test(line) ? `${line.replace(/\s+$/, '')} |` : line)).join('\n');
}
function guardFallback(text, currentSensitive, options) {
  text = closeTableRows(text);
  var units = wholeUnits(text);
  var result = { text: units.text, removedNumericSentences: 0, removedEventSentences: 0, searchedSentences: 0, toolDates: 0, derivedSentences: 0, brokenSentences: units.broken, withheldTopics: {}, orphanedSentences: 0, blankedCells: 0, sentencesTotal: countSentences(text) };
  if (!currentSensitive) return result;
  var today = options && options.today;
  var entities = options && Array.isArray(options.entities) ? answerEntities(options.entities, options.nameEntries) : null;
  var numbers = options && supportedNumbers(options.evidenceRows, options.referenceText, todayMs(today), entities);
  var searchUrls = citationUrlSet(options && options.searchCitations);
  var numeric = stripNumericSentences(result.text, today, numbers, entities, searchUrls, options?.toolBasis);
  result.text = numeric.text;
  result.removedNumericSentences = numeric.removed;
  result.searchedSentences = numeric.searched;
  result.toolDates = numeric.toolDates;
  result.derivedSentences = numeric.derived;
  result.withheldTopics = numeric.topics;
  result.orphanedSentences = numeric.orphaned;
  result.blankedCells = numeric.blanked;
  var cited = function(bare, sentence, block) { return searchedSentenceKept(sentence, searchUrls, numbers, entities, block); };
  var events = null;
  if (options && options.evidenceCount === 0 && !numbers) events = stripUnverifiedCurrentEventSentences(numeric.text, searchUrls ? cited : null, { today: today });
  // With evidence rows handed in, an event sentence must name what one of them covers (same as the plan path).
  else if (options && (Array.isArray(options.evidenceRows) || numbers)) events = stripUnverifiedCurrentEventSentences(numeric.text, function(sentence, whole, block) { return eventBoundToEvidence(sentence, options.evidenceRows || []) || figuresSupported(sentence, numbers, { entities: entities }) || cited(sentence, whole, block); }, { today: today });
  if (events) { result.text = events.text; result.removedEventSentences = events.dropped; }
  result.text = wholeUnits(result.text).text.trim(); // a lead whose body the filters removed goes too
  return result;
}
export function extractAnswerFallback(rawText, currentSensitive, options) {
  return extractAnswerFallbackResult(rawText, currentSensitive, options).text;
}
export function extractAnswerFallbackResult(rawText, currentSensitive, options) {
  // The answer body is ordinary text ahead of the trailing [AI_ANSWER_META] block, so the fallback reads that
  // body; the control block itself is never published.
  return guardFallback(splitAnswerText(rawText, { unfinished: options && options.unfinished === true }).body, currentSensitive === true, options);
}

// An answer opened with up to five "※" notices, three of them in English ("decision-grade",
// "Web Research", "Evidence"). The reader now gets one Korean line naming what was not confirmed; each detailed
// notice moves to the folded answer-evidence panel. `figuresShown` keeps the line truthful when the published answer
// shows confirmed values and only the rest was withheld or unconfirmed. It is read from what was published — a typed
// claim, or a prose figure the filters checked against this request's data and tool results — not from typed claims
// alone: a text-first answer carries its figures in prose (2026-11-22 live: an app-grounded SPY close opened
// "일반 설명만" because the count of typed claims was 0).
const NUMERIC_DROP_REASONS = ['answer-plan-claim-degraded', 'current-numeric-claim-unverified', 'typed-claim-validation'];
// A typed claim dropped from the model's own list is a withheld figure only when the published text does not write it.
// The prose that carried the same figure went through the sentence filter on its own; counting the list entry as well
// opened nearly every tool-grounded answer with "빼고 … 남겼습니다" while the reader could see every figure. True when
// each dropped claim is a number the published text still writes (`claimFiguresWritten` below).
export function droppedFiguresWritten(droppedClaims, text) {
  var list = Array.isArray(droppedClaims) ? droppedClaims : [];
  if (!list.length || !list.every(function(entry) { return entry && (typeof entry.value === 'number' || String(entry.text || '').trim()); })) return false;
  return unwrittenDroppedClaims(list, text) === 0;
}
// QA-CHAT-EVAL-CLAUDE-01 (18 of 62 answers opened "빼고 … 남겼습니다" with nothing missing): a dropped claim hides something
// only when the published text does not show it. A number claim is shown when the text prints its value in any print the
// reader takes for the same figure (rounded either way, a fraction as a percent, an amount in 조·억·B); a text claim when
// its sentence is in the text. The event-sentence tally is not a claim (its sentences are counted where they were removed).
var PRINTED_NUMBER = /(?<![\d.])(\d+(?:\.\d+)?)(?:\s?(조|억|만)|\s?(?<![A-Za-z])(?:B|bn|billion)(?![A-Za-z]))?/g;
function printsValue(text, value) {
  var target = Math.abs(value);
  if (!isFinite(target)) return false;
  var bare = String(text || '').normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  var candidates = [target, target * 100];
  for (var found of bare.matchAll(PRINTED_NUMBER)) {
    var digits = found[1];
    var places = (digits.split('.')[1] || '').length;
    var scale = found[2] ? KOREAN_SCALE[found[2]] : /(?<![A-Za-z])(?:B|bn|billion)(?![A-Za-z])/.test(found[0].slice(digits.length)) ? 1e9 : 1;
    var written = Number(digits);
    for (var i = 0; i < candidates.length; i += 1) {
      var size = candidates[i];
      // the claim at the print's precision, or the print at the claim's (a claim of 21.7 for a printed 21.67)
      if (printedValueAgrees(written, places, size / scale) || printedValueAgrees(written, places, size) || printedValueAgrees(size, (String(size).split('.')[1] || '').length, written)) return true;
      if (scale > 1 && Math.abs(written * scale - size) <= Math.pow(10, -places) * scale / 2) return true;
      // a claim kept in billions or in 억 for an amount printed in the other ("115.8" billions for "1,158억")
      if (scale > 1 && [1e8, 1e9, 1e12].some(function(unit) { return unit !== scale && Math.abs(written * scale - size * unit) <= Math.pow(10, -places) * scale / 2; })) return true;
    }
  }
  return false;
}
function unwrittenDroppedClaims(droppedClaims, text) {
  var flat = String(text || '').replace(/\s+/g, ' ');
  return (Array.isArray(droppedClaims) ? droppedClaims : []).filter(function(entry) {
    if (!entry || typeof entry.count === 'number') return false;
    if (typeof entry.value === 'number' && isFinite(entry.value)) return !printsValue(text, entry.value);
    var said = String(entry.text || '').replace(/\s+/g, ' ').trim().replace(/[.!?。]+$/, '');
    return !!said && flat.indexOf(said) < 0;
  }).length;
}
// What the reader does not see of the model's answer: removed figure, event and orphaned sentences, table cells set to
// "확인 필요", and dropped claims the answer's own prose (`text`, before the filters) does not print — those would have
// been listed under the answer; one the prose prints is counted with its sentence if that was removed. The header names
// this count and is silent when it is 0.
export function visibleRemovals({ filterCounts = null, droppedClaims = [], text = '' } = {}) {
  var counts = filterCounts || {};
  var number = function(value) { return Number.isFinite(value) && value > 0 ? value : 0; };
  return number(counts.removedNumericSentences) + number(counts.removedEventSentences) + number(counts.orphanedSentences)
    + number(counts.blankedCells) + unwrittenDroppedClaims(droppedClaims, text);
}
const CURRENT_GAP_REASONS = ['market-session-evidence-unavailable', 'current-evidence-limited', 'research-evidence-unavailable', 'research-freshness-unverified'];
// The line is the one owner of what happened to the figures; the search status line under the panel says only whether a
// search ran and how many sources it cited. `search` ({ searchedSentences, removedNumericSentences }) is given when this
// answer's search cited sources: then the line never says "일반 설명만" — it says which figures are the searched ones.
var REMOVAL_REASONS = ['answer-plan-claim-degraded', 'typed-claim-validation'];
// The line names what was withheld ("배당수익률 문장 1개는 근거 수치가 없어 뺐습니다") when the filters say
// (search.withheldTopics, counts by topic), what the app computed (계산값) and how many cut sentences it left out.
function withheldPhrase(topics) {
  var entries = Object.keys(topics && typeof topics === 'object' ? topics : {}).map(function(topic) { return [topic, Number(topics[topic]) || 0]; })
    .filter(function(entry) { return entry[1] > 0; }).sort(function(a, b) { return b[1] - a[1]; });
  if (!entries.length) return '';
  var count = entries.reduce(function(sum, entry) { return sum + entry[1]; }, 0);
  var named = entries.map(function(entry) { return entry[0]; }).filter(Boolean).slice(0, 3);
  return named.length ? `${named.join('·')} 문장 ${count}개는 근거 수치가 없어 뺐습니다` : `근거 없는 최신 수치 문장 ${count}개는 뺐습니다`;
}
// The header says only what changes how the answer reads, each thing once, in words a first-time reader follows. What
// does not change the reading (no saved investment profile, an unverifiable premise, a session or search gap beside
// figures that were checked) stays in the folded 답변 근거 notes. The search status line above the answer already says
// the links are under it, so this line never repeats that.
const HEADER_TEXT = Object.freeze({
  noneShown: '최신 수치를 확인하지 못해 수치 없이 설명했습니다',
  someWithheld: '근거를 찾지 못한 최신 수치는 빼고 확인된 수치만 남겼습니다',
  conditional: '지금 시점의 결정용 근거가 부족해 조건별 분석으로 답했습니다',
  web: '웹에서 찾은 수치는 앱이 확인한 값이 아니라 링크 원문 기준입니다',
  sourceless: '출처가 없는 최신 수치는 뺐습니다',
  appTrend: '주가 흐름은 앱 자료 기준입니다',
  truncated: '답이 길이 한도에서 끊겨 앞부분만 보입니다',
  searchInterrupted: '검색이 중간에 멈춰 찾은 자료까지만으로 답했습니다',
  contextExceeded: '대화가 길어 앞부분까지만 답했습니다',
  premiseContradicted: '질문과 달리 실제 움직임은 반대 방향이었습니다',
  premiseConflict: '자료마다 움직임 방향이 달라 질문의 전제를 확정하지 못했습니다'
});
// The withheld-figure phrase with its count: the topics when they account for every removed unit, else the count alone.
function countedPhrase(count, topics) {
  var named = withheldPhrase(topics);
  var topicTotal = Object.keys(topics && typeof topics === 'object' ? topics : {}).reduce(function(sum, key) { return sum + (Number(topics[key]) || 0); }, 0);
  return named && topicTotal === count ? named : `근거를 찾지 못한 수치 문장 ${count}개는 뺐습니다`;
}
function searchedFiguresPhrases(list, search, removedCount) {
  var counted = Number.isFinite(removedCount);
  var removed = counted ? removedCount > 0 : Number(search.removedNumericSentences) > 0 || list.some(function(reason) { return REMOVAL_REASONS.indexOf(reason) >= 0; });
  var named = counted ? (removedCount > 0 ? countedPhrase(removedCount, search.withheldTopics) : '') : Number(search.removedNumericSentences) > 0 ? withheldPhrase(search.withheldTopics) : '';
  var phrases = [];
  if (Number(search.toolDates) > 0) phrases.push(HEADER_TEXT.appTrend);
  if (Number(search.searchedSentences) > 0) phrases.push(HEADER_TEXT.web);
  if (named || removed) phrases.push(named || HEADER_TEXT.sourceless);
  if (Number(search.derivedSentences) > 0) phrases.push(`계산한 값 ${Number(search.derivedSentences)}개는 출처와 앱 수치로 계산했습니다`);
  if (Number(search.brokenSentences) > 0) phrases.push(`잘린 문장 ${Number(search.brokenSentences)}개는 뺐습니다`);
  return phrases;
}
// A premise is checkable when the classifier could name what moved, by which measure, in which direction, over which
// period. "오늘 시장 왜 올랐어?" names no single stock and no period, so there is nothing to check and nothing to say.
const UNCHECKABLE_PREMISE = ['entity-unresolved', 'metric-unsupported', 'direction-ambiguous', 'timeframe-unspecified', 'period-unavailable', 'unit-invalid'];
export function premiseCheckable(premise) {
  var assertions = premise && Array.isArray(premise.assertions) ? premise.assertions : [];
  return assertions.some(function(assertion) {
    var reasons = Array.isArray(assertion && assertion.reasons) ? assertion.reasons : [];
    return !reasons.some(function(reason) { return UNCHECKABLE_PREMISE.indexOf(reason) >= 0; });
  });
}
// `removed` (visibleRemovals): how many units the reader does not see. Given, it alone decides the withheld-figure phrase
// and the phrase says the number; the reasons then only say why (folded notes).
export function summarizeAnswerLimitations(reasons = [], { figuresShown = false, search = null, claimFiguresWritten = false, removed = null, topics = null } = {}) {
  var counted = Number.isFinite(removed);
  var list = Array.from(new Set(Array.isArray(reasons) ? reasons.map(String) : [])).filter(function(reason) { return !(claimFiguresWritten === true && reason === 'answer-plan-claim-degraded'); });
  var phrases = [];
  var numericDropped = counted ? removed > 0 : list.some(function(reason) { return NUMERIC_DROP_REASONS.indexOf(reason) >= 0; });
  var currentGap = list.some(function(reason) { return CURRENT_GAP_REASONS.indexOf(reason) >= 0; });
  if (search) phrases.push.apply(phrases, searchedFiguresPhrases(list, search, counted ? removed : undefined));
  // Beside shown figures the header never says "수치 없이"; a personal decision answered without decision-grade evidence
  // still says so in its own words.
  else if (figuresShown === true) { if (numericDropped) phrases.push(counted ? countedPhrase(removed, topics) : HEADER_TEXT.someWithheld); else if (list.indexOf('current-evidence-limited') >= 0) phrases.push(HEADER_TEXT.conditional); }
  // With a count, the figure-free line also says how much was withheld.
  else if (numericDropped || currentGap) phrases.push.apply(phrases, [HEADER_TEXT.noneShown].concat(counted && removed > 0 ? [countedPhrase(removed, topics)] : []));
  if (list.indexOf('model-output-truncated') >= 0) phrases.push(HEADER_TEXT.truncated);
  if (list.indexOf('search-interrupted') >= 0) phrases.push(HEADER_TEXT.searchInterrupted);
  if (list.indexOf('context-window-exceeded') >= 0) phrases.push(HEADER_TEXT.contextExceeded);
  if (list.indexOf('premise-contradicted') >= 0) phrases.push(HEADER_TEXT.premiseContradicted);
  else if (list.indexOf('premise-conflict') >= 0) phrases.push(HEADER_TEXT.premiseConflict);
  return phrases.length ? '※ ' + phrases.join(' · ') : '';
}

export function buildPublishableAnswerPlan(plan, bindingEvidence, currentSensitive, { nowMs = Date.now(), referenceText = '', entities = null, nameEntries = null, searchCitations = null, toolBasis = null } = {}) {
  entities = Array.isArray(entities) ? answerEntities(entities, nameEntries) : null;
  if (!plan) return { plan: null, droppedClaims: [], unboundEvidenceIds: [] };
  var rows = (Array.isArray(bindingEvidence) ? bindingEvidence : []).filter(row => evidenceCanPublish(row, nowMs));
  var bindingIds = new Set(rows.map(claimEvidenceId));
  var claims = plan.claims && Array.isArray(plan.claims.claims) ? plan.claims.claims : [];
  var droppedClaims = [];
  var unboundEvidenceIds = [];
  var matchedRows = new Map();
  var referenceClaims = new Set();
  var claimNumbers = supportedNumbers(rows, referenceText, nowMs, entities);
  var safeClaims = claims.filter(function(claim) {
    var reasons = [];
    var type = String(claim && claim.type || '');
    var ids = Array.isArray(claim && claim.evidenceIds) ? claim.evidenceIds.map(String) : [];
    // P1688 live check: the model labelled exact registry copies type "market_data"; a claim that carries a
    // metric and a numeric value is numeric whatever its label, so it is validated (not dropped as untyped content).
    var numeric = /^(?:numeric|metric|percentage|probability)$/.test(type) || (type !== 'text' && !!(claim && claim.metric) && typeof (claim && claim.value) === 'number');
    var labelAgrees = !numeric || claimLabelAgrees(claim);
    // A figure copied from the injected data or a tool result has no evidence id to cite, but it is in the material the
    // model was given for that subject: it is kept as a reference figure (its own text, dated) instead of being dropped
    // as unverified. A figure that is nowhere in that material, or only there for another metric, basis or day, still
    // fails below, as does a claim whose text writes another figure than its value.
    if (numeric && labelAgrees && !ids.length && type !== 'probability' && claim.status !== 'blocked' && claim.asOf && claimInReference(claim, claimNumbers, entities)) {
      referenceClaims.add(claim);
      return true;
    }
    // The label check guards the claim's own text, which is published only on the reference path (no
    // evidence id). An evidence-bound claim is published under its bound row's label (below), so a second figure in its
    // text ("4.21% (전일 대비 +5bp)") is never shown and is no reason to drop a value the evidence proves.
    if (!labelAgrees && !ids.length) reasons.push('claim-label-mismatch');
    if (numeric) {
      if (typeof claim.value !== 'number' || !isFinite(claim.value)) reasons.push('numeric-value');
      if (!claim.unit || !claim.asOf || !claim.source || !ids.length) reasons.push('traceability');
    }
    if (currentSensitive && (!claim.asOf || !claim.source || !ids.length)) reasons.push('current-traceability');
    if (type === 'probability' && !(claim.calibration && claim.calibration.modelId)) reasons.push('calibration');
    if (claim.allowedUse === 'decision' && (!ids.length || claim.status !== 'verified')) reasons.push('decision-use');
    ids.forEach(function(id) { if (!bindingIds.has(id)) { reasons.push('evidence-unbound'); unboundEvidenceIds.push(id); } });
    var boundRows = rows.filter(function(row) { return ids.indexOf(claimEvidenceId(row)) >= 0; });
    if (currentSensitive && !numeric && hasCurrentNumericContent(claim.text)) reasons.push('untyped-numeric-content');
    // v59.45 (pipeline review P11-AI-01): a text claim matched only on source and date, so an AAPL price row "proved"
    // "연준이 금리를 인하했고 신용 스트레스도 해소됐다" and it was listed as a verified value while the same sentence was cut from
    // the summary. A current-event sentence in a text claim now needs the rows it cites to name its subject, as summary text does.
    if (currentSensitive && !numeric && currentEventSentenceUnbound(claim.text, boundRows)) reasons.push('current-event-unverified');
    var matchedRow = null;
    if ((numeric || currentSensitive || ids.length) && !boundRows.some(function(row) {
      var source = String(claim.source || '').trim();
      var sourceMatches = source && (source === String(row.source || '').trim() || source === String(row.publisher || '').trim() ||
        (claimSourceUrl(source) && [claimSourceUrl(row.canonicalUrl), claimSourceUrl(row.sourceUrl)].indexOf(claimSourceUrl(source)) >= 0));
      var claimTime = Date.parse(claim.asOf);
      var rowTime = Date.parse(row.asOf || row.publishedAt || '');
      var timeMatches = Number.isFinite(claimTime) && claimTime === rowTime;
      var rowEntity = String(row.entity || row.ticker || row.symbol || '').trim();
      var identityMatches = !!claim.metric && claim.metric === row.metric &&
        String(claim.entity || '').trim() === rowEntity &&
        String(claim.scale || 'raw') === String(row.scale || 'raw');
      var matches = sourceMatches && (!(numeric || currentSensitive) || timeMatches) &&
        (!numeric || (identityMatches && typeof row.value === 'number' && claim.value === row.value && claim.unit === row.unit));
      if (matches) matchedRow = row;
      return matches;
    })) reasons.push('evidence-content-mismatch');
    if (claim.status === 'blocked') reasons.push('claim-blocked');
    if (reasons.length) {
      droppedClaims.push({ claimId: claim.claimId || null, reasons: Array.from(new Set(reasons)), value: typeof claim.value === 'number' && Number.isFinite(claim.value) ? claim.value : null, text: String(claim.text || '') });
      return false;
    }
    if (matchedRow) matchedRows.set(claim, matchedRow);
    return true;
  }).map(function(claim) {
    if (referenceClaims.has(claim)) return claim;
    if (!/^(?:numeric|metric|percentage|probability)$/.test(String(claim.type || '')) && !(String(claim.type || '') !== 'text' && claim.metric && typeof claim.value === 'number')) return claim;
    // Render the verified tuple separately; model prose must not smuggle a
    // second, conflicting number alongside a valid structured value.
    // v57.48 #7: a bound evidence row that carries its own display label (close-basis rows: "VIX 종가") names the value;
    // a quote row is named by its subject and price basis ("NVDA 종가", "삼성전자 현재가") and lends its currency.
    var row = matchedRows.get(claim);
    var label = row && row.label ? String(row.label) : quoteLabel(row, entities) || [claim.entity, claim.metric].filter(Boolean).join(' · ');
    var unit = row && /^currency$/i.test(String(claim.unit || '')) ? rowUnit(row) || claim.unit : claim.unit;
    return Object.assign({}, claim, { text: label || '검증된 수치', unit: unit });
  });
  var eventsDropped = 0;
  var numericRemoved = 0;
  var searchedKept = 0;
  var toolDates = 0;
  var sentencesTotal = 0;
  var noEvidence = currentSensitive && rows.length === 0;
  var noSupport = noEvidence && !referenceText;
  var numbers = supportedNumbers(rows, referenceText, nowMs, entities);
  var searchUrls = citationUrlSet(searchCitations);
  var derivedKept = 0;
  var orphanedDropped = 0;
  var cellsBlanked = 0;
  var brokenDropped = 0;
  var withheldTopics = {};
  var stripNumeric = function(text) {
    var out = stripNumericSentences(text, nowMs, numbers, entities, searchUrls, toolBasis);
    numericRemoved += out.removed;
    searchedKept += out.searched;
    toolDates += out.toolDates;
    derivedKept += out.derived;
    orphanedDropped += out.orphaned;
    cellsBlanked += out.blanked;
    Object.keys(out.topics).forEach(function(topic) { withheldTopics[topic] = (withheldTopics[topic] || 0) + out.topics[topic]; });
    return out.text;
  };
  // Whole units before the filters (a cut sentence is withheld whole) and after them (a lead left with no body goes).
  var units = function(text) { var out = wholeUnits(text); brokenDropped += out.broken; return out.text; };
  var cited = function(bare, sentence, block) { return searchedSentenceKept(sentence, searchUrls, numbers, entities, block); };
  var clean = function(text) {
    var out = stripNumeric(units(text));
    // An event sentence whose figures are all in the evidence ("오늘 −1.2% 내렸지만") is bound by those values.
    var events = stripUnverifiedCurrentEventSentences(out, noSupport ? (searchUrls ? cited : null) : function(sentence, whole, block) { return eventBoundToEvidence(sentence, rows) || figuresSupported(sentence, numbers, { entities: entities }) || cited(sentence, whole, block); }, { today: nowMs });
    eventsDropped += events.dropped;
    return wholeUnits(events.text).text;
  };
  sentencesTotal += countSentences(plan.summary);
  var summary = currentSensitive ? clean(plan.summary) : units(plan.summary).trim();
  var sections = (Array.isArray(plan.sections) ? plan.sections : []).map(function(section) {
    if (typeof section === 'string') { sentencesTotal += countSentences(section); return currentSensitive ? clean(section) : units(section); }
    if (!section || typeof section !== 'object') return null;
    sentencesTotal += countSentences(section.body);
    return Object.assign({}, section, { title: currentSensitive ? stripNumeric(section.title) : section.title, body: currentSensitive ? clean(section.body) : units(section.body) });
  }).filter(function(section) { return typeof section === 'string' ? !!section.trim() : !!(section && section.title && section.body); });
  if (eventsDropped) droppedClaims.push({ claimId: null, reasons: ['current-event-unverified'], count: eventsDropped });
  return {
    plan: Object.assign({}, plan, { summary: summary, sections: sections, claims: { schemaVersion: 'claim-ledger.v1', claims: safeClaims }, citations: (Array.isArray(plan.citations) ? plan.citations : []).filter(function(citation) {
      var url = claimSourceUrl(typeof citation === 'string' ? citation : citation && citation.url);
      return url && rows.some(function(row) { return [claimSourceUrl(row.canonicalUrl), claimSourceUrl(row.sourceUrl), claimSourceUrl(row.source)].indexOf(url) >= 0; });
    }) }),
    droppedClaims: droppedClaims,
    unboundEvidenceIds: Array.from(new Set(unboundEvidenceIds)),
    filterCounts: { removedNumericSentences: numericRemoved, removedEventSentences: eventsDropped, searchedSentences: searchedKept, toolDates: toolDates, derivedSentences: derivedKept, brokenSentences: brokenDropped, withheldTopics: withheldTopics, orphanedSentences: orphanedDropped, blankedCells: cellsBlanked, sentencesTotal: sentencesTotal }
  };
}

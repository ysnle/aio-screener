// Index and listing-venue words that are also companies' names or tickers (Nasdaq Inc, Dow Inc, MSCI, ICE, CME, S&P
// Global, the Russell indexes). "US Stock Market Today: Nasdaq Jumps 1% as Nvidia and Broadcom Rally, Dow Falls" is the
// index; "NASDAQ:NVDA" is Nvidia's venue; "Nasdaq Inc reports results" is the company. A name or a bare ticker is read
// only outside these spans; an explicit ticker ($NDAQ, (NDAQ), NASDAQ:NDAQ) still names its company.
const INDEX_MOVE = '(?:jumps?|rises?|rose|falls?|fell|drops?|dropped|gains?|gained|slips?|slipped|slides?|slid|climbs?|climbed|sinks?|sank|surges?|surged|tumbles?|tumbled|rall(?:y|ies|ied)|rebounds?|edges?|advances?|declines?|retreats?|plunges?|plunged|soars?|soared|hits?|closes?|closed|ends?|ended|opens?|opened|futures|record|higher|lower|up|down|flat|[+-]?\\d)';
const INDEX_SPANS = [
  /\b(?:NASDAQ|Nasdaq|NYSE|NYSEARCA|NYSE\s?Arca|AMEX|OTC)\s*:\s*(?=[A-Z])/g,
  /(?<=\b[A-Z][A-Z0-9.]{0,6}\s*:\s*)(?:NASDAQ|Nasdaq|NYSE|NYSEARCA|AMEX)\b/g,
  /\bNasdaq(?:[\s-]+(?:Composite|100|Comp\.?))+(?:\s+(?:Index|index))?/gi,
  /\bDow\s+Jones(?:\s+(?:Industrial\s+Average|Industrials?|Transportation\s+Average|index))?/gi,
  /\bS&P\s?(?:500|400|600|100|MidCap|SmallCap)\b/gi,
  /\bRussell\s?(?:1000|2000|3000|Midcap)\b/gi,
  /\bMSCI\s+(?:World|EM|Emerging\s+Markets?|ACWI|All[\s-]Country|EAFE|Asia|China|Europe|Japan|Korea|USA|index(?:es)?|indices|benchmark)\b/gi,
  /\bNYSE\s+Composite\b/gi,
  /\b(?:ICE|CME)\s+(?:Brent|WTI|futures|Fed\s?Watch|FedWatch|Dollar\s+Index|U\.?S\.?\s+Dollar\s+Index)\b/gi,
  new RegExp(`\\b(?:the\\s+)?(?:Nasdaq|Dow)(?=(?:\\s*,\\s*|\\s+and\\s+|\\s+&\\s+)(?:the\\s+)?(?:S&P|Dow|Nasdaq|Russell)\\b|\\s+${INDEX_MOVE}\\b)`, 'gi'),
  /(?<=\b(?:S&P\s?500|Dow|Nasdaq)\b(?:\s*,\s*|\s+and\s+|\s+&\s+)(?:the\s+)?)\b(?:Nasdaq|Dow)\b/gi
];
let maskedFor = null, maskedText = '';
/** The text with index and venue spans blanked (one-slot cache: the ledger tests one headline against every company). */
export function maskIndexWords(text) {
  const words = String(text || '');
  if (words === maskedFor) return maskedText;
  maskedFor = words;
  maskedText = INDEX_SPANS.reduce((out, re) => out.replace(re, (span) => '#'.repeat(span.length)), words);
  return maskedText;
}

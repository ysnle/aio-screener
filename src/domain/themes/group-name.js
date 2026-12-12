// The one name a sentence gives a theme or sector group. A group is its member stocks; its short name (the label before
// the slash, "크립토/블록체인" → "크립토") said as a subject reads as the asset when that word is also an asset's: 12/11 the
// face said "크립토가 급락했지만 S&P 500은 오른 날입니다" while the theme's nine stocks fell (median -6.48%) and bitcoin
// rose 0.12%. Such a name is said as the related stocks ("크립토 관련주"). The asset words come from the market instrument
// table (its rate, currency, commodity and coin rows and their kind names) plus the class words that table has no row for.
import { MARKET_INSTRUMENTS, INSTRUMENT_KINDS } from '../instruments/market-instruments.js';

const ASSET_KINDS = Object.freeze(['rate', 'fx', 'commodity', 'crypto']);
const CLASS_WORDS = Object.freeze(['크립토', '암호화폐', '가상자산', '채권', '국채', '에너지', '원유', '달러']);
const fold = (word) => String(word || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const ASSET_WORDS = new Set([
  ...MARKET_INSTRUMENTS.filter((row) => ASSET_KINDS.includes(row.kind)).flatMap((row) => [row.label, ...row.names]),
  ...ASSET_KINDS.map((kind) => INSTRUMENT_KINDS[kind]),
  ...CLASS_WORDS
].map(fold));

/** Whether a word names an asset (a price) rather than a group of stocks: "크립토", "금", "원유", "채권". */
export const isAssetWord = (word) => ASSET_WORDS.has(fold(word));

/** A group label's short name: "AI 인프라/데이터센터" → "AI 인프라". */
export const groupShortName = (label) => String(label || '').split('/')[0].trim();

/** The group as a sentence subject: its short name, or "<name> 관련주" when the name is an asset word. */
export function groupSubjectName(label) {
  const short = groupShortName(label);
  return short && isAssetWord(short) ? `${short} 관련주` : short;
}

/** The group's stocks as a phrase ("반도체 종목들", "크립토 관련주"), for "…과 함께 내렸습니다". */
export function groupStocksName(label) {
  const short = groupShortName(label);
  if (!short) return '';
  return isAssetWord(short) ? `${short} 관련주` : `${short} 종목들`;
}

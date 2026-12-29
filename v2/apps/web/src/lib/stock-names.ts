// Additional search terms belong to a specific registered listing. Never invert
// this table to guess a ticker. Only the current registry can resolve a choice.
type Listing = { readonly symbol: string; readonly name: string };
const names = new Map<string, readonly [string, ...string[]]>([
  ['2454.TW', ['MediaTek', '미디어텍']],
  ['285A.T', ['Kioxia Holdings', '키옥시아', '키옥시아홀딩스']],
  ['6702.T', ['후지쯔', 'Fujitsu']],
  ['8035.T', ['Tokyo Electron', '도쿄일렉트론']],
  ['BCS', ['Barclays', '바클레이스']],
  ['CNI', ['Canadian National Railway', '캐나디안내셔널철도']],
  ['FANUY', ['화낙', 'FANUC']],
  ['HONA', ['Honeywell Aerospace', '허니웰에어로스페이스']],
  ['IBN', ['ICICI은행', 'ICICI Bank']],
  ['NVS', ['노바티스', 'Novartis']],
  ['SMFG', ['Sumitomo Mitsui FG', '스미토모미쓰이금융그룹']],
  ['SNY', ['사노피', 'Sanofi']],
  ['VYLR', ['Vylor', '바일러']],
  ['XNDU', ['Xanadu Quantum', '재너두퀀텀', '자나두퀀텀']],
  ['TSM', ['TSMC', '대만반도체', '티에스엠씨']],
  ['NVDA', ['엔비디아', 'NVIDIA']],
  ['AAPL', ['애플', 'Apple']],
  ['MSFT', ['마이크로소프트', 'Microsoft']],
  ['AVGO', ['브로드컴', 'Broadcom']],
  ['AMZN', ['아마존', 'Amazon']],
  ['TSLA', ['테슬라', 'Tesla']],
  ['PLTR', ['팔란티어', 'Palantir']],
  ['INTC', ['인텔', 'Intel']],
  ['MU', ['마이크론', 'Micron']],
  ['GOOG', ['알파벳 C', 'Google', '구글']],
  ['GOOGL', ['알파벳', 'Google', '구글']],
]);
const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '');
export function stockNameMatches(row: Listing, query: string, exact = false): boolean {
  const q = normalize(query);
  if (!q) return false;
  const aliases = names.get(row.symbol);
  const candidates = aliases?.[0] === row.name ? aliases : [row.name];
  return candidates.some(name => exact ? normalize(name) === q : normalize(name).includes(q));
}

export function resolveStockName(rows: readonly Listing[], query: string) {
  const key = query.trim().toUpperCase();
  const byTicker = rows.find(r => r.symbol === key);
  if (byTicker) return byTicker;
  const matches = rows.filter(r => stockNameMatches(r, key, true));
  return matches.length === 1 ? matches[0] : undefined;
}

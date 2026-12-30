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

// Resolve complete mentions in reading order, never arbitrary substrings of a company name.
const ambiguous = new Set('AI MA RSI EPS GDP FCF ROE ETF GDP PER PEG DCF IPO CPI USD KRW VIX CEO GPU CPU IT US KR FOMC SEC SOX SMA EMA MACD RSI TTM EV PE DXY ETF ALL ON NOW FOR AN ARE BE CAN AT OR GO IS IT BY IN OF TO AND THE'.split(' '));

export function mentionedListings<T extends Listing>(text: string, rows: readonly T[]): T[] {
  const index = new Map<string, T | null>();
  const add = (term: string, row: T) => {
    const key = term.trim().toUpperCase();
    if (key.length < 2 || ambiguous.has(key)) return;
    if (!index.has(key)) index.set(key, row);
    else if (index.get(key) !== row) index.set(key, null);
  };
  for (const row of rows) {
    add(row.symbol, row);
    add(row.name, row);
    const aliases = names.get(row.symbol);
    if (aliases?.[0] === row.name) for (const name of aliases) add(name, row);
    index.set('$' + row.symbol.toUpperCase(), row);
  }
  const hits = new Set<T>();
  const tokens = text.toUpperCase().match(/\$?[A-Z0-9가-힣]+(?:[.-][A-Z0-9]+)*/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    for (let size = Math.min(5, tokens.length - i); size > 0; size--) {
      const token = tokens.slice(i, i + size).join(' ');
      const key = token.replace(/(에서|이랑|하고|으로|이란|에는|에도|보다|의|을|를|과|와|은|는|이|가|도|에|랑)$/, '');
      const row = index.has(token) ? index.get(token) : index.get(key);
      if (row) {
        hits.add(row);
        i += size - 1;
        break;
      }
    }
  }
  return [...hits];
}

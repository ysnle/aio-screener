// Properties over generated inputs for the shared helpers every screen leans on. Each one states an invariant the
// code relied on without saying so; a failure prints the seed and the smallest failing input (scripts/lib/property.mjs).
import { cartesian, exhaust, forAll, gen, report } from '../lib/property.mjs';
import { thresholdDigits, quantileSorted, median, mean, stdev } from '../../src/domain/shared/number.js';
import { issuerNameMentioned, issuerNeedle, issuerPrefilterText, resolveNewsIssuers } from '../../src/domain/news/stories.js';
import { keywordHit, keywordMatcher, matchedKeywords } from '../../src/domain/news/keyword-match.js';
import { stableHash, stableHashAsync } from '../../src/data/contracts/screener.js';
import { buildCloseSeries } from '../../src/domain/market/session/close-series.js';
import { coalesceMicrotask } from '../../src/platform/lifecycle.js';

const NAMES = ['Nvidia', 'Apple', 'Block', 'Visa', 'Target', 'Arm', 'Lowe\'s', 'Goldman Sachs', '엔비디아', '삼성전자', '하이닉스', 'TSMC', 'Meta Platforms', 'AT&T', 'ſtrange', 'Snap'];
const WORDS = ['Nvidia', 'nvidia', 'NVIDIA', 'Apple', 'apple pie', 'Block', 'block-level', 'Visa', 'visa rules', 'price target', 'Target Corporation', 'Arm', 'arm', 'Lowe’s', 'Lowe\'s',
  'Goldman Sachs says', '엔비디아에', '엔비디아발', '삼성전자가', 'SK하이닉스', 'TSMC는', 'Meta Platforms Inc', 'metal', 'AT&T shares', 'ſtrange', 'Snap stock', 'snapshot', '($NVDA)', '(NVDA)',
  'shares', 'earnings', 'Inc', ',', '.', '—', '주가', '실적'];
const sentence = gen.map(gen.array(gen.pick(WORDS), 0, 10), (words) => words.join(' '));

const jsonValue = (depth = 3) => (r, size) => {
  const leaf = gen.oneOf(gen.int(-1000, 1000), gen.float(-1e6, 1e6), gen.text('abc가나"\\\n{}[]:,', 8), gen.bool(), gen.constant(null));
  if (depth <= 0 || r.next() < 0.35) return leaf(r, size);
  if (r.next() < 0.5) return gen.array(jsonValue(depth - 1), 0, 4)(r, size);
  const keys = gen.array(gen.text('abzKQ_가', 4), 0, 4)(r, size);
  return Object.fromEntries(keys.map((key) => [key, jsonValue(depth - 1)(r, size)]));
};

export default async function run({ fail }) {
  const results = [];

  // P2791 class: a value printed beside a threshold sits on the same side of it as the raw value (or on it only when
  // equal), unless the widest allowed precision still cannot separate them.
  results.push(forAll('threshold display keeps the side', gen.record({
    thresholds: gen.array(gen.pick([0, 0.5, 1, 2, 3, 5, 20, 25, 30, 40, 50, 70, 80, 100, -2, -5, 4.5, 1350]), 1, 3),
    offset: gen.pick([0, 1e-9, -1e-9, 0.0004, -0.0004, 0.004, -0.004, 0.04, -0.04, 0.049, -0.049, 0.05, -0.05, 0.051, 0.4, -0.4, 0.49, 0.5, -0.5, 0.51, 3.3, -7.7]),
    digits: gen.int(0, 2)
  }), ({ thresholds, offset, digits }) => {
    const value = thresholds[0] + offset;
    const maxDigits = digits + 2;
    const used = thresholdDigits(value, thresholds, digits, maxDigits);
    if (!(used >= digits && used <= maxDigits)) return `digits ${used} outside ${digits}..${maxDigits}`;
    if (used === maxDigits) return true;
    const shown = Number(value.toFixed(used));
    // The rule's own tolerance: within 1e-9 (relative) of a line counts as on it (float noise from arithmetic).
    const side = (x, line) => (Math.abs(x - line) <= 1e-9 * Math.max(1, Math.abs(line)) ? 0 : Math.sign(x - line));
    for (const threshold of thresholds) {
      if (side(shown, threshold) !== side(value, threshold)) return `value ${value} prints ${shown} against ${threshold} with ${used} digits`;
    }
    return true;
  }, { runs: 2000 }));

  // Quantiles: inside the range, monotone in p, and the median is the 0.5 quantile.
  results.push(forAll('quantile is bounded and monotone', gen.record({ values: gen.array(gen.float(-1000, 1000), 1, 30), p: gen.float(0, 1), q: gen.float(0, 1) }), ({ values, p, q }) => {
    const sorted = [...values].sort((a, b) => a - b);
    const lo = Math.min(Math.abs(p), Math.abs(q)), hi = Math.max(Math.abs(p), Math.abs(q));
    const a = quantileSorted(sorted, lo), b = quantileSorted(sorted, hi);
    if (a < sorted[0] - 1e-9 || b > sorted[sorted.length - 1] + 1e-9) return `outside the range: ${a}, ${b}`;
    if (a > b + 1e-9) return `not monotone: q(${lo})=${a} > q(${hi})=${b}`;
    if (Math.abs(quantileSorted(sorted, 0.5) - median(values)) > 1e-9) return 'median differs from the 0.5 quantile';
    const m = mean(values), sd = stdev(values);
    return m >= sorted[0] - 1e-9 && m <= sorted[sorted.length - 1] + 1e-9 && sd >= 0 || `mean ${m} or deviation ${sd} out of range`;
  }, { runs: 800 }));

  // The issuer prefilter is exact: it may only reject a text the full matcher rejects too. (The news model skips the
  // matcher on the prefilter's word, for every article against every registry name.)
  results.push(exhaust('issuer prefilter never rejects a mention', cartesian({ name: NAMES, a: WORDS, b: WORDS }), ({ name, a, b }) => {
    const text = `${a} ${b}`;
    const needle = issuerNeedle(name);
    if (needle === null || issuerPrefilterText(text).includes(needle)) return true;
    return !issuerNameMentioned(text, name, 'SYM') || `prefilter rejects "${text}" for "${name}" but the matcher accepts it`;
  }));

  // The per-article answer cache is transparent: the same article asked twice, or as a fresh equal object, answers the same.
  const registry = { NVDA: { en: 'Nvidia', kr: '엔비디아' }, AAPL: { en: 'Apple', kr: '애플' }, SQ: { en: 'Block', kr: '블록' }, V: { en: 'Visa', kr: '비자' },
    TGT: { en: 'Target', kr: '타깃' }, GS: { en: 'Goldman Sachs', kr: '골드만삭스' }, '000660.KS': { en: 'SK hynix', kr: 'SK하이닉스', alt: ['하이닉스'] }, TSM: { en: 'TSMC', kr: 'TSMC' } };
  results.push(forAll('issuer answers do not depend on the cache', gen.record({ title: sentence, desc: sentence, candidates: gen.array(gen.pick(['TSM', 'GS', '$V', 'Block', 'visa', 'XXXX']), 0, 3) }), ({ title, desc, candidates }) => {
    const row = { title, desc };
    const first = resolveNewsIssuers(row, candidates, registry);
    const again = resolveNewsIssuers(row, candidates, registry);
    const fresh = resolveNewsIssuers({ title, desc }, candidates, registry);
    const other = resolveNewsIssuers(row, [], registry); // another question about the same object must not reuse the answer
    const plain = resolveNewsIssuers({ title, desc }, [], registry);
    const key = (list) => list.join(','); // order counts: callers keep the first five, candidates first
    const againKey = key(again);
    first.push('MUTATED'); again.push('MUTATED'); // a caller's change to its copy must not reach the cache
    const afterMutation = resolveNewsIssuers(row, candidates, registry);
    if (againKey !== key(fresh)) return `cached ${againKey} vs fresh ${key(fresh)}`;
    if (key(afterMutation) !== key(fresh)) return `after a caller mutation ${key(afterMutation)} vs fresh ${key(fresh)}`;
    return key(other) === key(plain) || `candidate change reused the answer: ${key(other)} vs ${key(plain)}`;
  }, { runs: 600 }));

  // A compiled keyword matcher answers exactly what the keyword rule answers one keyword at a time, also on a repeat.
  const KEYWORDS = ['ai', 'rate', 'tax', 'nfl', '금리', '금', '위기', 'price target', 'could reach $', 'meta', 's&p 500', '상향', ''];
  const matcher = keywordMatcher(KEYWORDS);
  const texts = gen.map(gen.array(gen.pick(['AI', 'said', 'corporate', 'rate', 'rates', 'taxi', 'tax', 'inflation', 'NFL', '금리가', '금', '분위기', '위기', 'price  target', 'could reach $100',
    'metal', 'Meta', 'S&P 500', '상향식', '상향', ',', '.']), 0, 8), (words) => words.join(' '));
  results.push(forAll('keyword matcher equals the keyword rule', texts, (text) => {
    const expected = KEYWORDS.some((keyword) => keywordHit(text.toLowerCase(), keyword));
    if (matcher(text) !== expected || matcher(text) !== expected) return `matcher ${matcher(text)} vs rule ${expected} for "${text}"`;
    return matchedKeywords(text, KEYWORDS).length > 0 === expected || 'matchedKeywords disagrees';
  }, { runs: 800 }));

  // The chunked hash is the same function as the one-shot hash, whatever the chunk size.
  for (const workPerChunk of [1, 7, 4096]) {
    const failures = [];
    for (let index = 0; index < 150; index += 1) {
      const message = forAll('hash', jsonValue(), () => true, { runs: 1, seed: 9000 + index });
      if (message) failures.push(message);
    }
    let mismatch = null;
    for (let index = 0; index < 150 && !mismatch; index += 1) {
      let value;
      forAll('draw', jsonValue(), (input) => { value = input; return true; }, { runs: 1, seed: 9000 + index });
      const chunked = await stableHashAsync(value, { yieldImpl: () => Promise.resolve(), workPerChunk });
      if (chunked !== stableHash(value)) mismatch = `stableHashAsync(${workPerChunk}) differs from stableHash for ${JSON.stringify(value).slice(0, 300)}`;
    }
    results.push(mismatch, ...failures);
  }
  // Key order never changes the hash; a changed leaf does.
  results.push(forAll('hash ignores key order', gen.record({ a: jsonValue(2), b: jsonValue(2), c: jsonValue(2) }), ({ a, b, c }) => {
    if (stableHash({ a, b, c }) !== stableHash({ c, b, a })) return 'key order changed the hash';
    return stableHash({ a, b, c: [c, 1] }) !== stableHash({ a, b, c: [c, 2] }) || 'a changed leaf kept the hash';
  }, { runs: 300 }));

  // A close series handed out is the caller's own copy: changing it never changes what the next caller reads.
  results.push(forAll('close series copies are independent', gen.record({ start: gen.isoDate('2026-03-02', 200), closes: gen.array(gen.float(10, 6000), 3, 40) }), ({ start, closes }) => {
    const history = closes.map((close, index) => ({ date: new Date(Date.parse(`${start}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10), spx: Math.abs(close) + 1 }));
    const first = buildCloseSeries(history, 'spx');
    const snapshot = JSON.stringify(first);
    for (const point of first) point.value = -1;
    first.length = 0;
    const second = buildCloseSeries(history, 'spx');
    if (JSON.stringify(second) !== snapshot) return 'a caller mutation reached the memo';
    for (let index = 1; index < second.length; index += 1) if (!(second[index - 1].date < second[index].date)) return `dates not strictly ascending at ${index}`;
    return second.every((point) => point.value > 0) || 'a non-positive close was admitted';
  }, { runs: 300 }));

  // Coalescing: any burst of calls before the microtask runs the function once, with the last arguments.
  for (const burst of [1, 2, 5, 40]) {
    const calls = [];
    const coalesced = coalesceMicrotask((value) => { calls.push(value); });
    for (let index = 0; index < burst; index += 1) coalesced(index);
    await Promise.resolve(); await Promise.resolve();
    if (calls.length !== 1 || calls[0] !== burst - 1) results.push(`coalesceMicrotask: burst ${burst} ran ${calls.length} times with ${calls}`);
    coalesced('later');
    await Promise.resolve(); await Promise.resolve();
    if (calls.length !== 2 || calls[1] !== 'later') results.push(`coalesceMicrotask: a call after the flush did not run (burst ${burst})`);
  }

  report(fail, results);
}

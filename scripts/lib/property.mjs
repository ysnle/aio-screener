// Property checks without a dependency (cloud sessions start with no node_modules): a seeded generator, a runner
// that reports the smallest failing input it can find, and an exhaustive runner for finite domains.
//
//   forAll('name', gen.record({ value: gen.float(-5, 5) }), ({ value }) => value === value, { runs: 400 })
//   exhaust('name', cartesian({ a: [1, 2], b: ['x', 'y'] }), ({ a, b }) => ...)
//
// A property returns true/undefined to pass, false or a string (the reason) to fail, or throws. Every run is
// reproducible: the same seed draws the same inputs on every machine, and a failure prints the seed and the input.

/** mulberry32: 32-bit state, full period, good enough to spread test inputs. */
export function rng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (list) => list[Math.floor(next() * list.length)] };
}

// A generator is (random, size) => value; `size` in [0, 1] scales how large or awkward the value may be, so the runner
// can look for a smaller failing input by lowering it.
export const gen = {
  constant: (value) => () => value,
  bool: () => (r) => r.next() < 0.5,
  int: (lo, hi) => (r, size = 1) => { const span = Math.max(0, Math.round((hi - lo) * size)); return lo + r.int(0, span); },
  float: (lo, hi) => (r, size = 1) => { const mid = lo <= 0 && hi >= 0 ? 0 : lo; return mid + (lo + r.next() * (hi - lo) - mid) * Math.max(size, 0.02); },
  pick: (list) => (r) => r.pick(list),
  oneOf: (...generators) => (r, size) => r.pick(generators)(r, size),
  /** Numbers that crowd a boundary: exactly on it, one ulp-ish step off, half a display unit off, and ordinary values. */
  near: (boundaries, { spread = 5 } = {}) => (r) => {
    const base = r.pick(boundaries);
    const offset = r.pick([0, 1e-12, -1e-12, 1e-9, -1e-9, 0.0004, -0.0004, 0.004, -0.004, 0.04, -0.04, 0.049, -0.049, 0.05, -0.05, 0.051, -0.051, 0.4, -0.4, 0.49, -0.49, 0.5, -0.5, 0.51, -0.51]);
    return r.next() < 0.75 ? base + offset : base + (r.next() * 2 - 1) * spread;
  },
  array: (item, minLength = 0, maxLength = 12) => (r, size = 1) => {
    const length = minLength + r.int(0, Math.max(0, Math.round((maxLength - minLength) * size)));
    return Array.from({ length }, () => item(r, size));
  },
  record: (shape) => (r, size) => Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, value(r, size)])),
  tuple: (...items) => (r, size) => items.map((item) => item(r, size)),
  map: (generator, fn) => (r, size) => fn(generator(r, size)),
  /** An ISO date `days` around `anchor` (UTC calendar days, so every weekday, month end and year end comes up). */
  isoDate: (anchor = '2026-06-15', days = 800) => (r, size = 1) => {
    const offset = r.int(-Math.round(days * size), Math.round(days * size));
    return new Date(Date.parse(`${anchor}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
  },
  /** A string from an alphabet (ASCII letters, Hangul, digits, punctuation by default). */
  text: (alphabet = 'abcXYZ 가나다라0123456789.,$()-\'’', maxLength = 40) => (r, size = 1) => {
    const length = r.int(0, Math.max(1, Math.round(maxLength * size)));
    let out = '';
    for (let i = 0; i < length; i += 1) out += alphabet[r.int(0, alphabet.length - 1)];
    return out;
  }
};

const show = (value) => { try { return JSON.stringify(value, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v)); } catch (_) { return String(value); } };
function verdict(property, input) {
  try {
    const out = property(input);
    return out === false ? 'returned false' : typeof out === 'string' ? out : null;
  } catch (error) { return `threw ${error?.message || error}`; }
}

/**
 * Runs `property` on `runs` generated inputs. Returns null when all pass, else a message with the seed, the first failing
 * input and the smallest failing input found by redrawing at lower sizes.
 */
export function forAll(name, generator, property, { runs = 300, seed = 20261130 } = {}) {
  for (let index = 0; index < runs; index += 1) {
    const size = Math.min(1, 0.1 + index / (runs * 0.6));
    const input = generator(rng(seed + index * 7919), size);
    const reason = verdict(property, input);
    if (!reason) continue;
    let smallest = { input, reason };
    for (const smaller of [0.02, 0.05, 0.1, 0.2, 0.4]) {
      if (smaller >= size) break;
      let found = null;
      for (let attempt = 0; attempt < 200 && !found; attempt += 1) {
        const candidate = generator(rng(seed + 1000003 + attempt * 104729), smaller);
        const why = verdict(property, candidate);
        if (why) found = { input: candidate, reason: why };
      }
      if (found) { smallest = found; break; }
    }
    return `${name}: ${smallest.reason} (seed ${seed}, run ${index}) input ${show(smallest.input).slice(0, 600)}`;
  }
  return null;
}

/** Every combination of the listed values: cartesian({ a: [1, 2], b: ['x'] }) → [{a:1,b:'x'},{a:2,b:'x'}]. */
export function cartesian(domains) {
  let out = [{}];
  for (const [key, values] of Object.entries(domains)) out = out.flatMap((row) => values.map((value) => ({ ...row, [key]: value })));
  return out;
}

/** Checks `property` on every input of a finite domain: a proof over that domain, or the first counterexample. */
export function exhaust(name, inputs, property) {
  let count = 0;
  for (const input of inputs) {
    count += 1;
    const reason = verdict(property, input);
    if (reason) return `${name}: ${reason} (case ${count}) input ${show(input).slice(0, 600)}`;
  }
  return count ? null : `${name}: empty domain`;
}

/** Runs a list of [message-or-null] results through the unit runner's fail(). */
export function report(fail, results) {
  for (const message of results) if (message) fail(message);
}

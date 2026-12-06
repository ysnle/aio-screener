// Finds a render that hands a repaint of itself to an async loader without src/ui/behaviors/coalesced-repaint.js.
// Such a callback is joined once per render while the load is pending, so the arrival repaints once per render made
// meanwhile, and each repaint joins the loads still pending: renders doubled with each arrival (ticker deep link,
// 2026-12-06). What it matches, inside the body of a function F (`function F(` or `const F = (...) => {`):
//   (a) a statement that calls a loader (LOADER below) and contains an arrow function and a direct call `F(`;
//   (b) a closure `const C = (...) => ...` whose body calls `F(`, when C appears in a statement that calls a loader.
// A statement or closure that goes through `coalescedRepaint(` is not matched, nor is F when F is itself a loader (a
// bounded retry). A repaint of another name (a page's `rerenderPortfolio`) and user-event handlers (no loader in the
// statement) are outside the scan.
const LOADER_NAME = String.raw`(?!requestAnimationFrame|requestIdleCallback|requestSubmit|requestFullscreen|requestPointerLock)(?:request[A-Z]\w*|refresh[A-Z]\w*|companySideArtifact|ensureArtifact|fundingChainFor|loadTeachArtifacts|loadFundamentalAnalysis|paintTickerBrief|paintNewsBriefs|readMarketRegime)`;
export const LOADER = new RegExp(String.raw`\b${LOADER_NAME}\s*\(`);
const IS_LOADER = new RegExp(`^${LOADER_NAME}$`);

// Code positions only: strings, template text and comments are blanked (same length) so braces and names inside them
// do not count. Template `${...}` stays code.
export function codeOnly(source) {
  const out = source.split('');
  const stack = []; // 'tpl' frames and brace depths of the `${` that opened them
  let i = 0;
  const blank = (from, to) => { for (let k = from; k < to; k += 1) if (out[k] !== '\n') out[k] = ' '; };
  let depth = 0;
  const inTemplate = () => stack.length && stack[stack.length - 1].mode === 'tpl';
  while (i < source.length) {
    const ch = source[i];
    if (inTemplate()) {
      const start = i;
      while (i < source.length && source[i] !== '`' && !(source[i] === '$' && source[i + 1] === '{')) i += source[i] === '\\' ? 2 : 1;
      blank(start, i);
      if (source[i] === '`') { stack.pop(); i += 1; continue; }
      if (source[i] === '$') { stack.push({ mode: 'expr', depth }); depth += 1; i += 2; continue; }
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') { const end = source.indexOf('\n', i); const stop = end < 0 ? source.length : end; blank(i, stop); i = stop; continue; }
    if (ch === '/' && source[i + 1] === '*') { const end = source.indexOf('*/', i + 2); const stop = end < 0 ? source.length : end + 2; blank(i, stop); i = stop; continue; }
    if (ch === '\'' || ch === '"') {
      const start = i; i += 1;
      while (i < source.length && source[i] !== ch && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1;
      i += 1; blank(start + 1, i - 1); continue;
    }
    if (ch === '`') { stack.push({ mode: 'tpl' }); i += 1; continue; }
    if (ch === '{') depth += 1;
    if (ch === '}') {
      const top = stack[stack.length - 1];
      if (top && top.mode === 'expr' && depth - 1 === top.depth) { stack.pop(); depth -= 1; i += 1; continue; }
      depth -= 1;
    }
    i += 1;
  }
  return out.join('');
}

const matchClose = (code, open) => {
  const pair = { '{': '}', '(': ')' }[code[open]];
  let depth = 0;
  for (let i = open; i < code.length; i += 1) {
    if (code[i] === code[open]) depth += 1;
    else if (code[i] === pair && --depth === 0) return i;
  }
  return code.length;
};

// The statement from `at` to its `;` (or line end) at bracket depth 0.
function statementEnd(code, at) {
  let depth = 0;
  for (let i = at; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === '(' || ch === '{' || ch === '[') depth += 1;
    else if (ch === ')' || ch === '}' || ch === ']') { if (depth === 0) return i; depth -= 1; }
    else if (depth === 0 && (ch === ';' || ch === '\n')) return i;
  }
  return code.length;
}

/** Offending lines of one file: [{ line, fn, kind, text }]. */
export function scanSelfRepaint(source) {
  const code = codeOnly(source);
  const lineOf = (index) => code.slice(0, index).split('\n').length;
  const found = [];
  const fns = [];
  for (const m of code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
    const params = m.index + m[0].length - 1;
    const brace = code.indexOf('{', matchClose(code, params));
    if (brace > 0) fns.push({ name: m[1], start: brace, end: matchClose(code, brace) });
  }
  for (const m of code.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/g)) {
    const brace = m.index + m[0].length - 1;
    fns.push({ name: m[1], start: brace, end: matchClose(code, brace) });
  }
  const seen = new Set();
  const report = (index, fn, kind) => {
    const line = lineOf(index);
    const key = `${line}|${fn}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ line, fn, kind, text: source.split('\n')[line - 1].trim().slice(0, 160) });
  };
  for (const fn of fns) {
    // A loader that asks again after a failure (portfolio.js requestHoldingQuotes) is a bounded retry, not a repaint.
    if (IS_LOADER.test(fn.name)) continue;
    const body = code.slice(fn.start, fn.end);
    const self = new RegExp(`(?<![\\w$.])${fn.name.replace(/\$/g, '\\$')}\\s*\\(`);
    // Statements in this body that call a loader.
    const loaderStatements = [];
    for (const m of body.matchAll(new RegExp(LOADER.source, 'g'))) {
      let begin = body.lastIndexOf('\n', m.index) + 1;
      const end = statementEnd(body, m.index);
      loaderStatements.push({ index: fn.start + m.index, text: body.slice(begin, end + 1) });
    }
    for (const statement of loaderStatements) {
      if (/=>/.test(statement.text) && self.test(statement.text) && !/coalescedRepaint\s*\(/.test(statement.text)) report(statement.index, fn.name, 'inline');
    }
    for (const m of body.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>\s*/g)) {
      const name = m[1];
      if (name === fn.name) continue;
      const after = m.index + m[0].length;
      const closure = body[after] === '{' ? body.slice(after, matchClose(body, after) + 1) : body.slice(after, statementEnd(body, after));
      if (!self.test(closure)) continue;
      const used = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
      if (loaderStatements.some((statement) => used.test(statement.text))) report(fn.start + m.index, fn.name, `closure ${name}`);
    }
  }
  return found;
}

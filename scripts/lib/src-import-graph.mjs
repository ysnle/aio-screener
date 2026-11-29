// The import graph of src/ (static and dynamic relative imports), and the two rules read from it: which layer may
// import which (architecture/layer-dependencies.json) and that no static import cycle exists. One reader for the
// architecture gate; chunks are build output and are left out.
import fs from 'node:fs';
import path from 'node:path';

const IMPORT = /(?:^|[\s;])(?:import|export)\s+(?:[^'"()]*?\sfrom\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

/** { files, edges: [{ from, to, dynamic }] } with repo-relative posix paths. `read` is injectable for fixtures. */
export function srcImportGraph(root, { files = null, read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8') } = {}) {
  const list = files || fs.readdirSync(path.join(root, 'src'), { recursive: true })
    .map((file) => `src/${String(file).replace(/\\/g, '/')}`)
    .filter((file) => file.endsWith('.js') && !file.startsWith('src/chunks/'));
  const known = new Set(list);
  const edges = [];
  for (const from of list) {
    for (const match of read(from).matchAll(IMPORT)) {
      const spec = match[1] || match[2];
      if (!spec.startsWith('.')) continue;
      const to = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec.split('?')[0]));
      if (known.has(to)) edges.push({ from, to, dynamic: Boolean(match[2]) });
    }
  }
  return { files: list, edges };
}

const layerOf = (file) => file.split('/')[1];

/**
 * Edges the layer table does not allow. `rules.layers[layer]` lists what that layer may import besides itself: a layer
 * name, a path prefix inside one ("data/contracts"), or "*". `rules.exceptions` are exact { from, to } edges kept with a
 * reason; one that no longer exists is reported too, so the list only shrinks.
 */
export function layerViolations(graph, rules) {
  const allowed = (from, to) => {
    const own = layerOf(from);
    if (own === layerOf(to)) return true;
    const list = rules.layers[own];
    if (!list) return false;
    return list.some((entry) => entry === '*' || entry === layerOf(to) || to.startsWith(`src/${entry}/`));
  };
  const excepted = new Map((rules.exceptions || []).map((row) => [`${row.from} -> ${row.to}`, false]));
  const violations = [];
  for (const { from, to } of graph.edges) {
    if (allowed(from, to)) continue;
    const key = `${from} -> ${to}`;
    if (excepted.has(key)) excepted.set(key, true); else violations.push(key);
  }
  const stale = [...excepted].filter(([, seen]) => !seen).map(([key]) => key);
  return { violations: [...new Set(violations)].sort(), stale };
}

/** Static import cycles as arrays of files (strongly connected components larger than one file). */
export function staticCycles(graph) {
  const out = new Map(graph.files.map((file) => [file, []]));
  for (const edge of graph.edges) if (!edge.dynamic && edge.from !== edge.to) out.get(edge.from).push(edge.to);
  let counter = 0;
  const index = new Map(); const low = new Map(); const stack = []; const onStack = new Set(); const cycles = [];
  // Iterative Tarjan: the deepest chains in src/ are long enough to matter for a recursive walk on a small stack.
  for (const start of graph.files) {
    if (index.has(start)) continue;
    const work = [[start, 0]];
    while (work.length) {
      const frame = work[work.length - 1];
      const [node] = frame;
      if (frame[1] === 0) { index.set(node, counter); low.set(node, counter); counter++; stack.push(node); onStack.add(node); }
      const next = out.get(node)[frame[1]];
      if (next !== undefined) {
        frame[1]++;
        if (!index.has(next)) work.push([next, 0]);
        else if (onStack.has(next)) low.set(node, Math.min(low.get(node), index.get(next)));
        continue;
      }
      work.pop();
      if (work.length) { const parent = work[work.length - 1][0]; low.set(parent, Math.min(low.get(parent), low.get(node))); }
      if (low.get(node) === index.get(node)) {
        const component = [];
        let member;
        do { member = stack.pop(); onStack.delete(member); component.push(member); } while (member !== node);
        if (component.length > 1) cycles.push(component.sort());
      }
    }
  }
  return cycles;
}

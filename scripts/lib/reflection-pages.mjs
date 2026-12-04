// The page analysis of scripts/ci-reflection-sweep-check.mjs: turns the DOM tier's rendered routes
// (scripts/lib/reflection-dom.mjs) into I8 pairs (block vs block vs the screen's AI reading packet vs the chat's
// close-basis context and typed evidence), I9 verdicts on the 종목 passes, render-throw cells, and the per-route coverage
// table with the uncovered list (each block with its owner file:line and why the node runtime cannot read it).
import { factKey, comparePair } from './reflection-facts.mjs';
import { absenceVerdict, ABSENCE_BLOCKS } from './reflection-coverage.mjs';

const LOADING = /불러오는 중|확인 중\.\.\.|로드 중|기다리는 중|loading/i;
// Block ids are matched by fragment on purpose (stock-chart-canvas, home-sparkline, quote-strip): these are id parts, not
// words, so a substring test is the intent and no word boundary applies.
const idHas = (fragments) => ({ test: (id) => fragments.some((part) => String(id).includes(part)) });
const NETWORK_BLOCK = idHas(['hero-price', 'hero-chg', 'hero-ext', 'hero-spark', 'hero-valuation', 'cross-assets', 'live-', 'quote', 'llm-', 'ai-reading', 'chat']);
const CHART_FRAGMENTS = idHas(['chart', 'spark', 'canvas', 'radar', 'heatmap', 'treemap', 'graph', 'plot']);
const CHART_BLOCK = { test: (id) => CHART_FRAGMENTS.test(id) || String(id).endsWith('-map') };
// Blocks that own no printed text by design, each with the checkable reason (the DOM tier records tag and nesting).
export const UNCOVERED = Object.freeze({
  form: 'form control (input, select, button): holds the reader\'s input, prints no text by design',
  container: 'container: owns no text of its own, its text is in the nested blocks listed separately',
  retired: 'retired host: src/ui/components/page-flow.js renderNextSteps empties and hides every "-next" host (v59.68)',
  listbox: 'popup listbox: shown only while its combobox is open and typed into (src/ui/behaviors/listbox.js); browser tier',
  reading: 'the screen\'s AI reading: shown after its Worker call answers (network); browser tier'
});
const BY_ID = [[/^stock-chart-/, 'the 종목 chart slot: fills after the symbol\'s daily bars arrive (on-demand network fetch); browser tier'], [/-next$/, UNCOVERED.retired], [/^aio-listbox-\d+$/, UNCOVERED.listbox], [/-screen-reading$|^briefing-ai-analysis$/, UNCOVERED.reading]];
export const CHAT_OWNER = Object.freeze({
  'chat:context': 'src/app/bootstrap.js root._aioScreenBasisContext (the chat\'s screen-basis block)',
  'chat:evidence': 'src/ai/context/close-basis-evidence.js createCloseBasisEvidenceReader (typed close rows)'
});

/**
 * @param {object} input
 *   results        [{ clock, result: { routes: { route: [pass] } } }] from the DOM children
 *   extractor      createFactExtractor(...)
 *   packetsByRoute { route: [{ screen, lines }] } — the AI reading packets of the screens a route shows
 *   capMatrix      Map(sym → { segment, has:Set })
 * @returns {{ routes, checks, uncovered, absence, errors, pairsSample }}
 */
export function analysePages({ results, extractor, packetsByRoute = {}, capMatrix = new Map() }) {
  const routes = {};
  const checks = [];
  const absence = [];
  const errors = [];
  const pairSeen = new Map(); // signature → outcome (one count per distinct pair across variants and clocks)
  const stat = (route) => (routes[route] ||= { blocks: new Map(), driven: new Set(), inPairs: new Set(), pairs: 0, agree: 0, datedApart: 0, violations: 0, unresolved: 0, facts: 0, unresolvedMentions: 0, examples: [], unresolvedExamples: [], interactions: { views: 0, folds: 0, switches: 0 }, passes: 0, clocks: new Set(), chatFacts: 0, packetFacts: 0 });
  for (const { clock, result } of results) {
    if (!result?.routes) continue;
    for (const [route, passes] of Object.entries(result.routes)) {
      const s = stat(route);
      s.clocks.add(clock.id);
      const packetFacts = (packetsByRoute[route] || []).flatMap(({ screen, lines }) => extractor.extract(lines.join('\n'), { source: `packet:${screen}`, inheritDate: null }).facts.map((f) => ({ ...f, owner: `scripts/lib/screen-reading.mjs SCREEN_READING_SCREENS.${screen}` })));
      for (const pass of passes) {
        s.passes += 1;
        for (const k of Object.keys(s.interactions)) s.interactions[k] += pass.interactions?.[k] || 0;
        for (const error of pass.errors || []) errors.push({ route, subject: pass.subject, clock: clock.id, error });
        const chatFacts = pass.chat ? [
          ...extractor.extract(pass.chat.context || '', { source: 'chat:context', inheritDate: null }).facts.map((f) => ({ ...f, owner: CHAT_OWNER['chat:context'] })),
          ...extractor.fromEvidence(pass.chat.evidence || [], { source: 'chat:evidence' }).map((f) => ({ ...f, owner: CHAT_OWNER['chat:evidence'] }))
        ] : [];
        s.chatFacts += chatFacts.length; s.packetFacts += packetFacts.length;
        for (const variant of pass.variants || []) {
          const facts = [];
          for (const block of variant.blocks) {
            const held = s.blocks.get(block.id) || { owner: block.owner, texts: new Set(), hidden: true, media: 0, loading: true, form: !!block.form, nested: 0, model: false };
            if (block.text) { held.texts.add(block.text.slice(0, 200)); s.driven.add(block.id); if (!LOADING.test(block.text)) held.loading = false; }
            // A drawing read through its model (accessible name the chart code writes from its data) counts as read.
            if (block.model?.length) { held.model = true; s.driven.add(block.id); }
            held.hidden = held.hidden && block.hidden; held.media = Math.max(held.media, block.media || 0); held.nested = Math.max(held.nested, block.nested || 0);
            s.blocks.set(block.id, held);
            if (!block.text && !block.hover?.length && !block.model?.length) continue;
            const r = extractor.extract(block.text || '', { source: block.id });
            for (const f of r.facts) facts.push({ ...f, owner: block.owner });
            for (const hover of block.hover || []) for (const f of extractor.extract(hover, { source: `${block.id} [hover]` }).facts) facts.push({ ...f, owner: block.owner });
            for (const model of block.model || []) for (const f of extractor.extract(model, { source: `${block.id} [model]`, scoped: true }).facts) facts.push({ ...f, owner: block.owner });
            s.unresolvedMentions += r.unresolved.length;
          }
          s.facts += facts.length;
          const all = [...facts, ...chatFacts, ...packetFacts];
          const byKey = new Map();
          for (const f of all) { const key = factKey(f); if (!byKey.has(key)) byKey.set(key, []); byKey.get(key).push(f); }
          for (const [key, list] of byKey) {
            for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
              const a = list[i], b = list[j];
              if (a.source === b.source || a.source.split(' [')[0] === b.source.split(' [')[0]) continue;
              // Two non-page surfaces (packet vs chat) are not a page pair; one side is always a rendered block.
              if (/^(?:chat|packet):/.test(a.source) && /^(?:chat|packet):/.test(b.source)) continue;
              const outcome = comparePair(a, b);
              const [x, y] = [a, b].sort((p, q) => `${p.source}${p.value}`.localeCompare(`${q.source}${q.value}`));
              const signature = `${route}|${pass.subject || ''}|${key}|${x.source}|${x.value}|${x.date}|${y.source}|${y.value}|${y.date}`;
              if (pairSeen.has(signature)) continue;
              pairSeen.set(signature, outcome);
              s.pairs += 1;
              for (const f of [a, b]) if (!/^(?:chat|packet):/.test(f.source)) s.inPairs.add(f.source.split(' [')[0]);
              const example = { route, subject: pass.subject || undefined, clock: clock.id, variant: variant.variant, fact: key,
                A: `${x.owner} [${x.source}] = ${x.value}${x.unit}${x.date ? ` @${x.date}(${x.dateKind})` : ''} «${x.text}»`,
                B: `${y.owner} [${y.source}] = ${y.value}${y.unit}${y.date ? ` @${y.date}(${y.dateKind})` : ''} «${y.text}»` };
              if (outcome === 'agree') s.agree += 1;
              else if (outcome === 'dated-apart') s.datedApart += 1;
              else if (outcome === 'unresolved') { s.unresolved += 1; if (s.unresolvedExamples.length < 5) s.unresolvedExamples.push(example); }
              else { s.violations += 1; if (s.examples.length < 8) s.examples.push(example); }
              if (outcome !== 'unresolved') checks.push({ inv: 'I8', rule: `dom ${route}`, reader: 'rendered blocks / AI packet / chat context', ok: outcome !== 'violation', example });
            }
          }
        }
        // I9 on a 종목 pass: each capability the symbol lacks, as the page prints it (the last variant: folds open).
        if (route === 'ticker' && pass.subject && capMatrix.has(pass.subject)) {
          const blocks = pass.variants.at(-1)?.blocks || [];
          const has = capMatrix.get(pass.subject).has;
          for (const capability of Object.keys(ABSENCE_BLOCKS)) {
            if (has.has(capability)) continue;
            if (capability === 'nextEarnings' && /\.K[SQ]$/.test(pass.subject)) continue; // KR: no calendar, stated elsewhere
            const v = absenceVerdict(capability, blocks);
            if (!v) continue;
            const owners = ABSENCE_BLOCKS[capability].blocks.map((id) => `${id} ${blocks.find((b) => b.id === id)?.owner || '(not rendered)'}`).join(' ; ');
            absence.push({ route, symbol: pass.subject, segment: capMatrix.get(pass.subject).segment, capability, clock: clock.id, ...v, owners });
            if (v.verdict === 'silent' || v.verdict === 'wrong') checks.push({ inv: 'I9', rule: `${capability} absent: ${v.verdict === 'silent' ? 'silent blank' : 'wrong fallback'} on 종목`, reader: owners, ok: false, example: { symbol: pass.subject, clock: clock.id, text: v.text, owners } });
            else checks.push({ inv: 'I9', rule: `${capability} absent: stated on 종목`, reader: owners, ok: true });
          }
        }
      }
    }
  }
  // One cell per distinct error (its first two stack lines, first route seen): a listener that throws on every repaint, on every
  // route it stays registered on and at every clock, is one defect.
  const seenErrors = new Set();
  for (const e of errors.filter((x) => { const k = `${x.error.split(' | ').slice(0, 2).join('|')}`; if (seenErrors.has(k)) return false; seenErrors.add(k); return true; })) checks.push({ inv: 'R', rule: 'block renderer throws', reader: (/\((?:file:\/\/\/)?[^)]*?(src\/[^):]+:\d+)/.exec(e.error) || [])[1] || 'runtime', ok: false, example: { route: e.route, clock: e.clock, error: e.error.slice(0, 260) } });
  // Coverage per route and the uncovered list.
  const uncovered = [];
  // One element can sit under two routes (theme-detail's native sections live in page-themes): read on one, it is covered.
  const readOn = new Map();
  for (const [route, s] of Object.entries(routes)) for (const [id, held] of s.blocks) if (held.texts.size || held.model) { if (!readOn.has(id)) readOn.set(id, route); }
  for (const [route, s] of Object.entries(routes)) {
    for (const [id, held] of s.blocks) {
      const texts = [...held.texts];
      if (!texts.length && !held.model && readOn.has(id)) continue;
      let reason = null;
      if (!texts.length && held.model) reason = null; // read through its drawing's model
      else if (!texts.length) {
        const named = BY_ID.find(([re]) => re.test(id))?.[1] || null;
        reason = held.form ? UNCOVERED.form
          : named ? named
          : held.nested ? UNCOVERED.container
          : NETWORK_BLOCK.test(id) ? 'needs a network fetch the node tier does not make (live quote, AI call, proxy); browser tier'
          : held.media || CHART_BLOCK.test(id) ? 'drawn on a canvas or chart only; browser tier'
          : held.hidden ? 'hidden by its renderer in every pass (nothing to show in this data state)'
          : 'rendered empty in every pass (no text in node; renderer not reached or needs browser layout)';
      } else if (held.loading && held.hidden) reason = 'hidden by its renderer in every pass; its shell placeholder (a loading word) is never on screen';
      else if (held.loading) reason = `still loading after settle in every pass: "${texts[0].slice(0, 80)}"`;
      else if (held.media && !s.inPairs.has(id)) reason = null; // its text was read; the drawing is the browser tier's
      if (reason) uncovered.push({ route, block: id, owner: held.owner, reason });
    }
  }
  return { routes, checks, uncovered, absence, errors, pairsTotal: pairSeen.size };
}

// v61.04 screen-to-screen links. A link carries a public part, the address (canonical route + its keys: theme, metric,
// timeframe, return), read back on every entry way and kept by the one alias rule of the classic showPage; and a
// private part that never enters it: a one-shot handoff bound to one navigation (route + subject, expiry, dropped on
// leaving) and the trade journal's own draft store. Each section below failed on the code before v61.04.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 transitions section ${id} threw: ${error.message}`); } };
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const targets = JSON.parse(readFileSync(path.join(root, 'public-data/knowledge/route-targets.json'), 'utf8')).targets;

  // 1. 종목 쟁점 → 내 매매 기록: the parent 기록 fold opens, the first field to fill takes focus, the draft is announced
  //    and kept in the journal's store (not the address) through a reload until it is saved or discarded.
  await section('1', async () => {
    const { setResearchHandoff } = await load('src/ui/navigation/research-handoff.js');
    const { renderTradeJournal, readDraft } = await load('src/ui/panels/portfolio-trade-journal.js');
    let stored = null;
    const root = { _aioPortfolioTrades: { read: () => (stored == null ? null : JSON.parse(stored)), write: (value) => { stored = JSON.stringify(value); return Promise.resolve({ ok: true }); } } };
    const page = () => {
      const doc = createFakeDocument();
      const make = doc.createElement;
      doc.createElement = (tag) => { const node = make(tag); node.focus = () => { doc.activeElement = node; }; return node; };
      const fold = doc.createElement('details'); fold.id = 'pf-records-fold';
      const host = doc.createElement('section'); host.id = 'pf-trades';
      fold.append(host);
      return { doc, fold };
    };
    const first = page();
    setResearchHandoff({ root, routeId: 'portfolio', context: { symbol: 'NVDA', memoTemplate: '내 논지(NVDA):\n맞으려면 — 데이터센터 매출 증가' } });
    renderTradeJournal({ documentRef: first.doc, root, surface: null });
    ok(first.fold.open === true, 'v61.04 thesis draft: the parent 기록 fold opens');
    ok(first.doc.getElementById('pf-trade-form').open === true, 'v61.04 thesis draft: the record form opens');
    ok(first.doc.activeElement?.id === 'pf-trade-qty', 'v61.04 thesis draft: focus moves to the first field left to fill', first.doc.activeElement?.id);
    await new Promise((resolve) => setTimeout(resolve, 80));
    ok(/^NVDA 매수 기록 초안을 열었습니다/.test(first.doc.getElementById('aio-announce-polite').textContent), 'v61.04 thesis draft: the arrival is announced');
    ok(readDraft(root)?.symbol === 'NVDA' && /^내 논지\(NVDA\)/.test(readDraft(root)?.note || ''), 'v61.04 thesis draft: the draft is in the journal store', stored);
    const reload = page();
    renderTradeJournal({ documentRef: reload.doc, root, surface: null });
    ok(reload.doc.getElementById('pf-trade-note').value.startsWith('내 논지(NVDA)') && reload.doc.getElementById('pf-trade-symbol').value === 'NVDA', 'v61.04 thesis draft: a reload restores the draft');
    ok(reload.fold.open === true, 'v61.04 thesis draft: a reload with a draft opens the fold');
    // Another write of the journal (내 원칙 저장) carries the draft through.
    const { installTradeJournal } = await load('src/ui/panels/portfolio-trade-journal.js');
    const dispose = installTradeJournal({ documentRef: reload.doc, root });
    const host = reload.doc.getElementById('pf-trades');
    const rules = host.querySelector('[data-trade-action="rules"]');
    host.dispatchEvent({ type: 'click', target: rules });
    await new Promise((resolve) => setTimeout(resolve, 20));
    ok(JSON.parse(stored).rules && readDraft(root)?.symbol === 'NVDA', 'v61.04 thesis draft: another journal write keeps the draft restorable', stored);
    const again = page();
    renderTradeJournal({ documentRef: again.doc, root, surface: null });
    ok(again.doc.getElementById('pf-trade-note').value.startsWith('내 논지(NVDA)'), 'v61.04 thesis draft: the draft restores after that write');
    dispose();
    const discard = reload.doc.getElementById('pf-trade-discard');
    discard.dispatchEvent({ type: 'click' });
    ok(readDraft(root) === null && reload.doc.getElementById('pf-trade-note').value === '', 'v61.04 thesis draft: 초안 지우기 empties the form and the store');
  });

  // 2. 테마 → 스크리너: the theme scope is in the address, read back on load, and removed with the chip.
  await section('2', async () => {
    const { themeScopeFromAddress, writeThemeScopeAddress } = await load('src/ui/pages/screener/page.js');
    const at = (hash) => {
      const root = { THEME_MAP: [{ id: 'healthcare', nameKr: '헬스케어' }], AIO_KR_THEME_LABELS: { battery: '2차전지' } };
      root.location = { pathname: '/aio/', search: '', hash };
      root.history = { state: null, replaceState: (_s, _t, url) => { root.location.hash = String(url).slice(String(url).indexOf('#')); } };
      return root;
    };
    const us = at('#screener?view=results');
    writeThemeScopeAddress(us, { id: 'healthcare', market: 'US' });
    ok(us.location.hash === '#screener?view=results&theme=healthcare', 'v61.04 theme scope: the chip writes the theme into the address', us.location.hash);
    const back = themeScopeFromAddress(us);
    ok(back?.themeId === 'healthcare' && back.themeMarket === 'US' && back.themeLabel === '헬스케어', 'v61.04 theme scope: a reload reads the theme and its words back', JSON.stringify(back));
    writeThemeScopeAddress(us, null);
    ok(us.location.hash === '#screener?view=results', 'v61.04 theme scope: removing the chip removes the theme from the address', us.location.hash);
    const kr = at('#screener');
    writeThemeScopeAddress(kr, { id: 'battery', market: 'KR' });
    ok(kr.location.hash === '#screener?theme=battery&market=KR' && themeScopeFromAddress(kr)?.themeLabel === '2차전지', 'v61.04 theme scope: a Korean theme names its market', kr.location.hash);
    const elsewhere = at('#themes');
    writeThemeScopeAddress(elsewhere, { id: 'healthcare', market: 'US' });
    ok(elsewhere.location.hash === '#themes', "v61.04 theme scope: never written into another screen's address");
    const source = readFileSync(path.join(root, 'src/ui/pages/screener/page.js'), 'utf8');
    ok(/themeScopeFromAddress\(root\)/.test(source) && /defineProperty\(ctx, 'themeScope'/.test(source), 'v61.04 theme scope: the mount reads the address and every scope change writes it');
    // Back/forward and a hand-edited address while staying on the screener follow the address.
    const { themeAddressChange } = await load('src/ui/pages/screener/page.js');
    const hc = { id: 'healthcare', market: 'US' };
    const moves = [
      ['#screener?theme=healthcare', null, 'healthcare'], ['#screener', hc, null], ['#screener?theme=healthcare', hc, undefined],
      ['#screener?theme=battery&market=KR', hc, 'battery'], ['#screener?theme=healthcare&market=KR', hc, 'healthcare'],
      ['#screener', null, undefined], ['#themes?theme=battery', hc, undefined]
    ];
    const followed = moves.filter(([hash, current, want]) => { const got = themeAddressChange(at(hash), current); return (got === undefined ? undefined : got?.themeId ?? null) === want; }).length;
    ok(typeof themeAddressChange === 'function' && followed === moves.length, 'v61.04 theme scope: back/forward and an edited address on the screener set the scope the address names (7 moves)', `${followed}/${moves.length}`);
    ok(/\['hashchange', 'popstate'\]/.test(source) && /themeAddressChange\(root, ctx\.themeScope\)/.test(source) && /scopeFor\(link\)/.test(source), 'v61.04 theme scope: the mount listens to hashchange and popstate and reads with the same reader');
  });

  // 3. 읽던 문서로 돌아가기 opens the document the address names, not the browser's previous entry.
  await section('3', async () => {
    const { renderKnowledgeArrival, returnToDocument } = await load('src/ui/components/knowledge-arrival.js');
    const { knowledgeTargetHash } = await load('src/ui/navigation/knowledge-route-state.js');
    const target = targets.find((row) => row.articleId === 'principles:A1');
    const opened = [];
    let backs = 0;
    const win = { location: { pathname: '/aio/', search: '', hash: knowledgeTargetHash(target) }, history: { length: 5, back: () => { backs += 1; } }, showPage: (id) => opened.push([id, win._aioPendingRouteHash]), addEventListener() {} };
    const doc = createFakeDocument();
    const pageNode = doc.getElementById('page-macro');
    const note = renderKnowledgeArrival({ documentRef: doc, root: win, routeId: 'macro' });
    ok(/생산성·실질성장, 볼 기간 장기/.test(note?.textContent || ''), 'v61.04 return: the macro note reads the registered metric and period', note?.textContent);
    const button = pageNode.querySelector('.aio-knowledge-arrival-return');
    button?.dispatchEvent({ type: 'click' });
    ok(backs === 0 && opened[0]?.[0] === 'principles' && opened[0]?.[1] === '/aio/#principles?lesson=A1', 'v61.04 return: the button opens principles?lesson=A1, not history.back', JSON.stringify(opened));
    const nathan = [];
    returnToDocument({ root: { location: { pathname: '/' }, showPage: (id) => nathan.push(id) }, returnContext: { route: 'principles', nathanFramework: 'nathan-frameworks:x' } });
    ok(nathan[0] === 'principles', 'v61.04 return: a return without a document key opens its route');
    const pageReturns = ['principles', 'atlas'].filter((name) => {
      const text = readFileSync(path.join(root, `src/ui/pages/${name}.js`), 'utf8');
      return !/history\?*\.back/.test(text) && /ArrivalContext\(documentRef, state\.arrivalContext, \(\) => returnToDocument\(/.test(text);
    });
    ok(pageReturns.length === 2, 'v61.04 return: the principles and atlas arrival panels return with returnToDocument, not history.back', pageReturns.join(','));
  });

  // 4. Every registered target names a metric id and period its destination lists, and the note shows it (재무 공시 36).
  await section('4', async () => {
    const { ROUTE_METRICS, periodLabelFor } = await load('src/domain/knowledge/route-metrics.js');
    const { arrivalTarget } = await load('src/ui/components/knowledge-arrival.js');
    const { parseRouteDeepLink } = await load('src/app/router.js');
    const { knowledgeTargetHash, parseKnowledgeTargetContext } = await load('src/ui/navigation/knowledge-route-state.js');
    let shown = 0, fundamental = 0;
    const misses = [];
    for (const target of targets) {
      const hash = knowledgeTargetHash(target);
      const destination = parseRouteDeepLink(hash)?.routeId;
      const context = parseKnowledgeTargetContext({ root: {}, locationLike: { hash } });
      const said = arrivalTarget(destination, context);
      if ((ROUTE_METRICS[destination] || []).includes(target.metricId) && periodLabelFor(context.timeframe) && said?.known && said.text === target.metric.replace('reference-framework', '판단 틀')) shown += 1;
      else misses.push(`${target.articleId}:${destination}:${context?.metric}`);
      if (destination === 'fundamental' && said?.known) fundamental += 1;
    }
    ok(shown === targets.length && targets.length === 227, 'v61.04 metric ids: all 227 targets name a metric and period their destination lists', `${shown} shown; ${misses.slice(0, 3).join(', ')}`);
    ok(fundamental === 36, 'v61.04 metric ids: all 36 재무 공시 links show their arrival note', String(fundamental));
    const absent = arrivalTarget('fundamental', { metric: 'volatility-tail-risk' });
    ok(absent?.known === false && absent.text === '이 화면에는 링크가 가리킨 지표가 없습니다', 'v61.04 metric ids: a metric the screen lacks is said in one line');
    ok(arrivalTarget('fundamental', { metric: '매출·마진·현금흐름' })?.text === '매출·마진·현금흐름', 'v61.04 metric ids: a link written with the label before ids still reads');
    ok(arrivalTarget('macro', { metric: '실업률' })?.text === '실업률', 'v61.04 metric ids: a frame link written in words is shown as written');
    const entity = readFileSync(path.join(root, 'src/ui/pages/entity.js'), 'utf8');
    ok(!/FUNDAMENTAL_METRIC_LABELS/.test(entity) && /arrivalTarget\('fundamental'/.test(entity), 'v61.04 metric ids: 재무 공시 reads the one registry');
    ok(/renderKnowledgeArrival\(\{ documentRef, root, routeId: route \}\)/.test(readFileSync(path.join(root, 'src/ui/pages/charts.js'), 'utf8')), 'v61.04 metric ids: 기술적 분석 shows the arrival note');
  });

  // 5. Both entry ways (first load, in-app link) through the classic showPage, then the router's address write, keep
  //    metric, timeframe and return for every registered target, the 13 retired #technical ones included.
  await section('5', async () => {
    const { classicNavigationSource, makeWorld } = await import(pathToFileURL(path.join(root, 'scripts/fixtures/navigation/scenarios.mjs')).href);
    const { parseRouteDeepLink, routeDeepLinkHash } = await load('src/app/router.js');
    const { knowledgeTargetHash, parseKnowledgeTargetContext } = await load('src/ui/navigation/knowledge-route-state.js');
    const core = classicNavigationSource(readFileSync(path.join(root, 'js/aio-core.js'), 'utf8'));
    const pages = ['home', 'signal', 'sentiment', 'macro', 'fxbond', 'charts', 'fundamental', 'themes', 'portfolio', 'ticker', 'market-news', 'guide', 'principles', 'atlas', 'screener'];
    const base = 'https://aio.test/aio-screener/index.html';
    let kept = 0, technical = 0;
    const lost = [];
    for (const target of targets) {
      const hash = knowledgeTargetHash(target);
      const canonical = parseRouteDeepLink(hash).routeId;
      for (const way of ['first-load', 'in-app']) {
        const world = makeWorld({ href: way === 'first-load' ? `${base}${hash}` : `${base}#home`, pages });
        world.run(core);
        // First load is js/aio-ui.js initFromHash: the entry is marked with its screen, then showPage opens it.
        if (way === 'first-load') world.history.replaceState({ page: target.routeId }, '', world.window.location.href);
        else world.window._aioPendingRouteHash = hash;
        world.window.showPage(target.routeId);
        // The router's commit writes the open view into the address (routeDeepLinkHash), the step that dropped the keys.
        const after = routeDeepLinkHash(world.window.location.hash, canonical, 'view', null);
        const context = parseKnowledgeTargetContext({ root: {}, locationLike: { hash: after } });
        const same = context?.routeId === canonical && context.metric === (target.metricId || target.metric) && context.timeframe === target.timeframe
          && JSON.stringify(context.returnContext) === JSON.stringify(target.returnContext);
        if (same) kept += 1; else lost.push(`${way} ${target.articleId} → ${after}`);
        if (same && target.routeId === 'technical') technical += 1;
      }
    }
    ok(kept === targets.length * 2 && targets.length === 227, 'v61.04 alias: 227 targets × 2 entry ways keep metric, timeframe and return', `${kept} kept; ${lost.slice(0, 2).join(' | ')}`);
    ok(technical === 26, 'v61.04 alias: the 13 retired #technical targets reach #charts with their keys on both entry ways', String(technical));
  });

  // 6. The one-shot handoff belongs to one navigation.
  await section('6', async () => {
    const { setResearchHandoff, consumeResearchHandoff, HANDOFF_TTL_MS } = await load('src/ui/navigation/research-handoff.js');
    const listeners = [];
    const fresh = () => ({ document: { addEventListener: (type, fn) => listeners.push([type, fn]) } });
    const a = fresh();
    setResearchHandoff({ root: a, routeId: 'portfolio', context: { symbol: 'NVDA' }, now: 1000 });
    ok(consumeResearchHandoff({ root: a, routeId: 'portfolio', symbol: 'AAPL', now: 1001 }) === null && consumeResearchHandoff({ root: a, routeId: 'portfolio', symbol: 'NVDA', now: 1002 })?.context?.symbol === 'NVDA',
      'v61.04 handoff: a mismatched subject leaves the handoff for its own reader');
    const b = fresh();
    setResearchHandoff({ root: b, routeId: 'portfolio', context: { symbol: 'NVDA' }, now: 1000 });
    setResearchHandoff({ root: b, routeId: 'screener', context: { themeId: 'ai-infra' }, now: 1000 });
    ok(consumeResearchHandoff({ root: b, routeId: 'portfolio', now: 1001 })?.context?.symbol === 'NVDA' && consumeResearchHandoff({ root: b, routeId: 'screener', now: 1001 })?.context?.themeId === 'ai-infra',
      'v61.04 handoff: a second link to another screen does not overwrite the first');
    const c = fresh();
    setResearchHandoff({ root: c, routeId: 'portfolio', context: { symbol: 'AAPL' }, now: 10000 });
    ok(consumeResearchHandoff({ root: c, routeId: 'portfolio', now: 10000 + 86400000 }) === null && consumeResearchHandoff({ root: c, routeId: 'portfolio', now: 10000 + HANDOFF_TTL_MS }) === null && HANDOFF_TTL_MS <= 120000,
      'v61.04 handoff: an old handoff expires');
    const d = { document: { addEventListener: (type, fn) => { if (type === 'aio:navigationCommitted') d.commit = fn; } } };
    setResearchHandoff({ root: d, routeId: 'portfolio', context: { symbol: 'NVDA' }, now: Date.now() });
    d.commit?.({ detail: { routeId: 'portfolio' } });
    ok(consumeResearchHandoff({ root: d, routeId: 'portfolio' })?.context?.symbol === 'NVDA', 'v61.04 handoff: arriving at its own screen keeps it');
    setResearchHandoff({ root: d, routeId: 'portfolio', context: { symbol: 'NVDA' }, now: Date.now() });
    d.commit?.({ detail: { routeId: 'macro' } });
    ok(consumeResearchHandoff({ root: d, routeId: 'portfolio' }) === null, 'v61.04 handoff: leaving for another screen drops it');
  });
}

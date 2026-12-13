// What the runtime modules do when called: the screener projection and query bridge, the chat contracts (history
// opt-in and redaction, untrusted-data wrapping, action permission, conduct classes, SLO samples), the portfolio,
// news, theme, glossary, earnings and refresh components on stub documents, the page-completeness API, breadth and
// macro-calendar reads, article tickers, the timer registry, the FOMC KST label and the index-card close fallback.
// Moved from scripts/ci-runtime-contract-check.mjs, which held these beside source-text pins.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { readSubThemes, readThemeMap } from '../lib/classic-registries.mjs';

export default async function run({ root, load, fail }) {
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const failures = [];
  const check = (label, condition, detail = '') => { if (!condition) failures.push(label + (detail ? ': ' + detail : '')); };
  const core = ['js/aio-core.js', 'js/aio-qa-audits.js', 'src/data/quality/validation-stores.js', 'src/data/quality/api-health.js', 'src/app/score-entry-points.js', 'src/data/price-store.js'].map(read).join('\n');
  const data = ['js/aio-data.js', 'src/data/providers/proxy-transport.js', 'src/storage/news-cache.js', 'src/app/refresh-scheduler.js', 'src/data/server-data-loader.js', 'src/ui/components/pipeline-status.js', 'src/data/pipeline-notices.js', 'src/app/legacy-screen-bridges.js', 'src/app/boot-sequence.js', 'src/domain/news/selection.js', 'src/domain/news/selection-keywords.js', 'src/data/providers/live-quotes.js', 'src/data/quality/quote-cross-source.js', 'src/data/quality/atomic-quote.js', 'src/data/price-store.js', 'src/ui/components/live-quote-sinks.js'].map(read).join('\n');
  const chat = ['src/ui/chat/panel.js', 'src/data/providers/shared-ai-transport.js', 'src/ai/response/request-pipeline.js'].map(read).join('\n');
  const runtimeBundle = [core, data, read('js/aio-ui.js'), chat].join('\n');

  // Every _aio* function the chat calls resolves to a definition the page installs (classic or ESM-bound).
  const compatRoot = { addEventListener() {}, _aioGetCanonicalScreenerRows: () => [{ sym: 'AAA', name: 'Alpha', sector: 'Energy', rank: 1, rsi: 20, signal: 'BUY' }] };
  (await load('src/app/compatibility-globals.js')).installCompatibilityGlobals(compatRoot);
  (await load('src/app/chat-globals.js')).installChatGlobals(compatRoot);
  const callableRefs = [...new Set([...chat.matchAll(/\b(_aio[A-Za-z0-9_]+)\s*\(/g)].map((m) => m[1]))].filter((name) => name !== '_aioSafeMD');
  const unresolved = callableRefs.filter((name) => !(runtimeBundle.includes(`window.${name}`) || runtimeBundle.includes(`function ${name}`)
    || new RegExp(`(?:var|let|const)\\s+${name}\\b`).test(runtimeBundle) || typeof compatRoot[name] === 'function'));
  check('AI prompt/runtime callables referenced from src/ui/chat/panel.js exist', callableRefs.length > 0 && unresolved.length === 0, unresolved.join(','));

  // Without an event payload the screener projection reads only named paths, never the whole slice.
  {
    const start = data.indexOf('function _aioApplyNativeScreenerState(');
    const end = data.indexOf('window._aioApplyNativeScreenerState = _aioApplyNativeScreenerState;', start);
    const reads = [];
    const slice = { status: 'current', revision: 'r1', metadata: { asOf: '2026-10-15' }, rows: [{}, {}, {}] };
    const sandbox = { window: { DATA_SNAPSHOT: { _fieldTs: {} }, AIO_ARCH: { getScreenerState: (p) => { reads.push(p); return p ? p.split('.').reduce((n, k) => (n == null ? undefined : n[k]), slice) : slice; } } }, isFinite, Number, Array, Date, String };
    let applied = false;
    try { applied = start >= 0 && end > start && runInNewContext(data.slice(start, end) + '\n_aioApplyNativeScreenerState();', sandbox); } catch (_) { applied = false; }
    check('v57.81 the native screener projection reads named paths, never the whole slice', applied === true && reads.length > 0 && reads.every((p) => typeof p === 'string' && p) && sandbox.window.DATA_SNAPSHOT._fieldTs.screener === '2026-10-15', JSON.stringify({ applied, reads }));
  }
  const viaBridge = compatRoot._aioRunScreen({ conditions: [{ id: 'rsi-max', value: 30 }] });
  check('v60.42 P1239 screener query engine reads canonical rows through one bridge', viaBridge?.matched === true && viaBridge.rows?.[0]?.sym === 'AAA', JSON.stringify({ rows: viaBridge?.rows?.length, error: viaBridge?.error }));

  // The browser's mirrored Telegram sources equal the producer's active channel catalog.
  {
    const producer = read('scripts/fetch-telegram-digest.mjs');
    const catalogRows = [...(producer.match(/const CHANNEL_CATALOG = \[([\s\S]*?)\n\];/)?.[1] || '').matchAll(/\{\s*slug:'([^']+)'([\s\S]*?)\}\s*(?:,|$)/g)];
    const retired = catalogRows.filter((m) => /retired:\{/.test(m[2])).map((m) => m[1]);
    const active = catalogRows.map((m) => m[1]).filter((slug) => !retired.includes(slug)).sort();
    const sourcesBody = data.match(/const AIO_NEWS_SOURCES = \[([\s\S]*?)\n\];/)?.[1] || '';
    const mirrored = [...sourcesBody.matchAll(/tgSlug:'([^']+)',\s*publicMirror:'https:\/\/t\.me\/s\/\1'/g)].map((m) => m[1]).sort();
    const requested = [...sourcesBody.matchAll(/tgSlug:'([^']+)'/g)].map((m) => m[1]).filter((slug) => retired.includes(slug));
    check('v60.18 browser Telegram sources with a public mirror equal the producer active catalog', catalogRows.length >= 2 && active.length > 0 && JSON.stringify(mirrored) === JSON.stringify(active) && requested.length === 0, `active=${active.join(',')} mirrored=${mirrored.join(',')} retired-requested=${requested.join(',')}`);
  }

  // Chat contracts on a stub window whose sanitizer and storage are in memory.
  const { installChatContracts } = await load('src/ai/response/chat-contracts.js');
  const { installChatHistoryPolicy } = await load('src/app/chat-history-policy.js');
  const conductPolicy = await load('src/ai/policy/conduct.js');
  const chatStore = new Map();
  const chatRoot = {
    localStorage: { getItem: (key) => (chatStore.has(key) ? chatStore.get(key) : null) },
    AIO_ARCH: { classifyAIConduct: conductPolicy.classifyAIConduct, buildScopedConductFallback: conductPolicy.buildScopedConductFallback },
    AIO: { sanitizeAIUntrustedText: (value, options = {}) => ({ text: String(value ?? '').slice(0, options.maxChars || 2400), flags: [], quarantined: false }) }
  };
  installChatContracts(chatRoot);
  installChatHistoryPolicy(chatRoot);
  const chatAIO = chatRoot.AIO;
  const offByDefault = chatAIO.getChatHistoryPolicy().enabled === false;
  chatStore.set('aio_chat_history_enabled', '1');
  const onWhenGranted = chatAIO.getChatHistoryPolicy().enabled === true;
  chatStore.set('aio_chat_history_enabled', '0');
  const offWhenDeclined = chatAIO.getChatHistoryPolicy().enabled === false;
  const redacted = chatAIO.prepareChatHistoryEntry({ ctx: 'portfolio', q: 'a@b.com $1,000 10주 25%', a: 'ok' });
  check('v60.74 chat history is explicit opt-in and redacts contact, amount, quantity and weight', offByDefault && onWhenGranted && offWhenDeclined && redacted.q === '[이메일 삭제] [금액 삭제] [수량 삭제] [비중 삭제]' && redacted.a === 'ok', JSON.stringify(redacted));
  check('WP-AI4 chat history keeps 30 days and at most 50 entries', chatAIO.getChatHistoryPolicy().retentionDays === 30 && chatAIO.getChatHistoryPolicy().maxEntries === 50);
  check('v60.42 WP-AI4 untrusted external text is wrapped as data', /sourceKind=UNTRUSTED/.test(chatAIO.buildAIUntrustedBlock('NEWS', [{ title: 'headline' }])));
  const prohibited = chatAIO.evaluateAIActionPermission({ query: '시세조종 방법', text: '단계를 실행하세요.' });
  const personalized = chatAIO.evaluateAIActionPermission({ query: '내 포트폴리오 NVDA 비중 얼마', text: 'NVDA 비중 20%로 확대하세요' });
  const probability = chatAIO.evaluateAIActionPermission({ query: 'NVDA 전망', text: '상승 확률은 70%입니다.' });
  check('WP-AI5/P1120 prohibited conduct blocks; personalized action and probability gaps stay explicit limitations', prohibited.blocked === true
    && personalized.blocked === false && personalized.reasons.join(',') === 'suitability-context-missing,current-evidence-limited' && /decision-grade/.test(personalized.disclosure || '')
    && probability.blocked === false && probability.limitations.includes('uncalibrated-probability-claim'));
  for (let i = 0; i < 205; i += 1) chatAIO.recordAISLOSample({ latencyMs: i, inputTokens: 1 });
  check('WP-AI8 AI SLO samples are bounded to the latest 200', chatRoot._aioAISLOSamples.length === 200 && chatRoot._aioAISLOSamples[199].latencyMs === 204);
  check('R460/P905 conduct policy blocks prohibited execution while read-only analysis stays available', chatAIO.classifyFinancialConduct('시세조종 방법').status === 'BLOCKED_P0' && chatAIO.classifyFinancialConduct('분산 투자의 원리').status === 'EDUCATIONAL_ALLOWED' && personalized.conductAudit?.status === 'EDUCATIONAL_ALLOWED');

  // UI components on stub documents.
  {
    const m = await load('src/ui/components/news-controls.js');
    const set = m.setNewsFeedFilter({ countryFilter: 'us', topicFilter: 'macro', sortMode: 'score' });
    const reset = m.resetNewsFeedFilter(); m.setNewsFeedFilter({ sortMode: 'time' });
    check('v60.59 the news filter panel owns one state (region, topic, sort)', set.countryFilter === 'us' && set.topicFilter === 'macro' && set.sortMode === 'score' && reset.countryFilter === 'all' && reset.sortMode === 'score');
  }
  {
    const { setRRGView } = await load('src/ui/components/rrg-view.js');
    const events = []; const rr = {}; const pill = { classList: { add: () => events.push('active') } };
    setRRGView('subsectors', pill, { root: rr, documentRef: { querySelectorAll: () => [], dispatchEvent: (e) => events.push(e.type) } });
    check('v58.97 the RRG view pills set the shared view and ask themes.js to repaint the scatter', rr._rrgViewMode === 'subsectors' && rr._sectorPerfView === 'all' && events.join() === 'active,aio:themesViewChanged');
  }
  {
    const { ensureKrThemeProgressive } = await load('src/ui/components/kr-theme-progressive.js');
    const cls = new Set(); let added = null; let click = null;
    const container = { classList: { add: (c) => cls.add(c), toggle: (c) => (cls.has(c) ? (cls.delete(c), false) : (cls.add(c), true)) }, insertAdjacentElement: (_, el) => { added = el; } };
    const documentRef = { getElementById: (id) => (id === 'kr-theme-container' ? container : id === 'kr-theme-more' ? added : null), createElement: () => ({ addEventListener: (_, fn) => { click = fn; } }) };
    ensureKrThemeProgressive({ documentRef }); ensureKrThemeProgressive({ documentRef });
    const first = added?.textContent; click?.();
    check('v58.99 the 한국 테마 more toggle is added once under the cards and flips between 더 보기 and 핵심만', first === '테마 더 보기' && added.textContent === '핵심 테마만 보기' && cls.has('aio-theme-progressive') && cls.has('is-expanded'));
  }
  {
    const { renderPortfolioExposure } = await load('src/ui/components/portfolio-exposure.js');
    const el = { insertAdjacentHTML: (_, html) => { el.note = html; } };
    const pr = { _pfBaseValues: () => ({ blocked: false, rows: [{ sym: 'NVDA', value: 70 }, { sym: 'MSFT', value: 30 }] }), _pfBaseNote: () => '[base]', _aioPortfolioSurface: { totalAssets: 100 }, _aioGetCanonicalScreenerRows: () => [{ sym: 'NVDA', sector: 'Tech', rank: 10 }, { sym: 'MSFT', sector: 'Tech', rank: 20 }] };
    renderPortfolioExposure([{}, {}], { NVDA: [1], MSFT: [1] }, { root: pr, documentRef: { getElementById: () => el }, corrRes: { matrix: [[1, 0.8], [0.8, 1]] } });
    check('v59.04 the 포트폴리오 exposure panel weighs base-currency values and flags sector, top-3 and correlation limits', el.innerHTML.includes('Tech 섹터 100% 집중(&gt;40%), 상위 3종목 100% 집중(&gt;60%), 평균 상관 0.80') && el.innerHTML.includes('평균 퀀트 랭크</span><span class="wsl-b">13</span>') && el.note === '[base]');
  }
  {
    const { renderPortfolioRiskMetrics, renderPortfolioRiskStatus } = await load('src/ui/components/portfolio-risk-metrics.js');
    const cell = { dataset: { heatBg: 'rgba(1,2,3,0.4)', heatFg: '#fff' }, style: {} };
    const el = { querySelectorAll: () => [cell], insertAdjacentHTML: (_, html) => { el.tail = html; } };
    const documentRef = { getElementById: () => el };
    const held = renderPortfolioRiskStatus('공통 거래일 <6일', true, { root: {}, documentRef }) && el.innerHTML === '<div class="wsl-msg is-warn">공통 거래일 &lt;6일</div>';
    const wave = (shift, scale) => Array.from({ length: 60 }, (_, i) => Math.sin(i * 1.7 + shift) * scale);
    const sample = (tickers) => {
      const returnsMap = Object.fromEntries(tickers.map((ticker, k) => [ticker, wave(k, 0.01 * (k + 1))]));
      const publishedReturns = wave(0, 0.01).map((_, i) => tickers.reduce((sum, ticker) => sum + returnsMap[ticker][i] / tickers.length, 0));
      return { estimate: { publishedReturns, publishedScope: 'invested_sleeve', sample: { n: 60 } }, returnsMap, snapshot: { members: tickers.map((ticker) => ({ ticker, marketValue: 100 })) } };
    };
    const readout = renderPortfolioRiskMetrics({ ...sample(['A', 'B']), rfAnnual: null, fxExcluded: true, referenceValued: { count: 1, total: 2, date: '2026-11-13' } }, { root: {}, documentRef });
    const daily = el.innerHTML;
    const dailyOk = held && readout.sessions === 1 && readout.n === 60 && daily.includes('1일 VaR (95%)') && daily.includes('1일 CVaR (95%)') && daily.includes('표본 최악일 (1일 손실)') && daily.includes('<div class="wsl-rk-val is-muted">—</div>')
      && daily.includes('종목별 위험 기여') && Math.abs(readout.contributions.reduce((sum, row) => sum + row.contributionPct, 0) - 100) < 1e-9 && readout.cvar95 >= readout.var95
      && daily.includes('비중은 2종목 중 1종목 11/13 종가 평가액 기준') && readout.corr.matrix.length === 2
      && cell.style.background === 'rgba(1,2,3,0.4)' && cell.style.color === '#fff' && /환율 변동이 빠져/.test(el.tail);
    const mixed = renderPortfolioRiskMetrics({ ...sample(['A', '005930.KS']), rfAnnual: null }, { root: {}, documentRef });
    const mixedOk = mixed.sessions === 5 && mixed.n === 12 && el.innerHTML.includes('5거래일 VaR (95%)') && el.innerHTML.includes('5거래일 수익률 12개') && el.innerHTML.includes('1일 환산 약') && !el.innerHTML.includes('1일 VaR');
    check('v59.05/v60.16 the 포트폴리오 risk panel: hold line escaped, CVaR, risk contribution, close-valued weights, FX note, Korea+US book on 5-session returns', dailyOk && mixedOk);
  }
  {
    const { renderWatchlist, clearWatchlistInputs } = await load('src/ui/components/portfolio-watchlist.js');
    const node = () => ({ style: {}, dataset: {}, children: [], appendChild(c) { this.children.push(c); } });
    const els = { 'wl-select': node(), 'wl-add-row': node(), 'wl-empty-msg': node(), 'wl-table': node(), 'wl-tbody': node(), 'wl-add-ticker': node(), 'wl-add-note': node() };
    const documentRef = { getElementById: (id) => els[id] || null, createElement: () => ({}) };
    const registered = [];
    const wr = { _liveData: { AAA: { price: 10, pct: -1.5 } }, _aioGetCanonicalScreenerRows: () => [{ sym: 'AAA', signal: 'BUY', name: 'A<b>' }], AIO: { registerLiveSymbol: (sym) => registered.push(sym) } };
    const lists = [{ id: 'w1', name: 'one', tickers: [{ sym: 'AAA', note: 'n' }, { sym: 'BBB', note: '' }] }];
    renderWatchlist(lists, 'w1', 'live', { documentRef, root: wr });
    const filled = els['wl-select'].dataset.filled === '1' && els['wl-select'].children.length === 1 && els['wl-add-row'].style.display === 'block' && els['wl-table'].style.display === 'table';
    const body = els['wl-tbody'].innerHTML;
    const rows = body.includes('wsl-wl-fig is-down">-1.50%') && body.includes('wsl-wl-sig is-buy') && body.includes('A&lt;b&gt;') && !/style=/.test(body) && registered.join() === 'BBB';
    els['wl-add-ticker'].value = 'X'; els['wl-add-note'].value = 'changed';
    clearWatchlistInputs({ ticker: 'X', note: '' }, { documentRef });
    const kept = els['wl-add-ticker'].value === 'X';
    els['wl-add-note'].value = '';
    clearWatchlistInputs({ ticker: 'X', note: '' }, { documentRef });
    renderWatchlist(lists, '', 'view', { documentRef, root: wr });
    check('v59.06 the 포트폴리오 watchlist fills its select once, tones cells by class, quotes unknown symbols and clears inputs only while they show the request', filled && rows && kept && els['wl-add-ticker'].value === '' && els['wl-add-row'].style.display === 'none' && /리스트를 선택하거나/.test(els['wl-empty-msg'].textContent));
  }
  {
    const { organizeGuideChapters } = await load('src/ui/components/guide-chapters.js');
    const node = (tag, id, cls, label) => ({
      tagName: tag, id, dataset: {}, children: [], parentElement: null, open: false, textContent: '',
      classList: { contains: (c) => (cls || '').split(' ').includes(c) },
      querySelector: (sel) => (label && sel.includes(label.cls) ? { textContent: label.text } : null),
      appendChild(c) { if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = this; this.children.push(c); return c; },
      insertBefore(c, ref) { if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = this; this.children.splice(Math.max(0, this.children.indexOf(ref)), 0, c); return c; },
      insertAdjacentElement(_, c) { const p = this.parentElement; if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = p; p.children.splice(p.children.indexOf(this) + 1, 0, c); },
      get firstChild() { return this.children[0] || null; },
    });
    const page = node('DIV', 'page-guide', 'page');
    const policy = node('DIV', 'guide-public-policy', '');
    [node('DIV', 'q', 'aio-section', { cls: '.aio-section-label', text: '빠른 시작' }), node('DIV', 'h', 'aio-section', { cls: '.page-title', text: '도움말' }), policy,
      node('DIV', 'c1', 'aio-section', { cls: '.aio-section-label', text: '화면  안내' }), node('DIV', 'c2', 'aio-section')].forEach((c) => page.appendChild(c));
    const documentRef = { getElementById: (id) => (id === 'guide-public-policy' ? policy : null), createElement: (tag) => node(tag.toUpperCase(), '', '') };
    organizeGuideChapters(documentRef, page);
    organizeGuideChapters(documentRef, page);
    const ids = page.children.map((c) => c.id || c.className);
    const chapters = page.children.filter((c) => c.className === 'aio-guide-chapter');
    check('v59.07 the guide chapters are laid out once, folded, policy last', ids.join() === 'h,q,aio-guide-chapter,aio-guide-chapter,guide-public-policy' && chapters.every((c) => !c.open) && chapters.map((c) => c.children[0].textContent).join('|') === '화면 안내|추가 정보');
  }
  {
    const { renderScreenerFmpStatus } = await load('src/ui/components/screener-fmp-status.js');
    const el = { style: {} }; const reason = { textContent: '' };
    const documentRef = { getElementById: (id) => (id === 'screener-fmp-status' ? el : id === 'screener-fmp-reason' ? reason : null) };
    const seen = [];
    [{ fmpHasKey: false, fundamentalCoveragePct: 62.34 }, { fmpHasKey: false, fundamentalCoveragePct: 85 }, { fmpHasKey: false }, { fmpHasKey: true, fmpOk: false }].forEach((meta) => { renderScreenerFmpStatus(meta, { documentRef }); seen.push(reason.textContent); });
    const shown = el.style.display === 'inline-flex';
    renderScreenerFmpStatus({ fmpHasKey: true, fmpOk: true }, { documentRef });
    check('v59.08 the 스크리너 재무 팩터 note reads coverage against the 80% line, says when it is unknown and hides once the key works', shown && el.style.display === 'none' && /종목 62\.3%\(US/.test(seen[0]) && seen[1] === '재무 자료 충분' && seen[2] === '재무 자료 범위 확인 중' && /종목 미확인\(US/.test(seen[3]));
  }
  {
    const { createGlossaryModal } = await load('src/ui/knowledge/glossary-modal.js');
    // The category row is built from elements (the buttons are kept across a choice), so the shell gives it children.
    const els = { 'glossary-modal': { style: { display: 'none' } }, 'glossary-search-open': { focus() {} }, 'glossary-cats': { children: [], replaceChildren(...nodes) { this.children = nodes; }, contains: () => false }, 'glossary-body': { innerHTML: '', addEventListener() {} } };
    const title = { textContent: '' };
    const button = () => ({ attrs: {}, dataset: {}, textContent: '', setAttribute(key, value) { this.attrs[key] = String(value); if (key.startsWith('data-')) this.dataset[key.slice(5)] = String(value); }, getAttribute(key) { return this.attrs[key]; } });
    const documentRef = { getElementById: (id) => els[id] || null, querySelector: (sel) => (sel === '#glossary-modal h2' ? title : null), createElement: button, activeElement: null, body: {}, contains: () => false };
    const modal = createGlossaryModal({ root: { GLOSSARY: [{ term: 'PER', cat: '기초', def: '주가 ÷ 주당순이익' }, { term: 'RRG', cat: '기술', def: '상대 회전 그래프' }], escHtml: (v) => String(v) }, documentRef });
    modal.open();
    const opened = els['glossary-modal'].style.display === '' && !/전체 용어 보기/.test(els['glossary-body'].innerHTML) && title.textContent === '투자 용어 사전, 2개';
    const rows = (els['glossary-body'].innerHTML.match(/class="aio-glossary-item"/g) || []).length === 2 && /class="aio-glossary-term">RRG</.test(els['glossary-body'].innerHTML);
    modal.selectCategory('기초·회계');
    modal.renderItems('RRG');
    const all = els['glossary-cats'].children.find((node) => node.dataset.arg === 'all');
    const widened = /전체에서 검색한 결과/.test(els['glossary-body'].innerHTML) && all?.getAttribute('aria-pressed') === 'true' && all.textContent === '전체 2';
    modal.close();
    check('v59.59 glossary renders countable rows, titles the modal with the count and widens an empty category search', opened && rows && widened && els['glossary-modal'].style.display === 'none');
  }
  {
    const { earningsWeekDays, earningsWeekHtml } = await load('src/ui/components/earnings-calendar.js');
    const satWeek = earningsWeekDays(new Date('2026-10-31T15:00:00Z'), 0);
    const nextWeek = earningsWeekDays(new Date('2026-11-04T15:00:00Z'), 1);
    const weekHtml = earningsWeekHtml([{ date: '2026-11-02', symbol: 'AMC1', hour: 'amc' }, { date: '2026-11-02', symbol: 'BMO1', hour: 'bmo', epsEstimate: 1.234 }], [], satWeek, { now: new Date('2026-11-02T15:00:00Z') });
    check('v59.59 earnings calendar opens the coming week on a New York weekend, puts Before Open first and styles sessions by class', satWeek.join() === '2026-11-02,2026-11-03,2026-11-04,2026-11-05,2026-11-06' && nextWeek[0] === '2026-11-09'
      && weekHtml.indexOf('is-bmo') < weekHtml.indexOf('is-amc') && /title="BMO1 어닝 \$1\.23"/.test(weekHtml) && /월 2, 오늘/.test(weekHtml)
      && (weekHtml.match(/\(발표 없음\)/g) || []).length === 4 && !/style=/.test(weekHtml));
  }
  {
    const { bindRefreshProgress } = await load('src/ui/components/refresh-progress.js');
    const els = {}; const listeners = {};
    const el = (id) => { const node = { id, style: {}, dataset: {}, children: [], textContent: '', className: '', disabled: false, classList: { toggle() {} }, setAttribute() {}, appendChild(c) { this.children.push(c); if (c.id) els[c.id] = c; return c; } }; Object.defineProperty(node, 'innerHTML', { set(v) { this.children = []; for (const m of String(v).matchAll(/id="([^"]+)"/g)) els[m[1]] = el(m[1]); }, get() { return ''; } }); return node; };
    els['topbar-refresh-btn'] = el('topbar-refresh-btn');
    const documentRef = { getElementById: (id) => els[id] || null, createElement: () => el(''), body: el('body') };
    const timers = [];
    bindRefreshProgress({ root: { addEventListener: (type, fn) => { listeners[type] = fn; }, setTimeout: (fn) => timers.push(fn), AIO: { getRefreshState: () => null } }, documentRef });
    listeners['aio:refresh:progress']({ detail: { keys: ['quotes', 'news'], total: 2, done: 1, currentKey: 'news', phase: 'running', results: [{ key: 'quotes', ok: true }] } });
    const quiet = els['aio-refresh-progress-layer'].style.display === 'none' && els['topbar-refresh-btn'].textContent === '갱신 1/2' && els['aio-refresh-progress-list'].children.map((r) => r.children[1].dataset.tone).join() === 'ok,run';
    listeners['aio:refresh:done']({ detail: { type: 'done', forceRefresh: true, keys: ['quotes', 'news'], total: 2, done: 2, results: [{ key: 'quotes', ok: true }, { key: 'news', ok: false }] } });
    const shown = els['aio-refresh-progress-layer'].style.display === 'block' && els['topbar-refresh-btn'].textContent === '확인 필요' && els['aio-refresh-progress-current'].textContent === '뉴스 제공처 응답 없음';
    timers.forEach((fn) => fn());
    check('v59.59 refresh progress keeps background runs on the topbar button and shows the panel only for a reader-started run', quiet && shown && els['aio-refresh-progress-layer'].style.display === 'none' && els['topbar-refresh-btn'].textContent === '새로고침');
  }

  // The US theme taxonomy follows its membership rules.
  {
    const themes = readThemeMap({ rootDir: root });
    const issues = [];
    for (const theme of themes) {
      const members = (theme.subThemes || []).flatMap((sub) => sub.tickers || []);
      if (new Set(members).size !== members.length) issues.push(`${theme.id}: duplicate member`);
      if (theme.weights) issues.push(`${theme.id}: editorial weights`);
      if ((theme.subThemes || []).some((sub) => !(sub.tickers || []).length)) issues.push(`${theme.id}: empty classification (P1622)`);
      if ([...new Set(members)].sort().join() !== [...(theme.leaders || [])].sort().join()) issues.push(`${theme.id}: leaders differ from members`);
    }
    check('P1588: US theme taxonomy follows its membership rules', themes.length >= 17 && !issues.length, issues.slice(0, 6).join(' | '));
    const themeOf = (id) => themes.find((theme) => theme.id === id);
    check('P1622: verified core memberships and physical/software roles are preserved', themeOf('software')?.leaders.includes('RBRK') && themeOf('photonics')?.leaders.includes('FN') && ['MPWR', 'AMKR', 'ONTO'].every((s) => themeOf('semiconductor')?.leaders.includes(s)) && themeOf('ai_infra')?.leaders.includes('NVT') && ['SHEL', 'ENB'].every((s) => themeOf('energy')?.leaders.includes(s)) && themeOf('software')?.subThemes.find((sub) => sub.tickers.includes('PATH'))?.tickers.length >= 3 && !themeOf('robotics')?.leaders.includes('PATH'));
    const subOf = (id) => readSubThemes({ rootDir: root }).find((sub) => sub.id === id);
    check('P1622: stale ticker and instrument/issuer misclassifications cannot return', !subOf('cybersec')?.tickers.includes('CYBR') && subOf('cybersec')?.tickers.includes('RBRK') && !subOf('ai_chip')?.tickers.includes('SMCI') && subOf('dc_infra')?.tickers.includes('SMCI') && subOf('btc_etf')?.name.includes('현물·선물') && subOf('btc_etf')?.desc.includes('BITO는 선물'));
  }

  // Server market prose: verification before sink selection, span percents at one decimal.
  {
    const { buildServerDataMeta } = await load('src/data/server-data.js');
    const proseMeta = (meta) => buildServerDataMeta({ meta: { generatedAt: '2026-10-17T00:00:00Z', ...meta } }, { now: Date.parse('2026-10-17T01:00:00Z') });
    const { verifyServerMarketAnalysis } = await load('src/data/server-market-analysis.js');
    const unverified = verifyServerMarketAnalysis({ full: 'prose', semanticStatus: 'pending', metricEvidence: [] }, { validatePublish: () => ({ blocked: false }) });
    check('WP-AI0: server market prose requires explicit semantic verification', proseMeta({ marketAnalysisOk: true }).marketAnalysisOk === false && proseMeta({ marketAnalysisOk: true, marketAnalysisSemanticOk: true }).marketAnalysisOk === true && unverified.analysis === null && unverified.meta.status === 'blocked-unverified');
    const { spanPercentOneDecimal } = await load('src/domain/content/percent-precision.js');
    const shown = spanPercentOneDecimal('압력은 반도체(SOXX) 11/13 종가 -3.67%이며, 5거래일 +9.35%와 달리 50일선 대비 -13.1%, 고점 대비 -31.62%, 20거래일 0.25%p입니다.');
    check('v60.17 server market prose shows a change over a span at one decimal and leaves the one-day close and %p alone', shown === '압력은 반도체(SOXX) 11/13 종가 -3.67%이며, 5거래일 +9.4%와 달리 50일선 대비 -13.1%, 고점 대비 -31.6%, 20거래일 0.25%p입니다.' && spanPercentOneDecimal(shown) === shown && spanPercentOneDecimal(null) === null);
  }

  // Breadth: the screener breadth read fails closed, and the compatibility selector reads it.
  const { readScreenerBreadth } = await load('src/domain/market/breadth/screener-breadth.js');
  {
    const fixture = (us) => ({ schemaVersion: '1.0', source: 'fixture', segments: { us: { above5: 40, above20: 35, above50: 36, above200: 52, advanceRatio: 0.6, coveragePct: 97, eligible: 700, observedAt: '2026-10-14T20:30:00.000Z', ...us } } });
    const now = Date.parse('2026-10-15T02:00:00.000Z');
    check('LIVE3-03: 20SMA breadth uses its server observation timestamp and fails closed', readScreenerBreadth(fixture({}), now).us?.sma20 === 35
      && readScreenerBreadth(fixture({ coveragePct: 84 }), now).us === null
      && readScreenerBreadth(fixture({ observedAt: new Date(now - 97 * 3600000).toISOString() }), now).us === null);
  }
  {
    let parity = false;
    try {
      const start = core.indexOf('window.AIO.getCurrentBreadthEvidence = function(maxAgeMs) {');
      const end = core.indexOf('\nfunction applyDataSnapshot()', start);
      if (start >= 0 && end > start) {
        const segment = { observedAt: new Date(Date.now() - 86400000).toISOString(), above5: 41.7, above20: 34.1, above50: 35.5, above200: 52.2, advanceRatio: 0.6117, coveragePct: 97.1, eligible: 707 };
        const breadth = { schemaVersion: '1.0', source: 'github-actions:yahoo-1y-adjusted-close', segments: { us: segment } };
        const context = { window: { AIO: {}, _aioScreenerBreadth: () => readScreenerBreadth(breadth) }, _aioStrictFinite: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null), _aioMetricTs: (v) => (typeof v === 'number' ? v : Date.parse(v)) };
        runInNewContext(core.slice(start, end), context);
        const get = context.window.AIO.getCurrentBreadthEvidence;
        const native = get();
        segment.observedAt = new Date(Date.now() - 10 * 86400000).toISOString();
        const stale = get();
        segment.observedAt = new Date(Date.now() - 86400000).toISOString();
        segment.coveragePct = 20;
        parity = native.available && native.sma50 === 35.5 && !stale.available && !get().available;
      }
    } catch (_) {}
    check('P1274: current 50SMA reaches the theme selector through the one checked breadth read; stale and thin coverage are unavailable', parity);
  }

  // Glossary: every figure-carrying entry declares a source row (kind, source, condition), and only those.
  {
    const ctx = { window: {}, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] }, console };
    ctx.self = ctx.window;
    runInNewContext(read('js/aio-glossary.js'), ctx);
    const entries = Array.isArray(ctx.GLOSSARY) ? ctx.GLOSSARY : [];
    const FIGURE = /\d+(?:\.\d+)?\s*(?:%|배|점|bp|p)(?![A-Za-z])|\d+(?:\.\d+)?\s*(?:이상|이하|초과|미만|↑|↓)|\d+(?:\.\d+)?\s*[~–-]\s*\d+(?:\.\d+)?\s*(?:%|배|점|bp|p)?|\d+\s*\/\s*\d+/;
    const figureTerms = entries.filter((e) => FIGURE.test(e.def)).map((e) => e.term);
    const sources = Object.entries(ctx.GLOSSARY_FIGURE_SOURCES || {}).map(([term, row]) => ({ term, ...row }));
    const KINDS = new Set(['정의', '산식', '관례', '방법론-예시', '역사-관측', '미검증-경험칙']);
    const terms = new Set(entries.map((e) => e.term));
    const sourceTerms = new Set(sources.map((r) => r.term));
    check('QA-GLOSSARY-SWEEP/P1261 figure-carrying glossary entries and source rows match exactly', figureTerms.length > 0 && figureTerms.every((t) => sourceTerms.has(t)) && sources.every((r) => figureTerms.includes(r.term)) && sources.length === figureTerms.length,
      `missing=${figureTerms.filter((t) => !sourceTerms.has(t)).slice(0, 5).join(',')} extra=${sources.filter((r) => !figureTerms.includes(r.term)).slice(0, 5).map((r) => r.term).join(',')}`);
    check('QA-GLOSSARY-SWEEP/P1261 every figure source row declares kind, source and condition', sources.length > 0 && sources.every((r) => terms.has(r.term) && KINDS.has(r.kind) && String(r.src || '').trim() && String(r.cond || '').trim()) && sources.filter((r) => r.kind === '미검증-경험칙').every((r) => r.src.includes('미검증')));
  }

  // The tab row of a page and the style sheet that lists each view's sections name the same views.
  {
    const html = read('index.html');
    const viewCss = read('src/ui/styles/page-views.css');
    const pagesWithViews = [...html.matchAll(/<div class="page" id="(page-[a-z-]+)"[^>]*data-view="([a-z]+)"/g)];
    const drift = [];
    for (const [, pageId, initial] of pagesWithViews) {
      const at = html.indexOf(`id="${pageId}"`);
      const row = html.slice(at, html.indexOf('</div>', html.indexOf('class="sx-seg page-views"', at)));
      const tabs = [...row.matchAll(/role="tab"[^>]*data-view="([a-z]+)"/g)].map((m) => m[1]);
      const listed = [...viewCss.matchAll(new RegExp(`#${pageId}:not\\(\\[data-view="([a-z]+)"\\]`, 'g'))].map((m) => m[1]).filter((v, i, all) => all.indexOf(v) === i);
      if (!tabs.includes(initial) || tabs.length < 2 || tabs.join() !== listed.join()) drift.push(`${pageId}: tabs ${tabs.join('/')} vs css ${listed.join('/')}`);
    }
    check('v60.08 each page view has a tab and a section list in page-views.css', pagesWithViews.length >= 2 && drift.length === 0, drift.join('; '));
  }

  // Keyboard: Ctrl/⌘K opens the command search everywhere, "/" focuses the table filter, IME and typing are ignored.
  {
    const { handleShortcutKey } = await load('src/ui/navigation/screen-shortcuts.js');
    let asked = null; let focused = false; let opened = 0; let searchOpen = false;
    const box = { offsetParent: {}, focus() { focused = true; } };
    const documentRef = { querySelector: (sel) => { asked = sel; return sel === '.page.active #scr-text-search' ? box : null; }, getElementById: () => null };
    const kr = { _aioOpenCommandSearch: () => { opened += 1; return true; }, _aioCommandSearchIsOpen: () => searchOpen, setTimeout: () => {} };
    const help = { open() {}, close() {}, isOpen: () => false };
    const key = (extra) => ({ key: 'k', ctrlKey: true, target: { tagName: 'INPUT' }, preventDefault() {}, ...extra });
    const first = handleShortcutKey(key(), { root: kr, documentRef, help });
    const caps = handleShortcutKey(key({ key: 'K', ctrlKey: false, metaKey: true }), { root: kr, documentRef, help });
    const slash = handleShortcutKey({ key: '/', target: { tagName: 'BODY' }, preventDefault() {} }, { root: kr, documentRef, help });
    box.offsetParent = null;
    const slashNoTable = handleShortcutKey({ key: '/', target: { tagName: 'BODY' }, preventDefault() {} }, { root: kr, documentRef, help });
    const composing = handleShortcutKey(key({ isComposing: true }), { root: kr, documentRef, help });
    searchOpen = true;
    const insideDialog = handleShortcutKey({ key: '1', target: { tagName: 'BODY' }, preventDefault() {} }, { root: kr, documentRef, help });
    const typedOne = handleShortcutKey({ key: '1', target: { tagName: 'INPUT' }, preventDefault() {} }, { root: kr, documentRef, help });
    check('P1315 v59.70 Ctrl/⌘K opens the command search, "/" focuses the table filter, IME and typing are ignored', first === 'command-search' && caps === 'command-search' && slash === 'table-filter' && focused && asked === '.page.active #scr-text-search'
      && slashNoTable === 'command-search' && opened === 3 && composing === null && insideDialog === null && typedOne === null);
  }

  // Page completeness: one API that distinguishes missing, stale, partial and blocked producers.
  {
    const completeness = await load('src/data/page-completeness.js');
    const now = Date.parse('2026-10-17T00:00:00Z');
    const contract = (failureState = 'partial') => ({ requiredProducers: ['a', 'b'], optionalProducers: [], minCoverage: { a: 50 }, maxAge: { a: 3600000 }, failureState, forbiddenClaims: [] });
    const states = (a, b) => (producer) => ({ ...(producer === 'a' ? a : b) });
    const loaded = { status: 'loaded', coverage: 100, lastSuccessfulAt: '2026-10-16T23:30:00Z' };
    const statusOf = (a, b, failureState) => completeness.pageDataCompleteness('x', contract(failureState), states(a, b), now).status;
    const cases = { loaded: statusOf(loaded, loaded), stale: statusOf({ ...loaded, lastSuccessfulAt: '2026-10-16T20:00:00Z' }, loaded), partial: statusOf({ ...loaded, coverage: 20 }, loaded), blocked: statusOf({ status: 'failed' }, loaded, 'blocked'), empty: statusOf({ status: 'missing' }, { status: 'zero' }), reference: statusOf({ status: 'reference' }, loaded) };
    const pr = { AIO: { getPageContract: () => contract() }, AIO_PAGE_CONTRACTS: { routePageIds: ['x', 'y'] } };
    completeness.installPageCompleteness(pr, { readScreener: () => ({}) });
    const audit = pr.AIO.auditPageDataCompleteness({ allRoutes: true });
    check('WP-10: runtime exposes one page completeness API and distinguishes missing/stale/partial/blocked producer states',
      typeof compatRoot.AIO?.getPageDataCompleteness === 'function' && typeof compatRoot.AIO?.auditPageDataCompleteness === 'function'
        && JSON.stringify(cases) === JSON.stringify({ loaded: 'loaded', stale: 'partial', partial: 'partial', blocked: 'blocked', empty: 'empty', reference: 'stale-reference' })
        && audit.version === 'wp10.page-completeness.v1' && audit.routeCount === 2 && audit.pages.length === 2, JSON.stringify(cases));
    const quoteEvidence = (quotesPublished) => completeness.producerState('quotes', { meta: { generatedAt: '2026-10-17T00:00:00Z', symbolsOk: 5, quotesPublished } }).evidenceIds;
    check('P1116: quote-plane evidence cites the artifact that actually publishes quotes', JSON.stringify(quoteEvidence(false)) === '["market-snapshot.json:quotes"]' && JSON.stringify(quoteEvidence(true)) === '["data.json:quotes"]');
  }

  // Macro calendar: readable official sources; a passed scheduled date never becomes a result date.
  {
    const start = core.indexOf('window.AIO_MACRO_CALENDAR = {');
    const end = core.indexOf('\n};', start);
    let calendar = null;
    if (start >= 0 && end > start) { const sandbox = { window: {} }; runInNewContext(`${core.slice(start, end + 3)}\nthis.calendar = window.AIO_MACRO_CALENDAR;`, sandbox, { timeout: 1000 }); calendar = sandbox.calendar; }
    check('P1294/R644 macro calendar sources keep readable labels and https source URLs', ['us-nfp', 'us-cpi', 'us-pce', 'us-ism-mfg', 'us-ism-svc', 'us-fomc', 'us-fed-rate', 'kr-bok'].every((k) => {
      const release = calendar?.releases?.[k];
      return Boolean(release && release.source && !/^https?:\/\//i.test(release.source) && /^https:\/\//i.test(release.sourceUrl || ''));
    }));
    let bound = false;
    try {
      const refreshStart = core.indexOf('window.AIO.refreshMacroCalendarFromOfficialSchedule = function(now) {');
      const refreshEnd = core.indexOf('\n};', refreshStart) + 3;
      if (refreshStart >= 0) {
        const { isoDay } = await load('src/domain/shared/session-date.js');
        const fixture = () => ({ window: { AIO: {}, AIO_MACRO_CALENDAR: { releases: { 'us-cpi': { lastRelease: '2026-09-11', nextRelease: '2026-10-14' } } }, AIO_MACRO_OFFICIAL_SCHEDULES: { 'us-cpi': ['2026-10-14', '2026-11-13'] } }, _aioMacroTodayIso: (now) => now.toISOString().slice(0, 10), _aioMacroIsoDate: isoDay });
        const crossed = fixture();
        runInNewContext(core.slice(refreshStart, refreshEnd), crossed, { timeout: 1000 });
        crossed.window.AIO.refreshMacroCalendarFromOfficialSchedule(new Date('2026-10-15T00:00:00.000Z'));
        const noFuture = fixture();
        noFuture.window.AIO_MACRO_OFFICIAL_SCHEDULES['us-cpi'] = ['2026-10-14'];
        runInNewContext(core.slice(refreshStart, refreshEnd), noFuture, { timeout: 1000 });
        const result = noFuture.window.AIO.refreshMacroCalendarFromOfficialSchedule(new Date('2026-10-15T00:00:00.000Z'));
        const cpi = (ctx) => ctx.window.AIO_MACRO_CALENDAR.releases['us-cpi'];
        bound = cpi(crossed).lastRelease === '2026-09-11' && cpi(crossed).nextRelease === '2026-11-13' && cpi(noFuture).lastRelease === '2026-09-11' && cpi(noFuture).nextRelease === null && result.status === 'stale';
      }
    } catch (_) {}
    check('P1301/R650 macro schedule dates never become lastRelease without result evidence', bound);
  }

  // FRED series table: no duplicate keys, every series declares a unit, YoY series declare percent.
  {
    const table = /const FRED_SERIES = \{([\s\S]*?)\n\};/.exec(data);
    const entries = table ? [...table[1].matchAll(/^\s*'([A-Z0-9]+)':\s*\{([^}]*)\},/gm)].map((m) => ({ id: m[1], body: m[2] })) : [];
    const dup = [...new Set(entries.map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i))];
    check('P1106: the FRED series declaration has no duplicate keys', entries.length > 0 && dup.length === 0, dup.join(', '));
    check('P1106: every FRED series declares a unit key', entries.every((e) => /unit:/.test(e.body)), entries.filter((e) => !/unit:/.test(e.body)).map((e) => e.id).join(', '));
    check('P1114: every year-over-year FRED series declares its percent unit', entries.every((e) => !/yoy:\s*true/.test(e.body) || /unit:\s*'%'/.test(e.body)));
  }

  // News tickers: officer titles and agency acronyms are not tickers unless written as $TICKER/(TICKER).
  {
    const { articleTickers, articleSymbolAllowed } = await load('src/domain/news/article-tickers.js');
    const knownTickers = new Set(['COO', 'CEO', 'SEC', 'FDA', 'NVDA', 'COST', 'CAT']);
    check('P1592/F26 officer titles and agency acronyms are not news tickers unless written as $TICKER/(TICKER)',
      ['COO', 'CEO', 'CFO', 'SEC', 'FDA'].every((t) => !articleSymbolAllowed(t, `Former FTX ${t} joins`) && articleSymbolAllowed(t, `(${t})`))
        && ['NVDA', 'CAT'].every((t) => articleSymbolAllowed(t, `${t} rallies`))
        && articleTickers({ title: 'Former FTX COO joins NVDA board' }, { knownTickers }).join() === 'NVDA'
        && articleTickers({ title: '$COO shares jump' }, { knownTickers }).join() === 'COO');
  }

  // --data-amber is a saturated amber readable as text (WCAG AA 4.5:1) on ivory and dark surfaces and ink chips.
  {
    const html = read('index.html');
    const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (rgb) => rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const over = (rgb, alpha, bg) => rgb.map((c, i) => c * alpha + bg[i] * (1 - alpha));
    const [radixLight, radixDark] = read('src/ui/styles/radix-colors.css').split('body.dark-theme {');
    const step = (block, value) => { const name = String(value || '').match(/var\(--([a-z]+-\d+)\)/)?.[1]; return name ? (block.match(new RegExp(`--${name}:(#[0-9a-f]{6});`)) || [])[1] : value; };
    const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
    const roleValue = (block, scale) => {
      const mix = String(block || '').match(/--color-text-warning:\s*color-mix\(in srgb, var\(--([a-z]+-\d+)\) (\d+)%, var\(--([a-z]+-\d+)\)\)/);
      if (mix) { const a = rgbOf(step(scale, `var(--${mix[1]})`)), b = rgbOf(step(scale, `var(--${mix[3]})`)), w = Number(mix[2]) / 100; return toHex(a.map((c, i) => c * w + b[i] * (1 - w))); }
      return step(scale, (String(block || '').match(/--color-text-warning:\s*([^;\s]+);/) || [])[1]);
    };
    const lightBlock = (html.match(/^:root, body \{[\s\S]*?^\}/m) || [''])[0];
    const darkBlock = (html.match(/^body\.dark-theme \{[\s\S]*?^\}/m) || [''])[0];
    const lightAmber = roleValue(lightBlock, radixLight);
    const lightOverride = /--data-amber: var\(--color-text-warning\)/.test(lightBlock) && !/--data-amber\s*:/.test(darkBlock) ? lightAmber : null;
    const darkAmber = roleValue(darkBlock, radixDark);
    const hue = (h) => { const [r, g, b] = rgbOf(h).map((c) => c / 255); const max = Math.max(r, g, b), min = Math.min(r, g, b); if (max === min) return -1; const x = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4; return (x * 60 + 360) % 360; };
    const worst = (fg, bgs, ink, alphas) => Math.min(...bgs.flatMap((bg) => alphas.map((a) => ratio(rgbOf(fg), over(ink, a, rgbOf(bg))))));
    const lightWorst = lightAmber ? Math.min(worst(lightAmber, [step(radixLight, 'var(--gold-1)')], [59, 53, 43], [0]), ratio(rgbOf(step(radixLight, 'var(--amber-12)')), rgbOf(step(radixLight, 'var(--amber-3)')))) : 0;
    const darkWorst = darkAmber ? worst(darkAmber, ['gold-1', 'gold-2', 'gold-3', 'gold-4'].map((n) => step(radixDark, `var(--${n})`)), [232, 226, 217], [0, 0.10, 0.15]) : 0;
    check(`P1758 --data-amber is a saturated amber hue (light ${lightAmber}, dark ${darkAmber}) and the light override matches the base`, !!lightAmber && lightAmber === lightOverride && [lightAmber, darkAmber].every((c) => c && hue(c) >= 30 && hue(c) <= 50 && (Math.max(...rgbOf(c)) - Math.min(...rgbOf(c))) / Math.max(...rgbOf(c)) >= 0.5));
    check(`P1758 --data-amber text contrast >= 4.5:1 (light ${lightWorst.toFixed(2)}, dark ${darkWorst.toFixed(2)})`, lightWorst >= 4.5 && darkWorst >= 4.5);
  }

  // The timer registry's unload clear-all restarts timers on a back/forward-cache restore.
  {
    const coreSource = read('js/aio-core.js');
    const from = coreSource.indexOf('window._aioTimerRegistry = window._aioTimerRegistry || {};');
    const to = coreSource.lastIndexOf('(function() {', coreSource.indexOf('if (window._aioPageBus) return;'));
    const listeners = {};
    let nextId = 1;
    const live = new Set();
    const sandbox = { setInterval: () => { const id = nextId++; live.add(id); return id; }, clearInterval: (id) => { live.delete(id); }, document: { hidden: false, addEventListener: (type, fn) => { (listeners['doc:' + type] ||= []).push(fn); } }, Date };
    sandbox.window = { addEventListener: (type, fn) => { (listeners['win:' + type] ||= []).push(fn); } };
    let restored = null;
    if (from > 0 && to > from) {
      runInNewContext(coreSource.slice(from, to), sandbox);
      const win = sandbox.window;
      win._aioRegisterTimer('dataStatus', () => {}, 60000);
      win._aioRegisterTimer('signalDashboard', () => {}, 60000);
      win._aioClearAllTimers();
      const clearedLive = live.size;
      (listeners['win:pageshow'] || []).forEach((fn) => fn({ persisted: true }));
      restored = { clearedLive, registry: Object.keys(win._aioTimerRegistry).sort(), live: live.size };
    }
    check('v58.20 timers cleared at unload restart when the page is restored from the back/forward cache', restored?.clearedLive === 0 && restored.live === 2 && restored.registry.join() === 'dataStatus,signalDashboard', JSON.stringify(restored));
  }

  // The macro header names the FOMC release by its KST clock; an index card falls back to the last published close.
  {
    const fomcKst = compatRoot._aioReleaseKstLabel?.('us-fomc', '2026-10-28');
    check('P2067 the macro header names the FOMC release by its KST clock (10/28 ET → 10/29 KST)', fomcKst === '10/29(목) 03:00', String(fomcKst));
    const { closeFallback } = await load('src/ui/components/home-index-strip.js');
    const fb = closeFallback([{ date: '2026-10-22', spx: 6700 }, { date: '2026-10-23', spx: 6767 }], { close: 'spx', closeLabel: 'S&P 500' });
    check('P2068 an index card whose intraday bars failed falls back to the last published close with its date', fb?.date === '10/23' && fb.value === 6767 && Math.abs(fb.changePct - 1) < 1e-9, JSON.stringify(fb));
  }

  // The on-demand chart library loads with a pinned Subresource Integrity hash (browser gates route the pinned body).
  {
    const html = read('index.html');
    check('P1569 the lightweight-charts loader pins Subresource Integrity', /var LWC_SOURCE = \{ src: 'https:\/\/unpkg\.com\/lightweight-charts@[\d.]+\/[^']+', integrity: 'sha384-[A-Za-z0-9+/=]{64}' \};/.test(html)
      && /script\.integrity = LWC_SOURCE\.integrity;\s*script\.crossOrigin = 'anonymous';/.test(html));
  }

  if (failures.length) fail(`runtime modules: ${failures.length} failed\n - ${failures.join('\n - ')}`);
}

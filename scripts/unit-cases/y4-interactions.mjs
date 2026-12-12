// Interaction states a reader returns from: an empty screener search names the search and the screen side by side and
// its nearest way out clears the search alone; a sheet opened over an explanation card closes that card, so one Escape
// reaches the row; a glossary category keeps its button (focus stays, the count is read once); 뉴스 › 전체's search
// covers the later rows; the guide's cautions describe what to check instead of telling the reader what to do.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 interactions section ${id} threw: ${error.message}`); } };
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const focusDoc = () => {
    const doc = createFakeDocument();
    const make = doc.createElement.bind(doc);
    doc.createElement = (tag) => Object.assign(make(tag), { focus() { doc.activeElement = this; }, getClientRects() { return [1]; } });
    doc.contains = () => true;
    return doc;
  };
  const escape = (doc) => doc.dispatchEvent({ type: 'keydown', key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });

  // 1. The screener table line names the search result and the screen's pass count together; the full reset lists what
  // it changes and never the listing market, the order or the screen.
  await section('1', async () => {
    const { tableStatusLead } = await load('src/ui/pages/screener/table.js');
    const { resetAllChanges } = await load('src/ui/pages/screener/filters.js');
    ok(tableStatusLead({ searchText: 'zzz', shown: 0, conditionPassed: 332, passedOnly: true }) === '검색 결과 0 · 조건 통과 332', 'v61.04 a search with no row says 검색 결과 0 beside 조건 통과 332 on the table line', tableStatusLead({ searchText: 'zzz', shown: 0, conditionPassed: 332, passedOnly: true }));
    ok(tableStatusLead({ searchText: '', shown: 332, conditionPassed: 332, passedOnly: true }) === '', 'v61.04 without a search a table showing every passing row adds no count');
    ok(tableStatusLead({ searchText: 'NV', shown: 3, conditionPassed: 332, passedOnly: false }).startsWith('검색 결과 3'), 'v61.04 the search count leads even with 통과 못 한 종목 shown');
    const changes = resetAllChanges({ search: 'zzz', sector: '통신', passedOnly: false, minRank: '0', custom: 2 });
    ok(changes.length === 4 && changes[0] === "검색어 'zzz'" && changes.includes('섹터 통신') && changes.includes("'조건 통과만' 다시 켬") && changes.includes('맞춤 조건 2개'), 'v61.04 조건 모두 지우기 lists the search, sector, pass-only switch and custom conditions it changes', JSON.stringify(changes));
    ok(resetAllChanges({ minRank: '0', passedOnly: true }).length === 0, 'v61.04 a reset with nothing set lists nothing');
  });

  // 2. A modal sheet that opens over an explanation card of the page behind it closes the card; a card opened inside the
  // sheet is the top layer, so the first Escape closes it and the second the sheet — never two layers on one key.
  await section('2', async () => {
    const { installLayers, openLayer, openLayerCount, behindModal } = await load('src/ui/behaviors/layers.js');
    const { claimPopover, releasePopover } = await load('src/ui/components/popover.js');
    const doc = focusDoc();
    doc.defaultView = { setTimeout: (fn) => fn(), addEventListener() {} };
    installLayers({ root: { document: doc } });
    const row = doc.createElement('tr'); doc.body.append(row);
    const sheet = doc.createElement('aside'); doc.body.append(sheet);
    const inside = doc.createElement('span'); sheet.append(inside);
    let backgroundOpen = true;
    const closeBackground = () => { backgroundOpen = false; releasePopover(doc, closeBackground); };
    claimPopover(doc, closeBackground, { anchor: row });
    let sheetOpen = true;
    let releaseSheet = () => {};
    const closeSheet = () => { sheetOpen = false; releaseSheet(); };
    releaseSheet = openLayer({ root: sheet, inert: false, focus: false, onDismiss: closeSheet, documentRef: doc });
    ok(!backgroundOpen && openLayerCount(doc) === 1, 'v61.04 opening the sheet closes the explanation card of the row behind it', `card open ${backgroundOpen}, layers ${openLayerCount(doc)}`);
    ok(behindModal(doc, row) && !behindModal(doc, inside), 'v61.04 a value behind the open sheet counts as background, one inside it does not');
    let insideOpen = true;
    const closeInside = () => { insideOpen = false; releasePopover(doc, closeInside); };
    claimPopover(doc, closeInside, { anchor: inside });
    escape(doc);
    ok(!insideOpen && sheetOpen, 'v61.04 the first Escape closes the card opened inside the sheet and leaves the sheet', `card ${insideOpen}, sheet ${sheetOpen}`);
    escape(doc);
    ok(!sheetOpen && openLayerCount(doc) === 0, 'v61.04 the second Escape closes the sheet');
    // A card kept inside a sheet that opens around it stays (its anchor is in the new layer).
    let keptOpen = true;
    const closeKept = () => { keptOpen = false; releasePopover(doc, closeKept); };
    claimPopover(doc, closeKept, { anchor: inside });
    const release = openLayer({ root: sheet, inert: false, focus: false, onDismiss: () => release(), documentRef: doc });
    ok(keptOpen, 'v61.04 an explanation anchored inside the opening sheet is not closed by it');
    release(); releasePopover(doc, closeKept);
  });

  // 3. A glossary category choice keeps the category buttons (the pressed one keeps focus and the selection) and reads
  // the shown count once; a category with nothing for the query falls back to 전체, which takes focus and selection.
  await section('3', async () => {
    const { createGlossaryModal } = await load('src/ui/knowledge/glossary-modal.js');
    const doc = focusDoc();
    const said = [];
    const win = { document: doc, GLOSSARY: [{ term: '자기자본이익률', cat: '회계·재무제표', def: 'ROE' }, { term: '부채비율', cat: '회계·재무제표', def: '부채' }, { term: '기준금리', cat: '거시', def: '정책 금리' }], _aioAnnounce: (text) => said.push(text) };
    const modal = doc.getElementById('glossary-modal'); modal.style.display = 'none';
    const glossary = createGlossaryModal({ root: win, documentRef: doc });
    glossary.open();
    const host = doc.getElementById('glossary-cats');
    const buttons = [...host.children];
    const macro = buttons.find((node) => node.dataset.arg === '매크로·금리·외환');
    ok(buttons.length === 3 && macro, 'v61.04 the glossary draws one button per category in the test shell', `${buttons.length} buttons`);
    if (!macro) return;
    macro.focus();
    said.length = 0;
    glossary.selectCategory('매크로·금리·외환');
    ok(host.children[buttons.indexOf(macro)] === macro && doc.activeElement === macro && macro.getAttribute('aria-pressed') === 'true', 'v61.04 a category choice keeps its button: focus and the selection stay on it', `active ${doc.activeElement?.dataset?.arg}`);
    ok(said.length === 1 && /1개/.test(said[0]), 'v61.04 the shown count is read out once per choice', JSON.stringify(said));
    glossary.open('부채비율');
    const again = [...host.children];
    const macroAgain = again.find((node) => node.dataset.arg === '매크로·금리·외환');
    macroAgain.focus();
    glossary.selectCategory('매크로·금리·외환');
    const all = again.find((node) => node.dataset.arg === 'all');
    ok(doc.activeElement === all && all.getAttribute('aria-pressed') === 'true' && macroAgain.getAttribute('aria-pressed') === 'false', 'v61.04 a category empty for the query falls back to 전체, which takes focus and the selection', `active ${doc.activeElement?.dataset?.arg}`);
  });

  // 4. 뉴스 › 전체's search reads the later rows by their Korean title, original title and ticker; nothing found names the
  // two ranges it searched.
  await section('4', async () => {
    const { laterSearchHits, newsSearchEmptyText, NEWS_LANES } = await load('src/ui/pages/news.js');
    const later = [
      { title: 'Bristol Myers Squibb (BMY) Agrees $1.8 Billion Halia Acquisition', titleKo: '브리스톨 마이어스 스퀴브(BMY), 18억 달러 할리아 인수 동의', link: 'https://example.com/a', publishedAt: '2026-12-12T02:15:00Z', publishedMs: Date.parse('2026-12-12T02:15:00Z') },
      { title: 'Anthropic joins Nasdaq 100 on December 21', titleKo: '앤트로픽, 12월 21일 나스닥 100 편입', link: 'https://example.com/b', publishedAt: '2026-12-12T04:04:00Z', publishedMs: Date.parse('2026-12-12T04:04:00Z') }
    ];
    const read = (item) => ({ title: item.titleKo, original: item.title, issuers: /BMY/.test(item.title) ? ['BMY'] : [] });
    const hits = (query) => laterSearchHits(later, { query }, { read, keyOf: (item) => item.link }).map((item) => item.link);
    ok(hits('할리아').join() === 'https://example.com/a', 'v61.04 a later row is found by its Korean title', hits('할리아').join());
    ok(hits('Halia').join() === 'https://example.com/a', 'v61.04 a later row is found by its original title');
    ok(hits('BMY').join() === 'https://example.com/a', 'v61.04 a later row is found by its ticker');
    ok(hits('12월 21일').join() === 'https://example.com/b', 'v61.04 a later row is found by a dated phrase in its Korean title');
    ok(hits('').length === 0, 'v61.04 no query adds no later row to the list');
    const empty = newsSearchEmptyText('zzqx', { closedStartMs: Date.parse('2026-12-10T23:00:00Z'), closedEndMs: Date.parse('2026-12-11T23:00:00Z'), laterEndMs: Date.parse('2026-12-12T05:00:00Z') });
    ok(empty.includes(`${NEWS_LANES.closed} 12/11 08:00 ~ 12/12 08:00`) && empty.includes(`${NEWS_LANES.later} 12/12 08:00 ~ 12/12 14:00`), 'v61.04 a search with no result names the bundle window and the later range it searched', empty);
  });

  // 6. The inspector's gap to the benchmark fund comes from benchmark-gap.js (unrounded inputs, the ETF named), and each
  // factor bar names its comparison and window from the factor definition.
  await section('6', async () => {
    const { excessPreviewText, factorBasisText } = await load('src/ui/pages/screener/inspector.js');
    const { FACTOR_LABELS } = await load('src/domain/screener/row-presentation.js');
    const day = '2026-12-11';
    const line = excessPreviewText({ sym: 'AAPL', ret3m: 1.754, factorSessionDate: day }, { sym: 'SPY', ret3m: -7.076, factorSessionDate: day });
    ok(/S&P 500 추종 ETF\(SPY\) 대비 \+8\.8%p/.test(line || ''), 'v61.04 the inspector reads the 3-month gap from the unrounded returns and names the benchmark as the ETF', line);
    ok(excessPreviewText({ sym: 'AAPL', ret3m: 1.7, factorSessionDate: day }, { sym: 'SPY', ret3m: -7, factorSessionDate: '2026-12-10' }) == null, 'v61.04 no gap line when the row and the fund close on different sessions');
    const source = readFileSync(path.join(root, 'src/ui/pages/screener/inspector.js'), 'utf8');
    ok(!/excessOf|item\.stock - item\.index|S&P 500\(SPY\)|S&P 500보다/.test(source), 'v61.04 the inspector keeps no second subtraction and no bare "S&P 500(SPY)" wording');
    const basis = factorBasisText('momentum', { sector: 'Technology' });
    ok(basis === '12-1개월' && factorBasisText('value', { sector: 'Technology' }) === '' && FACTOR_LABELS.value.description, 'v61.04 the momentum bar names its 12-1 window; definitions stay in the fold', basis);
    ok(factorBasisText('momentum', {}).startsWith('시장 내 비교'), 'v61.04 a row without a sector is compared inside its market');
  });

  // 7. Touch targets: the shell's static screener headers sort through real buttons inside the th (the column-header role
  // stays, the shared 44 px cell rule applies), and the news search field and sort select reach 44 px on a coarse pointer.
  await section('7', async () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const head = html.slice(html.indexOf('<tr class="sh-screener-results-table-tablerow">'), html.indexOf('id="screener-results-body"'));
    const sorts = head.match(/data-scr-sort="[^"]+"/g) || [];
    const buttons = head.match(/<button type="button" class="scr-sort-btn" data-scr-sort="/g) || [];
    ok(sorts.length >= 17 && buttons.length === sorts.length && !/<th[^>]*role="button"/.test(head), 'v61.04 every static screener sort header is a button inside its th, no th carries role=button', `${buttons.length}/${sorts.length}`);
    const css = readFileSync(path.join(root, 'src/ui/styles/v2-today.css'), 'utf8');
    ok(/@media \(pointer: coarse\) \{\s*#page-market-news :is\(\.news-feed-search input, \.news-feed-sort select\) \{ min-height: 44px; \}/.test(css), 'v61.04 the news search field and sort select are 44 px tall on a coarse pointer at any width');
  });

  // 5. The guide's cautions read as what to check in the record and the market state; the loss and AI-limit notices stay.
  await section('5', async () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const cautions = html.slice(html.indexOf('id="guide-cautions"'), html.indexOf('<!-- /aio-section 유의사항 -->'));
    ok(cautions.length > 0 && !/손절 기준과 투자 비중을 미리 적어 두세요|비중 점검이 먼저입니다/.test(cautions), 'v61.04 the guide cautions carry no instruction to set stops and sizes or to check weights first');
    ok(cautions.includes('기록에서 확인할 위험 요인') && cautions.includes('시장 상태에 반영된 지표'), 'v61.04 the two cautions name what the record and the market state show');
    ok(cautions.includes('원금 손실') && cautions.includes('AI도 틀릴 수 있으며'), 'v61.04 the loss-risk and AI-limit notices stay');
  });
}

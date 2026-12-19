import { MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { sessionContext } from '../../domain/briefing/session-context.js';
import { onRouteInputs } from '../route-inputs.js';

// Position each reading next to the evidence it qualifies. Filtered feeds retain their own ordering.
const slots = {
  home: ['home','#home-score-hero'], briefing: ['briefing','#briefing-read'],
  'market-news': {main:['news','#news-story'], releases:['releases','.page-views']},
  signal: {now:['signal','.regime-summary'], story:['story','.page-views'], korea:['korea','.page-views']},
  macro: {summary:['macro','.mk-macro-top'], topics:['macro','.page-views'], releases:['macro','.page-views']},
  fxbond: {rates:['rates','#fxbond-story'], fx:['fx','#rates-fx-title'], assets:['assets','.page-views']},
  breadth:['breadth','#breadth-hero'], sentiment:['sentiment','#sentiment-hero'],
  charts:{indexes:['charts','#charts-search'], stocks:['stocks','#charts-search'], analysis:['ticker','#stock-chart-reading']},
  themes:{summary:['themes','.page-views'], ai:['ai','.page-views'], korea:['korea','.page-views']},
  ticker:{overview:['ticker','.ticker-head-section'],outlook:['outlook','.ticker-head-section'],business:['business','.ticker-head-section']},
  fundamental:['fundamental','.page-head'], screener:['ticker','#scr-table-status']
};
const inputs = [MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR];

export function installSessionContext(root, doc) {
  const host = doc.createElement('div');
  host.className = 'session-context';
  let last = '', stop, route, timer;
  function paint() {
    root.clearTimeout(timer);
    const page = doc.querySelector('.page.active');
    const id = page?.id.slice(5);
    const spec = slots[id];
    const slot = Array.isArray(spec) ? spec : spec?.[page?.dataset.view];
    const anchor = slot && page.querySelector(slot[1]);
    if (!anchor || (id === 'themes' && page.dataset.themeDetail === 'open')) {
      host.remove();
      return;
    }
    const view = slot[0];
    const symbol = id === 'charts' ? root._aioChartSubject : id === 'screener' ? anchor.dataset.singleSymbol : root._aioLastOpenedSymbol;
    const nowMs = Date.now();
    const rows = sessionContext(view, { nowMs, symbol, data:{newsIntraday:root._serverNewsIntraday}, day:root[MARKET_DAY.key], briefs:root[EVENT_BRIEFS.key], calendar:root[EARNINGS_CALENDAR.key] });
    if (!rows.length) { host.remove(); return; }
    timer = root.setTimeout(paint, Math.max(1, Math.min(...rows.map(row => row.until)) - nowMs));
    const signature = JSON.stringify([id,view,rows]);
    if (signature !== last) {
      host.dataset.context = view;
      host.replaceChildren(...rows.map(row => {
        const line = doc.createElement('div');
        line.dataset.event = row.kind;
        const source = doc.createElement('a');
        source.href = row.url;
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        source.textContent = row.title + ' ↗';
        line.append(source);
        const text = doc.createElement('span');
        const detail = row.kind === 'report' && ['business','outlook','fundamental'].includes(view);
        text.textContent = detail && row.note ? row.note : id === 'home' && row.kind === 'expiry' ? '상품별 결제 시점 상이' : row.fact;
        line.append(text);
        if (row.note && !detail && !['home','market-news','ticker'].includes(id) && !(id === 'charts' && view === 'ticker')) {
          const note = doc.createElement('span');
          note.textContent = row.note;
          line.append(note);
        }
        if (row.symbol && !['ticker','fundamental'].includes(id) && !(id === 'charts' && view === 'ticker')) {
          const link = doc.createElement('button');
          link.type = 'button';
          link.dataset.action = 'showTicker';
          link.dataset.arg = row.symbol;
          link.textContent = row.symbol + ' →';
          line.append(link);
        }
        return line;
      }));
      last = signature;
    }
    if (anchor.nextElementSibling !== host) anchor.after(host);
  }
  function sync() {
    const id = doc.querySelector('.page.active')?.id.slice(5);
    if (id !== route) {
      stop?.();
      route = id;
      if (slots[id]) stop = onRouteInputs(root,id,['serverData', ...inputs.map(input => input.key)], landed => {
        if (landed?.has('serverData')) sync();
        else paint();
      });
    }
    paint();
    if (slots[id] && !doc.hidden) {
      const needed = ['macro','fxbond','signal','sentiment','breadth'].includes(id) ? [MARKET_DAY] : inputs;
      for (const input of needed) refreshSharedArtifact(root,input).catch(() => {});
    }
  }
  const events = ['aio:navigationCommitted','aio:pageShown','aio:pageViewChanged','aio:subjectChanged','aio:chartSubjectChanged','visibilitychange'];
  doc.addEventListener('aio:screener-filtered',paint);
  for (const name of events) doc.addEventListener(name,sync);
  sync();
  return () => {
    for (const name of events) doc.removeEventListener(name,sync);
    doc.removeEventListener('aio:screener-filtered',paint);
    stop?.();
    root.clearTimeout(timer);
    host.remove();
  };
}

import { buildKoreaParticipation, participationLead } from '../../domain/market/korea/korea-participation.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { koreaMoveRecord } from '../../domain/briefing/market-read.js';
import { heavyweightLine } from '../../domain/themes/group-strength.js';
import { el } from './dom.js';
import { directionOf, eokAsJoText, eokSharesJo, changeText } from '../../domain/shared/number.js';
import { requestKrInvestorFlows, krInvestorFlowView } from '../../data/kr-investor-flows.js';
import { formatEok } from '../../domain/market/korea/kr-investor-flows.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { dataState } from './data-state.js';
import { kindFold } from './indicator-face.js';
import { onRouteInputs } from '../route-inputs.js';
import { koreaSessionRead } from '../../domain/market/korea/korea-session-read.js';
import { koreaLiveSaid } from '../../domain/market/korea/korea-live.js';
import { koreaPull } from '../../domain/market/day/korea-pull.js';
import { koreaQuoteChip } from './daily-loop.js';
import { buildKoreaIndexSeries } from '../../domain/market/regime/regime-scenarios.js';
import { krxSessionPhase } from '../../domain/market/session/session-phase.js';
import { selectNewsItems } from '../../state/selectors/news.js';
import { EVENT_BRIEFS, KR_INDEX_WEIGHTS, MARKET_DAY } from '../../data/artifact-registry.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../../data/shared-artifacts.js';
// Perf: an optional `store` supplies the native screener rows in place (same rule as scenario-outlook: a
// non-empty native set wins, an empty one defers to the bridge, which owns the pre-publication fallback).
function participationRows(root,store){
  let nativeRows=null;try{nativeRows=store?.getState?.()?.screener?.rows;}catch(_){nativeRows=null;}
  return (Array.isArray(nativeRows)&&nativeRows.length?nativeRows:root._aioGetCanonicalScreenerRows?.())||[];
}
// Once the investor-flow card has data, the sample's missing list names only the investor types still absent.
function missingWithFlows(missing,flows){
  if(flows?.state!=='ok')return missing;
  return missing.flatMap(item=>item!=='외국인·기관 순매수'?[item]:flows.missing.length?[`${flows.missing.join('·')} 순매수`]:[]);
}
export { participationLead };

// The 한국 view's lede under the head (#regime-kr-summary, market-regime.js): the one Korean-session reading
// (korea-session-read.js) — the day's foreign and institutional flow against the week and the month, the stocks that pulled
// the index and the ledger's linked cause — at lede rank (.head-lede), then the order against the US sessions in its own
// line. 12/4: the old line said "외국인 순매수가 받치는 가운데" on a day foreigners sold -9,958억.
function koreaReadOf(root,store){
  const history=root._aioHistory||[];
  const rows=participationRows(root,store);
  const last=koreaMoveRecord(history,{now:Date.now()});
  const pull=last?.date?koreaPull({rows,krWeights:root[KR_INDEX_WEIGHTS.key]||null,sessionDate:last.date,indexChange:last.d1??null,sessionCloseMs:Date.parse(`${last.date}T15:30:00+09:00`),briefs:root[EVENT_BRIEFS.key]?.briefs||[]}):null;
  const fact=(root[MARKET_DAY.key]?.facts||[]).find(row=>row?.kind==='price'&&row.asset==='kospi'&&row.date===last?.date);
  // The session trading now, on 오늘's 한국장 cells' one quote rule (daily-loop.js koreaQuoteChip).
  const quote=(symbol,field)=>koreaQuoteChip({live:root?._liveData?.[symbol]||null,closes:buildKoreaIndexSeries(history,field)});
  const live=koreaLiveSaid({history,live:{kospi:quote('^KS11','kospi'),kosdaq:quote('^KQ11','kosdaq')},phase:krxSessionPhase(Date.now())});
  return koreaSessionRead({history,flows:krInvestorFlowView(root),pull,cause:fact?.cause?.word||null,news:sessionNews(root,store),live});
}
// Every news row the page holds (the news store, the intraday feed, the six-hour slots): the lede reads the session's
// closing wrap report among them (index-wrap-report.js), the one the news screen's "관련 움직임" chip ties to the index.
function sessionNews(root,store){
  const timeline=root?._serverMarketTimeline||{};
  return [...selectNewsItems(store?.getState?.()||{}),...(Array.isArray(root?._serverNewsIntraday)?root._serverNewsIntraday:[]),
    ...(timeline.current?.headlines||[]),...(Array.isArray(timeline.slots)?timeline.slots:[]).flatMap(slot=>slot?.headlines||[])];
}
function paintKoreaWhy(doc,root,store){
  const head=doc.getElementById('regime-kr-summary');if(!head)return;
  if(sharedArtifactIsStale(root,KR_INDEX_WEIGHTS.key,KR_INDEX_WEIGHTS))refreshSharedArtifact(root,KR_INDEX_WEIGHTS).catch(()=>{});
  const read=koreaReadOf(root,store);
  // One basis time per screen: while a KRX session trades, its moment and move lead the view above the last
  // close's head (market-regime.js #regime-kr-summary, dated by itself), so a "12/10 올랐고" never reads as now.
  let now=doc.getElementById('regime-kr-live');
  // Right under the card title, above the session bridge market-regime.js moves there during the session.
  if(!now){now=el(doc,'p',null,'mk-kr-head mk-kr-live');now.id='regime-kr-live';const top=doc.querySelector('#regime-kr-fold > .mk-lower__head');if(top)top.after(now);else head.before(now);}
  now.textContent=read?.live?.said.text?`${read.live.said.text}.`:'';
  now.hidden=!now.textContent;
  let line=doc.getElementById('regime-kr-why');
  if(!line){line=el(doc,'p',null,'head-lede mk-kr-why');line.id='regime-kr-why';head.after(line);}
  line.className='head-lede mk-kr-why';
  line.textContent=read?.lede.text||'';
  line.hidden=!line.textContent;
  // The order against the US sessions leads the 미국에서 한국으로 block under the index cards (index.html).
  const order=doc.getElementById('regime-kr-order');
  if(order){order.textContent=read?.order.text||'';order.hidden=!order.textContent;}
}

export function renderKoreaParticipation({documentRef:doc,root,store=null}) {
  const board=doc.getElementById('regime-board-kr');if(!board)return;
  let host=doc.getElementById('regime-kr-participation');
  if(!host){host=el(doc,'section');host.id='regime-kr-participation';host.className='regime-kr-participation';(doc.getElementById('regime-kr-link')||board).after(host);}
  renderKrInvestorFlows({documentRef:doc,root,before:host}); // 개편 v2 (5n)
  const rows=participationRows(root,store);
  // The KOSPI 1-/5-session change (same KRX close record as 시장 상태) goes beside the sample's own medians.
  const kr=koreaMoveRecord(root._aioHistory||[],{now:Date.now()});
  const model=buildKoreaParticipation({rows,themes:root.KR_THEME_MAP||{},index:kr?{date:kr.date,d1:kr.d1,d5:kr.d5}:null});root.__aioKoreaParticipation=model;
  paintKoreaWhy(doc,root,store);
  // The lede reads the flows, the KOSPI weights and the day ledger, which can land after this render.
  onRouteInputs(root,'signal',['_aioKrInvestorFlows','_aioHistory','screenerRows','serverData','liveQuotes',KR_INDEX_WEIGHTS.key,MARKET_DAY.key,EVENT_BRIEFS.key],()=>paintKoreaWhy(doc,root,store),'korea-session-lede');
  // The list is ranked by 3-month return, some of it negative and falling over the month — it is named by its window
  // (3개월 수익률 상위), with the 1-month return beside each theme, never as 강한 테마.
  // The sample's participation is 한국's; which Korean themes lead is 테마와 섹터 › 한국's, so the ranked list is this block's raw table.
  const title=el(doc,'h3','한국 종목 참여도');host.replaceChildren(title);
  if(!model.available){host.append(el(doc,'p',model.headline));host.hidden=true;return model;}host.hidden=false;
  // One sentence: what the share above the 50-day line says against the index's move; the figures are the tiles below.
  const lead=participationLead(model,kr);if(lead){const p=el(doc,'p',lead);p.className='flow-lead';host.append(p);}
  host.append(el(doc,'p',`${shortDate(model.date)} 한국 종가${model.delayed?', 지연':''}, ${model.observed === model.population ? `AIO 추적 종목(한국) ${model.population}개` : `AIO 추적 종목(한국) ${model.population}개 중 ${model.observed}개`}`,'mk-kr-date'));
  const metrics=el(doc,'dl');metrics.className='regime-kr-metrics';
  for(const [label,value] of [['50일선 위',model.breadth50],['200일선 위',model.breadth200]]) if(value.pct!=null)metrics.append(el(doc,'dt',label),el(doc,'dd',`${value.pct.toFixed(1)}% (${value.above}/${value.count}개)`));
  if(model.returns.ret1m!=null)metrics.append(el(doc,'dt','1개월 수익률 중간값'),el(doc,'dd',`${model.returns.ret1m.toFixed(1)}%`));host.append(metrics);
  if(model.groups.length){const fold=kindFold(doc,'raw-table','3개월 수익률 상위 한국 테마, 표본 중간값');const turnedOf=group=>{const recent=directionOf(group.ret1m,1),longer=directionOf(group.ret3m,1);return recent!=null&&longer!=null&&recent!==longer;};const turnedCount=model.groups.filter(turnedOf).length;if(turnedCount)fold.append(el(doc,'p',`${model.groups.length}개 중 ${turnedCount}개는 최근 1개월 방향이 3개월과 반대입니다.`,'regime-kr-heavy'));const list=el(doc,'ul');
    for(const group of model.groups){const item=el(doc,'li');const pc=v=>changeText(v);const turned=turnedOf(group);
      item.append(el(doc,'strong',`${group.themeName} 3개월 ${pc(group.ret3m)}, 1개월 ${group.ret1m==null?'미확인':pc(group.ret1m)}, ${group.members}/${group.listed}개`));if(turned){const note=el(doc,'p',`1개월 ${group.ret1m<0?'하락':'상승'} 반전`);note.className='regime-kr-heavy';item.append(note);}
      // Beginners read company names, not 096770.KS codes; the exact registry name only (no guessing), code in the tooltip.
      const nameOf=member=>root.KR_STOCK_DB?.[String(member.sym||'').slice(0,6)]?.name||member.name||member.sym;
      const codes=el(doc,'div',group.constituents.map(nameOf).join(', '));codes.title=group.constituents.map(member=>`${nameOf(member)} ${member.sym}`).join('\n');codes.className='regime-kr-tickers';item.append(codes);
      // The equal-weight median can hide the largest names; one line when they moved apart from it.
      const heavy=heavyweightLine(group,nameOf);if(heavy){const note=el(doc,'p',heavy);note.className='regime-kr-heavy';item.append(note);}
      list.append(item);}fold.append(list);const themes=el(doc,'button','한국 테마 → 테마와 섹터','flow-next-link');themes.type='button';themes.addEventListener('click',()=>{root.showPage?.('themes');root._aioShowPageView?.('page-themes','korea',{byReader:true});});host.append(fold,themes);}
  // the 다음에 관찰할 연결 sentences left the screen (model.watch stays for the AI context); the sample basis is a method fold.
  koreaPendingNote(doc,root,kr?.date||null,model.date);
  // The note's inputs (the flows file, the KOSPI close, the rows) can land after this render: it repaints on their keys.
  onRouteInputs(root,'signal',['_aioKrInvestorFlows','_aioHistory','screenerRows','serverData'],()=>{renderKrInvestorFlows({documentRef:doc,root});const k=koreaMoveRecord(root._aioHistory||[],{now:Date.now()});koreaPendingNote(doc,root,k?.date||null,root.__aioKoreaParticipation?.date||null);},'korea-pending-note');
  const basis=el(doc,'details');basis.dataset.foldKind='method';basis.append(el(doc,'summary','표본 기준과 빠진 자료'),el(doc,'p',`AIO 추적 종목(한국) 가운데 같은 기준일에 종가가 있는 표본입니다. ${model.excluded ? `늦거나 기준일이 없는 ${model.excluded}개는 제외합니다. ` : ''}신고가·수급 숫자를 역산하지 않습니다.`),el(doc,'p',`아직 연결되지 않은 자료: ${missingWithFlows(model.missing,root.__aioKrInvestorFlowView).join(', ')||'없음'}`));host.append(basis);
  return model;
}

// The 한국 head reads the newest KOSPI close; the flow and participation blocks below can lag it by a session (12/3 replay:
// head 12/3, blocks 12/2). One line under the head names what is still that earlier session, in the page's 집계 전 wording.
function koreaPendingNote(doc,root,kospiDate,participationDate){
  const head=doc.getElementById('regime-kr-summary');
  if(!head)return;
  let note=doc.getElementById('regime-kr-pending');
  const flowDates=(root.__aioKrInvestorFlowView?.state==='ok'?root.__aioKrInvestorFlowView.markets:[]).map(m=>m.date).filter(Boolean);
  const behind=[['투자자별 매매',flowDates.length?flowDates.sort()[0]:null],['종목 참여도',participationDate]].filter(([,date])=>date&&kospiDate&&String(date).slice(0,10)<kospiDate);
  if(!behind.length){if(note)note.hidden=true;return;}
  if(!note){note=el(doc,'p',null,'mk-kr-date regime-kr-pending');note.id='regime-kr-pending';head.insertAdjacentElement('afterend',note);}
  const dates=[...new Set(behind.map(([,date])=>shortDate(String(date).slice(0,10))))];
  note.textContent=`${behind.map(([name])=>name).join('·')} ${dates.join('·')} 기준`;
  note.hidden=false;
}

// 개편 v2 (5n) 투자자별 순매수: the latest session's net purchase per investor type (diverging bars on one scale per
// market, Korean colours: net buying red, net selling blue) and each published series' last 20 sessions with 5-/20-session
// sums. Source: public-data/kr-investor-flows.json (v59.70 Naver Finance, KRX figures). Until the first collection the card says so.
const KR_FLOW_SOURCE_NOTE = '한국거래소 정보데이터시스템의 투자자별 자료는 거래소의 사전 허락 없이 복제·재배포할 수 없어 쓰지 않습니다.';
const tone = (value) => value > 0 ? 'kr-up' : value < 0 ? 'kr-down' : '';
function flowMarket(doc, market) {
  const box = el(doc, 'div', null, 'kr-flows-market');
  box.dataset.market = market.id;
  const head = el(doc, 'div', null, 'kr-flows-market-head');
  head.append(el(doc, 'strong', market.label), el(doc, 'span', `억 원, ${shortDate(market.date)}${market.stale ? ', 지연' : ''}`, 'kr-flows-unit'));
  box.append(head);
  // One scale per market: the largest single-session amount among the drawn series' last 20 sessions, so the bar says how
  // big today is against the recent month even when the source publishes one investor type only.
  const max = Math.max(1, ...market.rows.map((row) => Math.abs(row.value ?? 0)), ...market.trends.flatMap((trend) => trend.points.map((p) => Math.abs(p.value))));
  for (const row of market.rows) {
    const line = el(doc, 'div', null, 'kr-flow-row');
    const track = el(doc, 'div', null, 'kr-flow-track');
    if (row.value != null && row.value !== 0) {
      const fill = el(doc, 'span', null, `kr-flow-fill ${row.value > 0 ? 'is-up' : 'is-down'}`);
      fill.style.width = `${(Math.abs(row.value) / max * 50).toFixed(1)}%`;
      track.append(fill);
    }
    line.append(el(doc, 'span', row.label, 'kr-flow-label'), track, el(doc, 'b', row.value == null ? `— (${shortDate(row.date)}까지)` : formatEok(row.value), `kr-flow-value ${tone(row.value)}`.trim()));
    box.append(line);
  }
  for (const trend of market.trends) {
    const wrap = el(doc, 'div', null, 'kr-flow-trend');
    wrap.append(el(doc, 'span', `${trend.label} 최근 ${trend.sessions}거래일`, 'kr-flow-trend-title'));
    const cols = el(doc, 'div', null, 'kr-flow-cols');
    cols.setAttribute('role', 'img');
    cols.setAttribute('aria-label', `${market.label} ${trend.label} 순매수 최근 ${trend.sessions}거래일: ${trend.points.map((p) => `${shortDate(p.date)} ${formatEok(p.value)}`).join(', ')}`);
    const peak = Math.max(1, ...trend.points.map((p) => Math.abs(p.value)));
    for (const point of trend.points) {
      const col = el(doc, 'span', null, `kr-flow-col${point.value > 0 ? ' is-up' : point.value < 0 ? ' is-down' : ''}`);
      col.style.height = `${Math.max(2, Math.abs(point.value) / peak * 50).toFixed(1)}%`;
      col.title = `${shortDate(point.date)} ${formatEok(point.value)} 원`;
      cols.append(col);
    }
    const sums = el(doc, 'p', null, 'kr-flow-sums');
    const inJo = eokSharesJo([trend.sum5, trend.sum20]);
    const part = (label, value) => { const span = el(doc, 'span', `${label} ${value == null ? '—' : inJo ? eokAsJoText(value) : formatEok(value)}`, tone(value)); return span; };
    sums.append(part('5거래일 합계', trend.sum5), el(doc, 'span', ', '), part(`${trend.sessions}거래일 합계`, trend.sum20));
    wrap.append(cols, sums);
    box.append(wrap);
  }
  return box;
}

/** Who bought the KOSPI over the last five sessions: the largest net buyer and the largest net seller by their 5-session sums. */
export function flowsLead(view) {
  const market = (view?.markets || []).find((m) => m.id === 'kospi') || view?.markets?.[0];
  const sums = (market?.trends || []).filter((trend) => Number.isFinite(trend.sum5) && trend.sum5 !== 0);
  if (!market || !sums.length) return '';
  const buyer = sums.filter((t) => t.sum5 > 0).sort((a, b) => b.sum5 - a.sum5)[0];
  const seller = sums.filter((t) => t.sum5 < 0).sort((a, b) => a.sum5 - b.sum5)[0];
  const subj = (label) => `${label}${/[가-힣]/.test(label.slice(-1)) && (label.slice(-1).charCodeAt(0) - 0xac00) % 28 ? '이' : '가'}`;
  if (buyer && seller) return `${shortDate(market.date)}까지 5거래일 ${market.label}에서는 ${subj(buyer.label)} ${formatEok(buyer.sum5)} 순매수했고 ${subj(seller.label)} ${formatEok(seller.sum5)} 순매도했습니다.`;
  const one = buyer || seller;
  return `${shortDate(market.date)}까지 5거래일 ${market.label}에서는 ${subj(one.label)} ${formatEok(one.sum5)} 순${one.sum5 > 0 ? '매수' : '매도'}했습니다.`;
}

export function renderKrInvestorFlows({ documentRef: doc, root, before = null, nowMs = Date.now() } = {}) {
  const board = doc?.getElementById?.('regime-board-kr');
  if (!board) return null;
  let host = doc.getElementById('regime-kr-flows');
  if (!host) {
    host = el(doc, 'section', null, 'kr-flows');
    host.id = 'regime-kr-flows';
    host.setAttribute('aria-labelledby', 'regime-kr-flows-title');
    if (before) before.before(host); else board.after(host);
  }
  requestKrInvestorFlows(root, coalescedRepaint(host, 'kr-flows', () => renderKrInvestorFlows({ documentRef: doc, root }))); // one repaint per arrival, not per render
  const view = krInvestorFlowView(root, nowMs);
  root.__aioKrInvestorFlowView = view;
  // v59.70 (ui-states): before the first collection the block is not drawn at all (no '수집 전' cell); the shared artifact
  // is asked on every render, so the first published flows bring it back by themselves.
  host.hidden = view.state === 'pending';
  const key = view.state === 'ok' ? `ok|${view.generatedAt}|${view.markets.map((m) => m.date).join(',')}` : `${view.state}|${view.reason || ''}`;
  if (host.dataset.krFlowsKey === key) return view;
  host.dataset.krFlowsKey = key;
  const head = el(doc, 'div', null, 'kr-flows-head');
  // Plain words for the reader instead of pipeline terms. v59.70: Naver carries all three investor
  // types, so the title narrows to 외국인 only when a collection actually lacks 개인 and 기관.
  const foreignOnly = view.state === 'ok' && view.missing.includes('개인') && view.missing.includes('기관');
  const title = el(doc, 'h3', foreignOnly ? '외국인 순매수' : '투자자별 순매수');
  title.id = 'regime-kr-flows-title';
  head.append(title);
  if (view.state !== 'ok') {
    host.removeAttribute('data-observed-at');
    // v58.75 (persona review): before the first collection the card was a heading over an empty slot; it is one line now.
    if (view.state === 'pending') { host.replaceChildren(); return view; }
    // The shared loading / error / empty look (data-state.js); the source is Naver now, not 한국은행.
    const state = view.state === 'loading' ? { state: 'loading', lines: 2 }
      : view.reason === 'fetch-failed' ? { state: 'error', text: '투자자별 순매수를 불러오지 못했습니다', onRetry: () => renderKrInvestorFlows({ documentRef: doc, root }) }
      : { state: 'empty', text: '이번 수집에는 투자자별 순매수가 없습니다' };
    if (view.state === 'loading') host.setAttribute('aria-busy', 'true'); else host.removeAttribute('aria-busy');
    host.replaceChildren(head, dataState(doc, state));
    return view;
  }
  host.removeAttribute('aria-busy');
  const latest = view.markets.map((m) => m.date).sort().at(-1);
  // The chip keeps the date only; the source is its hover and the folded 기준 (owner: sources off screen).
  const chip = el(doc, 'span', `${shortDate(latest)}${view.sourceStale ? ', 지연' : ''}`, 'basis-chip');
  chip.title = view.sourceChip;
  head.append(chip);
  host.setAttribute('data-observed-at', latest);
  host.setAttribute('data-source-kind', view.sourceKind);
  const grid = el(doc, 'div', null, 'kr-flows-grid');
  grid.append(...view.markets.map((market) => flowMarket(doc, market)));
  const lead = flowsLead(view);
  const nodes = [head, ...(lead ? [el(doc, 'p', lead, 'kr-flows-lead')] : []), grid];
  if (view.missing.length) nodes.push(el(doc, 'p', `${view.missing.join('·')}은 공개 출처 없음`, 'kr-flows-note'));
  const basis = el(doc, 'details', null, 'kr-flows-basis');
  basis.dataset.foldKind = 'method'; // the definition, the reading caveat and the provider of the flows
  basis.append(el(doc, 'summary', '기준'),
    el(doc, 'p', '순매수는 그날 산 금액에서 판 금액을 뺀 값입니다. +는 순매수(빨강), −는 순매도(파랑)이며, 막대 길이는 같은 시장의 최근 20거래일 가운데 가장 큰 하루와 비교한 크기입니다.'),
    el(doc, 'p', '한국 증시는 외국인 보유 비중이 높아 원화가 약할 때 외국인 순매도가 지수 하락과 함께 나타나는 일이 잦습니다. 하루 수급은 다음 날 방향을 말해 주지 않습니다.'),
    el(doc, 'p', `출처: ${view.source}, 단위 억 원.${view.basis ? ` ${view.basis}.` : ''}`),
    ...(view.missing.length ? [el(doc, 'p', `${view.missing.join('·')} 순매수가 없는 이유: ${KR_FLOW_SOURCE_NOTE}`)] : []));
  nodes.push(basis);
  host.replaceChildren(...nodes);
  return view;
}

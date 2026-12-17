// 종목 개요의 아래 세 블록 (DESIGN §4 종목, after the price, this quarter, the next report and 회사 소식 of
// ticker-context.js): 5 쟁점 — the one issue the stock turns on, one line to 쟁점과 전망; 6 사업 — three lines (what it is,
// its revenue by segment as bars, its place in the AI value chain) and the named buyers and rivals as chips, one line to the
// full account; 7 재무 — four figure cells with a fixed state word and the way to 재무 공시. Nothing folds but 원자료 표 /
// 계산 방법 / 데이터 출처 (indicator-face.js kindFold).
// 쟁점과 전망 is the screen's next view: the issue with one table of what holds or breaks the story (cells cut to 120
// characters, the full text in a raw-table fold), what the price already discounts, what the next report is read on with
// the dated events ahead, the business in three lines and governance. 사업 is the third view: the business account (사업
// 자세히, with the structures under the numbers and the company's plan) and 밸류체인 안의 자리.
// The facts come from src/domain/entity/company-overview.js and the story file; this module only lays them out. Sources
// stay off the face; dates stay on the figures.
import { el } from './dom.js';
import { indicatorRow, kindFold, rawTable } from './indicator-face.js';
import { amountScale, moneyText, segmentShareOverflow, storyFreshness, upcomingStoryItems, CASH_USE_LABEL, POSITION_LABEL } from '../../domain/entity/company-story.js';
import { sectorLabel } from '../../domain/screener/sector-label.js';
import { readNumber, signedText } from '../../domain/shared/number.js';
import { hasLeadingIsoDay } from '../../domain/shared/session-date.js';
import { datedStory, withoutUnfound } from '../../domain/fundamental/research-text.js';
import { segmentFaceName } from '../../domain/entity/segment-names.js';
import { reconcileStory, reconciledText } from '../../domain/entity/story-reconcile.js';
import { storyResultHead } from '../../domain/entity/company-overview.js';

const has = (value) => value != null && value !== '' && !(Array.isArray(value) && !value.length);
const mdOf = (date) => (hasLeadingIsoDay(date) ? `${Number(String(date).slice(5, 7))}/${Number(String(date).slice(8, 10))}` : String(date || ''));
const signed = (value) => (readNumber(value) == null ? null : signedText(readNumber(value), 1, '%'));

function section(doc, id, title) {
  const box = el(doc, 'section', null, 'co-section');
  box.dataset.companySection = id;
  const head = el(doc, 'h2', title, 'co-section__title');
  head.id = `ticker-company-${id}`;
  box.setAttribute('aria-labelledby', head.id);
  box.append(head);
  return box;
}

function block(doc, title, ...nodes) {
  const box = el(doc, 'div', null, 'co-block');
  box.append(el(doc, 'h3', title, 'co-block__title'), ...nodes.filter(Boolean));
  return box;
}
function list(doc, items, className = 'co-list') {
  const ul = el(doc, 'ul', null, className);
  for (const item of items) if (has(item)) ul.append(typeof item === 'string' ? el(doc, 'li', item) : item);
  return ul;
}
// "when what" rows (a roadmap step, a deciding fact, an upcoming event): the date in bold.
function datedList(doc, rows) {
  return list(doc, rows.filter((row) => has(row?.what) || has(row?.event)).map((row) => {
    const li = el(doc, 'li');
    const when = hasLeadingIsoDay(row.when || row.date || '') ? mdOf(row.when || row.date) : (row.when || row.date || '');
    if (when) li.append(el(doc, 'b', when), doc.createTextNode(' '));
    li.append(doc.createTextNode(row.what || row.event));
    // A past item reconciled with the newer report (story-reconcile.js) carries its result under it.
    if (row.result?.text) li.append(el(doc, 'span', row.result.text, `co-result is-${row.result.state}`));
    return li;
  }));
}
// A researched line and, once a newer report decided it, its result after it (story-reconcile.js).
const withResult = (text, result) => (result?.text ? `${text} → ${result.text}` : text);
// Two (or more) titled readings side by side; text or a list each. Null when none has content.
function pairOf(doc, parts) {
  const cells = parts.filter(([, value]) => has(value)).map(([title, value]) => {
    const cell = el(doc, 'div', null, 'co-cell');
    cell.append(el(doc, 'h4', title, 'co-cell__title'), Array.isArray(value) ? list(doc, value) : el(doc, 'p', value, 'co-text'));
    return cell;
  });
  if (!cells.length) return null;
  const box = el(doc, 'div', null, 'co-pair');
  box.append(...cells);
  return box;
}

// Segment revenue as bars of one currency. An unknown share (null) prints no percentage, and a share the file does not
// give is read against the company's revenue, not the listed segments' sum.
export function segmentBars(doc, earnings) {
  const segs = (earnings?.segments || []).map((s) => ({ ...s, scale: amountScale(s.revenue, s.unit) })).filter((s) => s.scale > 0);
  if (!segs.length) return null;
  const currencyOf = (unit) => (String(unit || '').match(/^[A-Z]{3}/i)?.[0] || '').toUpperCase();
  if (new Set(segs.map((s) => currencyOf(s.unit))).size > 1) return null;
  const max = Math.max(...segs.map((s) => s.scale));
  const revenueScale = currencyOf(earnings?.revenue?.unit) === currencyOf(segs[0].unit) ? amountScale(earnings?.revenue?.value, earnings?.revenue?.unit) : null;
  const shareOf = (s) => (s.share === null ? null : readNumber(s.share) != null ? readNumber(s.share)
    : revenueScale > 0 ? (s.scale / revenueScale) * 100 : null);
  const box = el(doc, 'div', null, 'co-bars');
  box.setAttribute('role', 'img');
  const label = `사업부별 매출: ${segs.map((s) => `${segmentFaceName(s)} ${moneyText(s.revenue, s.unit)}`).join(', ')}`;
  box.setAttribute('aria-label', label);
  for (const s of segs) {
    const row = el(doc, 'div', null, 'co-bar');
    const track = el(doc, 'span', null, 'co-bar__track');
    const fill = el(doc, 'span', null, 'co-bar__fill');
    fill.style.width = `${((s.scale / max) * 100).toFixed(1)}%`;
    track.append(fill);
    const share = shareOf(s);
    row.append(el(doc, 'span', segmentFaceName(s), 'co-bar__name'), track, el(doc, 'span', `${moneyText(s.revenue, s.unit)}${share != null ? `, ${Math.round(share)}%` : ''}${s.yoy != null ? `, ${signed(s.yoy)}` : ''}`, 'co-bar__value'));
    box.append(row);
  }
  // Shares are of the consolidated revenue, as filed; segment revenue counts sales between segments that the
  // consolidated figure eliminates, so the shares can add past 100% (삼성전자 3Q26: 75+27+4+2). The bars stay as filed
  // (normalising would misstate each segment's share of revenue) and say why the sum passes 100%.
  const overflow = segmentShareOverflow(segs.map(shareOf), segs.reduce((sum, s) => sum + s.scale, 0), revenueScale > 0 ? revenueScale : null);
  if (overflow != null) {
    const note = `비중은 연결 매출 대비이고, 부문 매출에는 연결에서 빠지는 부문 간 거래가 들어 있어 합이 ${overflow}%입니다.`;
    box.setAttribute('aria-label', `${label}. ${note}`);
    box.append(el(doc, 'p', note, 'co-bars__note'));
  }
  return box;
}

// ── 사업 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A report or quarter filing that came after the research day: the researched text below it is the report before.
const staleWhen = (freshness) => (freshness.newReport ? `${mdOf(freshness.newReport)} 새 실적 발표` : `${Number(freshness.newQuarterEnd.slice(5, 7))}월 ${Number(freshness.newQuarterEnd.slice(8, 10))}일에 끝난 분기 공시`);
function staleNote(doc, freshness, rest = '') {
  if (freshness?.state !== 'stale') return null;
  return el(doc, 'p', `${staleWhen(freshness)} 이전 조사입니다.${rest ? ` ${rest}` : ''}`, 'co-stale');
}
// On 개요 and 사업 the same fact is the block's date label, small beside its title, not a banner.
function dateLabel(box, text) {
  const head = text ? box?.querySelector(':scope > h2') : null;
  if (!head) return box;
  head.classList.add('co-section__head');
  head.append(el(box.ownerDocument, 'span', text, 'co-section__date'));
  return box;
}
const staleLabel = (freshness) => (freshness?.state === 'stale' ? `${staleWhen(freshness)} 이전 조사` : '');

// The 사업 view's account of the business: three sections a reader takes in order — what it sells and to whom, how the
// money comes in, and who it competes and builds with (AI included). Each section is one body of headed paragraphs, so
// the view is three blocks however long the research is (round 14-5, DESIGN §2). The overview carries three lines of it
// (businessGlance).
function essay(doc, id, title, groups, lead = null) {
  const shown = groups.filter(([, ...nodes]) => nodes.some(Boolean));
  if (!shown.length) return null;
  const box = section(doc, id, title);
  const body = el(doc, 'div', null, 'co-essay');
  for (const [sub, ...nodes] of shown) {
    const group = el(doc, 'div', null, 'co-block');
    if (sub) group.append(el(doc, 'h3', sub, 'co-block__title'));
    group.append(...nodes.filter(Boolean));
    body.append(group);
  }
  box.append(...[lead, body].filter(Boolean));
  return box;
}
const paragraph = (doc, text, prefix = '') => (has(text) ? el(doc, 'p', `${prefix}${text}`, 'co-text') : null);

function businessSection(doc, { story, profile, freshness, inMap = false, earnings = story?.earnings }) {
  if (story) {
    const stale = staleLabel(freshness);
    // The design text sometimes opens on the moat paragraph before it ("이런 생태계 위에서 …"); then that paragraph leads.
    const design = story.design?.text, moat = story.moat?.text;
    const what = has(design) && has(moat) && /^(이런|이러한|그런|이를|이|그)\s/.test(design) ? [moat, design] : [design || moat].filter(has);
    const sell = story.sell || {};
    const customers = (sell.customers || []).slice(0, 4);
    const hood = (story.underTheHood || []).filter((item) => has(item?.title) && has(item?.text));
    const bars = segmentBars(doc, earnings);
    const flow = story.moneyFlow || {};
    const steps = flow.steps || [];
    const st = story.strategy || {};
    const roadmap = (st.roadmap || []).filter((row) => has(row?.what));
    const make = story.make || {};
    const makers = (make.partners || []).slice(0, 6);
    const comp = story.competition || {};
    const ai = story.aiChain || {};
    return [
      dateLabel(essay(doc, 'business-detail', '제품과 고객', [
        ['무엇을 파나', ...what.map((text) => paragraph(doc, text))],
        ['누구에게 파나', paragraph(doc, sell.text), customers.length ? list(doc, customers) : null, paragraph(doc, sell.concentration, '고객 집중: ')],
        // The structures under the numbers read as part of the business (its targets are 쟁점과 전망's).
        ['사업을 움직이는 구조', ...hood.flatMap((item) => [el(doc, 'h4', item.title, 'co-cell__title'), paragraph(doc, item.text)])]
      ]), stale),
      essay(doc, 'business-money', '돈이 들어오는 길', [
        ['매출을 움직이는 것', paragraph(doc, flow.text),
          bars ? el(doc, 'p', `사업부별 매출${earnings?.period ? `, ${String(earnings.period).replace(/\s*\(.*$/, '')}` : ''}`, 'co-figure-title') : null, bars,
          paragraph(doc, flow.pricing, '과금 방식: ')],
        ['', steps.length ? kindFold(doc, 'raw-table', `돈이 들어오는 길 ${steps.length}단계`, [rawTable(doc, steps.map((hop) => [`${hop.from} → ${hop.to}`, hop.what]), '돈이 들어오는 길')]) : null],
        ['회사가 밝힌 계획', paragraph(doc, st.goal), roadmap.length ? datedList(doc, roadmap) : null, paragraph(doc, st.vision)]
      ]),
      essay(doc, 'business-compete', '생산과 경쟁 구도', [
        ['누가 만드나', paragraph(doc, make.text), makers.length ? list(doc, makers) : null],
        ['경쟁', pairOf(doc, [['지금 이기는 이유', comp.edge], ['점유율을 뺏길 수 있는 길', comp.threats]]), paragraph(doc, comp.text)],
        // A company on the AI map has its position under 밸류체인 안의 자리; one outside it reads it here.
        ['AI', !inMap ? paragraph(doc, ai.position) : null, pairOf(doc, [['AI가 실적에 닿는 길', ai.upside], ['AI가 위협이 되는 경우', ai.risk]]), paragraph(doc, ai.aiRevenue, '공개된 AI 관련 수치: ')]
      ])
    ].filter(Boolean);
  }
  const box = section(doc, 'business-detail', '사업');
  // No researched story: only the listing's own facts.
  const facts = [['분류', profile?.kind], ['섹터', profile?.sector ? sectorLabel(profile.sector) : null], ['업종', profile?.industry]].filter(([, value]) => has(value));
  const factList = el(doc, 'dl', null, 'co-facts');
  for (const [label, value] of facts) factList.append(el(doc, 'dt', label), el(doc, 'dd', value));
  if (facts.length) box.append(factList);
  box.append(el(doc, 'p', profile?.description || '사업 설명 자료 없음', profile?.description ? 'co-text' : 'co-empty'));
  return box;
}

// 개요's 사업: three lines and the named companies around it; the full account is one tap away (사업 자세히).
function businessGlance(doc, { story, profile, place, what, freshness, openTicker, openDetail, id = 'business', title = '사업', earnings = story?.earnings }) {
  // A profile written before the latest report says so as the block's date label; the result above is never held by it.
  const box = dateLabel(section(doc, id, title), story ? staleLabel(freshness) : '');
  box.append(el(doc, 'p', what || profile?.description || '사업 설명 자료 없음', what || profile?.description ? 'co-text' : 'co-empty'));
  const bars = story ? segmentBars(doc, earnings) : null;
  if (bars) box.append(...[earnings !== story.earnings && earnings?.period ? el(doc, 'p', `사업부별 매출, ${earnings.period}`, 'co-figure-title') : null, bars].filter(Boolean));
  if (place?.inMap && place.layer) {
    // The layer by its name, its number and description on the hover (the 7-layer map is 사업's).
    const layer = el(doc, 'p', `AI 밸류체인 안의 자리: ${place.layer.title}`, 'co-layer');
    layer.title = `${place.layer.n}층${place.layer.desc ? `, ${place.layer.desc}` : ''}`;
    box.append(layer);
  }
  const groups = [['사 주는 곳', place?.customers], ['겨루는 곳', place?.rivals]].filter(([, rows]) => rows?.length);
  for (const [title, rows] of groups) {
    const row = el(doc, 'div', null, 'co-chiprow');
    row.append(el(doc, 'span', title, 'co-chiprow__label'), nameChips(doc, rows, openTicker, 4));
    box.append(row);
  }
  if (typeof openDetail === 'function' && (story || place?.inMap)) {
    const go = el(doc, 'button', '사업과 밸류체인 자세히, 사업에서 보기 →', 'flow-next-link co-link');
    go.type = 'button';
    go.dataset.openRoute = 'ticker-business';
    go.addEventListener('click', openDetail);
    box.append(go);
  }
  return box;
}

// 개요's 쟁점: the issue in one line and the way to 쟁점과 전망.
function issueSection(doc, story, openOutlook) {
  const question = story?.debate?.question;
  const box = section(doc, 'issue', '쟁점');
  if (has(question)) box.append(el(doc, 'p', question, 'co-lead'));
  const go = el(doc, 'button', '쟁점과 전망 →', 'flow-next-link co-link');
  go.type = 'button';
  go.dataset.companyNext = 'outlook';
  go.dataset.openRoute = 'ticker-outlook';
  go.addEventListener('click', openOutlook);
  // One row of links: 내 메모's line (entity.js paintMemoEntry) joins this row beside 쟁점과 전망.
  const links = el(doc, 'div', null, 'co-linkrow');
  links.append(go);
  box.append(links);
  return box;
}

// ── 밸류체인 안의 자리 ────────────────────────────────────────────────────────────────────────────────────────────────
function nameChips(doc, rows, openTicker, limit = 6) {
  const box = el(doc, 'div', null, 'co-chips');
  // A listed company is named in Korean when the registry has it ("Advanced Micro Devices AMD" put English on the face).
  const names = doc?.defaultView?.AIO_TICKER_NAME_REGISTRY?.entries || {};
  for (const row of rows.slice(0, limit)) {
    const name = (row.symbol && names[row.symbol]?.kr) || row.name;
    const chip = el(doc, row.symbol && typeof openTicker === 'function' ? 'button' : 'span', row.symbol && name !== row.symbol ? `${name} ${row.symbol}` : name, 'sx-chip sx-chip--sm co-chip');
    // What the money pays for sits beside the name: one 사 주는 곳 list holds a foundry order and an ad-inventory payment.
    const what = withoutUnfound(row.what);
    if (what) chip.append(el(doc, 'span', ` · ${what}`, 'co-chip__what'));
    if (chip.tagName === 'BUTTON') { chip.type = 'button'; chip.dataset.symbol = row.symbol; chip.setAttribute('aria-label', `${name}${row.what ? `(${row.what})` : ''} 종목 개요 열기`); chip.addEventListener('click', () => openTicker(row.symbol)); }
    box.append(chip);
  }
  if (rows.length > limit) box.append(el(doc, 'span', `외 ${rows.length - limit}곳`, 'co-more'));
  return box;
}

// How this industry earns, cycles and misleads is the research library's 산업 지도 reading; the screen links to it.
function industryLink(doc, industry, openIndustry) {
  if (!industry || typeof openIndustry !== 'function') return null;
  const go = el(doc, 'button', '이 업종이 돌아가는 방식, 산업 지도에서 읽기 →', 'flow-next-link co-link');
  go.type = 'button';
  go.dataset.industryDomain = industry.domain;
  go.addEventListener('click', () => openIndustry(industry.domain));
  return go;
}

function placeSection(doc, { place, story, industry = null, openTicker, openMap, openIndustry }) {
  const box = section(doc, 'place', '밸류체인 안의 자리');
  if (!place?.inMap) {
    const rivals = (place?.rivals || []).slice(0, 4).map((row) => row.name);
    box.append(el(doc, 'p', `AI 밸류체인 지도에 없는 회사입니다${place?.storyLayerLabel ? `(회사 이야기 분류: ${place.storyLayerLabel})` : ''}.${rivals.length ? ` 같은 시장에서 겨루는 곳: ${rivals.join(', ')}.` : ''}`, 'co-text'));
    if (place?.partners?.length) box.append(block(doc, `함께 일하는 곳 ${place.partners.length}`, nameChips(doc, place.partners, openTicker)));
    const industryGo = industryLink(doc, industry, openIndustry);
    if (industryGo) box.append(industryGo);
    return box;
  }
  if (place.layer) {
    const where = el(doc, 'p', null, 'co-layer');
    where.append(el(doc, 'b', `${place.layer.n}층 ${place.layer.title}`), doc.createTextNode(` (${place.layer.desc})`));
    box.append(where);
  }
  const position = withoutUnfound(place.position);
  if (has(position)) box.append(el(doc, 'p', position, 'co-text'));
  const pair = el(doc, 'div', null, 'co-pair');
  if (place.customers.length) pair.append(block(doc, `사 주는 곳 ${place.customers.length}`, nameChips(doc, place.customers, openTicker)));
  if (place.suppliers.length) pair.append(block(doc, `공급하는 곳 ${place.suppliers.length}`, nameChips(doc, place.suppliers, openTicker)));
  if (pair.childElementCount) box.append(pair);
  else if (place.layer) box.append(el(doc, 'p', '다른 조사 기업과 이어진 고객·공급처 없음', 'co-empty'));
  if (place.rivals.length) box.append(block(doc, `겨루는 곳 ${place.rivals.length}`, nameChips(doc, place.rivals, openTicker)));
  if (place.partners.length) box.append(block(doc, `함께 일하는 곳 ${place.partners.length}`, nameChips(doc, place.partners, openTicker)));
  if (place.capital.length) {
    const list = el(doc, 'ul', null, 'co-capital');
    for (const row of place.capital) {
      const item = el(doc, 'li', null, `co-capital__row is-${row.direction}`);
      const head = el(doc, 'p', null, 'co-capital__head');
      // "앤트로픽에 지분 투자 100억 달러" (this company pays) or "인텔로부터 지분 투자 …" (it receives).
      head.append(doc.createTextNode(`${row.counterparty.name}${row.direction === 'out' ? '에' : '로부터'} ${row.kind}${row.onBehalfOf ? `(의무를 지는 곳 ${row.onBehalfOf})` : ''} `), el(doc, 'b', row.amount || '금액 미공개'));
      if (row.reported) head.append(el(doc, 'span', '보도', 'sx-chip sx-chip--sm sx-chip--neutral co-capital__status'));
      item.append(head, el(doc, 'p', [row.amountBasis, row.announced ? `${row.announced}${row.dateBasis ? ` ${row.dateBasis}` : ''}` : null].filter(Boolean).join(', '), 'co-capital__line'));
      list.append(item);
    }
    box.append(block(doc, `자본순환 ${place.capital.length}건`, list));
  }
  if (typeof openMap === 'function') {
    const go = el(doc, 'button', 'AI 지도에서 보기', 'aio-btn-table co-link');
    go.type = 'button';
    go.addEventListener('click', () => openMap(place));
    box.append(go);
  }
  const industryGo = industryLink(doc, industry, openIndustry);
  if (industryGo) box.append(industryGo);
  // The basis of every link: whose story said it, and the sentence.
  const said = [['사 주는 곳', place.customers], ['공급하는 곳', place.suppliers], ['겨루는 곳', place.rivals], ['함께 일하는 곳', place.partners]]
    .flatMap(([group, rows]) => rows.flatMap((row) => row.said.map((s) => [`${group}, ${row.name}`, `${s.by === place.symbol ? '이 회사' : s.by} 이야기: ${s.text}`])));
  const arenas = story?.competition?.arenas || [];
  const capitalWhat = place.capital.map((row) => [`${row.kind}, ${row.counterparty.name}`, row.what]);
  if (said.length || arenas.length || capitalWhat.length) {
    const tables = [];
    if (said.length) tables.push(rawTable(doc, said, '연결 근거'));
    if (arenas.length) tables.push(rawTable(doc, arenas.map((a) => [a.arena, [POSITION_LABEL[a.position] || a.position, (a.rivals || []).join(', '), a.share].filter(Boolean).join(', ')]), '시장별 경쟁'));
    if (capitalWhat.length) tables.push(rawTable(doc, capitalWhat, '자본순환 내용'));
    box.append(kindFold(doc, 'raw-table', [said.length ? `연결 근거 ${said.length}건` : null, arenas.length ? `시장별 경쟁 ${arenas.length}곳` : null, capitalWhat.length ? `자본순환 내용 ${capitalWhat.length}건` : null].filter(Boolean).join(', '), tables));
  }
  return box;
}

// ── 쟁점과 전망 ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The issue the stock turns on, the structures under the numbers and what the company plans. Every reading of whether the
// story holds or breaks is one table: the researched issue (its two readings and the dated facts that decide it), the
// company's own signals, and the number rules on this filer's figures (stock-lens.js buildThesisFrame `rules` and its
// valuation paths), each with when it is checked. Null without a researched story or thesis rules (no empty heading).
const VERDICT_COLUMNS = Object.freeze(['이야기가 유지된다는 읽기', '이야기가 깨진다는 읽기', '판가름할 것']);
/** A table cell's face text: at most this many characters, cut at the last sentence end inside it, else at a word. */
export const VERDICT_CELL_MAX = 120;
// The shortest cut kept at a sentence end, then at a word (characters); a shorter one cuts mid-word at the limit.
const CELL_CUT_MIN = Object.freeze({ sentence: 40, word: 60 });
export function cellText(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= VERDICT_CELL_MAX) return s;
  const head = s.slice(0, VERDICT_CELL_MAX - 1);
  const end = Math.max(head.lastIndexOf('다. '), head.lastIndexOf('. '));
  if (end >= CELL_CUT_MIN.sentence) return head.slice(0, end + 1).trim();
  const space = head.lastIndexOf(' ');
  return `${head.slice(0, space > CELL_CUT_MIN.word ? space : head.length).trim()}…`;
}
function verdictTable(doc, rows) {
  const region = el(doc, 'div', null, 'co-verdicts');
  const table = el(doc, 'table', null, 'co-verdicts__table');
  table.append(el(doc, 'caption', '같은 쟁점의 두 읽기와 판가름할 것, 위는 조사한 사건, 아래는 이 회사 숫자의 조건', 'sr-only'));
  const head = el(doc, 'thead'); const hr = el(doc, 'tr');
  for (const label of ['', ...VERDICT_COLUMNS]) { const th = el(doc, 'th', label); th.scope = 'col'; hr.append(th); }
  head.append(hr);
  const body = el(doc, 'tbody');
  for (const row of rows) {
    const tr = el(doc, 'tr', null, row.kind === 'rule' ? 'is-rule' : null);
    const th = el(doc, 'th', row.label); th.scope = 'row';
    tr.append(th);
    row.cells.forEach((value, i) => {
      const td = el(doc, 'td', null, i === 1 ? 'is-breaks' : null);
      td.dataset.label = VERDICT_COLUMNS[i];
      if (!has(value)) td.textContent = '—';
      else td.append(typeof value === 'string' ? el(doc, 'p', cellText(value), 'co-text') : Array.isArray(value) ? list(doc, value.map(cellText)) : value);
      tr.append(td);
    });
    body.append(tr);
  }
  table.append(head, body);
  region.append(table);
  // The cut cells in full, as the raw table.
  const full = rows.flatMap((row) => row.cells.map((value, i) => [value, i]).filter(([value]) => (typeof value === 'string' && value.length > VERDICT_CELL_MAX) || (Array.isArray(value) && value.some((item) => String(item).length > VERDICT_CELL_MAX)))
    .map(([value, i]) => [`${row.label}, ${VERDICT_COLUMNS[i]}`, Array.isArray(value) ? value.join(' / ') : value]));
  if (full.length) region.append(kindFold(doc, 'raw-table', `두 읽기 전문 ${full.length}칸`, [rawTable(doc, full, '두 읽기 전문')]));
  return region;
}
// 쟁점과 전망 3: what the next report is read on — the numbers to watch, the company's own targets, what moved the price
// at past reports — and the dated events ahead (a past or already-reported one is not "다가오는"; an undated one stays).
function watchSection(doc, story, freshness, reconciled = null) {
  const w = story?.watch || {}, gd = story?.guidance || {};
  const t = { ...story?.trading, reaction: reconciledText(story?.trading?.reaction, reconciled) };
  const track = reconciledText(gd.track, reconciled);
  const keyNumbers = (reconciled?.keyNumbers || w.keyNumbers || []).filter((m) => has(m?.name)).map((m) => withResult(`${m.name}${m.why ? `: ${m.why}` : ''}`, m.result));
  const guide = (reconciled?.guidance || gd.latest || []).filter((row) => has(row?.value)).map((row) => withResult(`${[row.period, row.metric].filter(Boolean).join(' ')}: ${row.value}${row.givenOn ? ` (${mdOf(row.givenOn)} 발표)` : ''}`, row.result));
  const upcoming = upcomingStoryItems(t.calendar, { today: new Date().toISOString().slice(0, 10), reportDay: freshness?.newReport, researchedAt: story?.researchedAt });
  // 'what to check at the report' (trading.conditions) restates the numbers to watch and the guidance; it is not repeated.
  const parts = pairOf(doc, [['분기마다 볼 숫자', keyNumbers], ['회사가 밝힌 숫자', guide], ['발표 때 주가가 반응하는 것', t.reaction]]);
  if (!parts && !upcoming.length && !has(track)) return null;
  const box = section(doc, 'watch', '다음 실적에서 볼 것');
  if (parts) box.append(parts);
  if (has(track)) box.append(el(doc, 'p', track, 'co-text'));
  if (upcoming.length) box.append(el(doc, 'h3', '다가오는 일정', 'co-block__title'), datedList(doc, upcoming));
  return box;
}

// 쟁점과 전망 2: what the price already discounts (src/domain/fundamental/priced-in.js) — its first sentence and the two
// PERs it turns on as bars; null when the inputs are not readable.
function peBars(doc, pe) {
  const items = [['직전 4개 분기 이익 기준', pe?.trailing], ['예상 이익 기준', pe?.forward]].filter(([, value]) => Number.isFinite(value) && value > 0);
  if (items.length < 2) return null;
  const max = Math.max(...items.map(([, value]) => value));
  const box = el(doc, 'div', null, 'co-bars');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `PER: ${items.map(([name, value]) => `${name} ${value.toFixed(1)}배`).join(', ')}`);
  for (const [name, value] of items) {
    const row = el(doc, 'div', null, 'co-bar');
    const track = el(doc, 'span', null, 'co-bar__track');
    const fill = el(doc, 'span', null, 'co-bar__fill');
    fill.style.width = `${((value / max) * 100).toFixed(1)}%`;
    track.append(fill);
    row.append(el(doc, 'span', name, 'co-bar__name'), track, el(doc, 'span', `${value.toFixed(1)}배`, 'co-bar__value'));
    box.append(row);
  }
  return box;
}
function pricedSection(doc, priced) {
  if (!priced?.lines?.length) return null;
  const box = section(doc, 'priced', `가격에 이미 반영된 것${priced.state === 'plain' ? '' : `: ${priced.label}`}`);
  box.dataset.companyPriced = '';
  box.append(...[el(doc, 'p', priced.lines[0].text, 'co-lead'), peBars(doc, priced.pe),
    ...priced.lines.slice(1).map((line) => el(doc, 'p', line.text, 'co-text')),
    kindFold(doc, 'method', '상태를 정하는 법', priced.method.map((text) => el(doc, 'p', text, 'ind-method__text')))].filter(Boolean));
  return box;
}

// 쟁점과 전망 1: the issue in one sentence and one table of what holds or breaks the story.
function outlookSection(doc, { story, thesis = null, onBuyRecord = null, reconciled = null, freshness = null }) {
  const rules = [...(thesis?.rules || []).map((rule) => ({ kind: 'rule', label: rule.label, cells: [rule.holds, rule.breaks, rule.check] })),
    ...(thesis?.paths || []).map((path) => ({ kind: 'rule', label: path.label, cells: [path.holds, path.fails, null] }))];
  // The researched readings with the forward sentences a newer report decided read as its outcome (story-reconcile.js).
  const prose = (value) => (Array.isArray(value) ? value.map((item) => reconciledText(item, reconciled)).filter(has) : reconciledText(value, reconciled));
  const debate = story?.debate || {};
  const d = { ...debate, bull: { text: prose(debate.bull?.text) }, bear: { text: prose(debate.bear?.text) } };
  const w = { confirms: prose(story?.watch?.confirms), breaks: prose(story?.watch?.breaks) };
  // The items a newer report decided lead with their result; the ones still ahead follow.
  const decides = (reconciled?.decides || d.decides || []).filter((item) => has(item?.what)).sort((a, b) => (b.result ? 1 : 0) - (a.result ? 1 : 0));
  const rows = [
    has(d.bull?.text) || has(d.bear?.text) || decides.length ? { kind: 'story', label: '쟁점', cells: [d.bull?.text, d.bear?.text, decides.length ? datedList(doc, decides) : null] } : null,
    has(w.confirms) || has(w.breaks) ? { kind: 'story', label: '회사가 내는 신호', cells: [w.confirms, w.breaks, null] } : null,
    ...rules
  ].filter(Boolean);
  if (!rows.length && !has(d.question)) return null;
  // A newer report than the research dates the researched readings, small beside the title (its results are in the table).
  const box = dateLabel(section(doc, 'outlook', has(d.question) ? '쟁점' : '논지 조건'), rows.some((row) => row.kind === 'story') ? staleLabel(freshness) : '');
  const memo = typeof onBuyRecord === 'function' && rules.length ? el(doc, 'button', '이 조건을 내 매매 기록에 적어 두기', 'aio-btn-table co-link') : null;
  if (memo) { memo.type = 'button'; memo.title = '포트폴리오 매매 기록에 이 표의 조건을 적어 두고, 나중에 조건이 유지됐는지 돌아봅니다'; memo.addEventListener('click', onBuyRecord); }
  // The reverse-DCF sentence (thesis.priced) is 재무 공시's valuation; the table reads the rules beside it.
  box.append(...[has(d.question) ? el(doc, 'p', d.question, 'co-lead') : null, rows.length ? verdictTable(doc, rows) : null, memo,
    kindFold(doc, 'method', '두 읽기와 신호의 근거', [el(doc, 'p', `${story?.researchedAt ? `${mdOf(story.researchedAt)} 조사한 ` : ''}회사 공시·발표 자료와 보도에 근거한 읽기입니다. 어느 쪽이 맞다는 판단이나 매매 의견이 아닙니다.`, 'ind-method__text'),
      rules.length ? el(doc, 'p', '표 아래쪽 줄은 이 회사의 공시·컨센서스 숫자에 고정된 규칙을 적용한 조건입니다.', 'ind-method__text') : null].filter(Boolean))].filter(Boolean));
  return box;
}

// 쟁점과 전망 5: who runs the company and how control sits.
function governanceSection(doc, story) {
  if (!has(story?.governance?.line)) return null;
  const box = section(doc, 'governance', '경영·지배구조');
  box.append(el(doc, 'p', story.governance.line, 'co-text'));
  return box;
}

// ── 재무 한눈에 ──────────────────────────────────────────────────────────────────────────────────────────────────────
const SOURCE_WORD = Object.freeze({ sec: '미국 공시', dart: '한국 공시', story: '회사 실적 발표' });
// Where the period's cash went, one bar per use against the largest (amounts of one currency only).
function cashBars(doc, useOfCash) {
  const items = (useOfCash?.items || []).map((x) => ({ ...x, scale: amountScale(x.value, x.unit) })).filter((x) => x.scale > 0);
  if (!items.length) return null;
  const currencyOf = (unit) => (String(unit || '').match(/^[A-Z]{3}/i)?.[0] || '').toUpperCase();
  if (new Set(items.map((x) => currencyOf(x.unit))).size > 1) return null;
  const max = Math.max(...items.map((x) => x.scale));
  const box = el(doc, 'div', null, 'co-bars');
  box.setAttribute('role', 'img');
  const name = (x) => x.label || CASH_USE_LABEL[x.use] || x.use;
  box.setAttribute('aria-label', `현금을 쓴 곳: ${items.map((x) => `${name(x)} ${moneyText(x.value, x.unit)}`).join(', ')}`);
  for (const x of items) {
    const row = el(doc, 'div', null, 'co-bar');
    const track = el(doc, 'span', null, 'co-bar__track');
    const fill = el(doc, 'span', null, 'co-bar__fill');
    fill.style.width = `${((x.scale / max) * 100).toFixed(1)}%`;
    track.append(fill);
    row.append(el(doc, 'span', name(x), 'co-bar__name'), track, el(doc, 'span', moneyText(x.value, x.unit), 'co-bar__value'));
    box.append(row);
  }
  return box;
}

// Four figure cells; the standing among theme peers and the valuation are 재무 공시's (one link).
function moneySection(doc, { money, emptyText, monthly, openFundamental, verdictLine = '' }) {
  const box = section(doc, 'money', '재무 한눈에');
  // What the four figures mean: 재무 공시's three verdicts in one line (fiscal-read.js verdictsFor), before the figures.
  if (verdictLine && money?.rows?.length) box.append(el(doc, 'p', `재무 공시 판단: ${verdictLine}`, 'co-lead'));
  // A report after the filed rows (moneyGlance `unfiled`) is the rows' basis, on the block title's hover.
  if (money?.unfiled) box.querySelector(':scope > h2')?.setAttribute('title', `${money.unfiled}, 분기 공시 뒤 반영`);
  if (!money?.rows?.length) box.append(el(doc, 'p', emptyText || '재무 자료 없음', 'co-empty'));
  else {
    const list = el(doc, 'div', null, 'co-rows');
    for (const row of money.rows.slice(0, 4)) list.append(indicatorRow(doc, { title: row.title, stateLabel: row.state, tone: row.tone, value: row.value, lines: row.lines, level: 'h3' }));
    box.append(list);
  }
  // A company that reports monthly (Taiwan's TWSE filers) adds its latest month under the yearly and quarterly rows.
  if (monthly?.text) box.append(el(doc, 'p', monthly.text, 'co-text co-monthly'));
  if (typeof openFundamental === 'function') {
    const go = el(doc, 'button', '실적·현금·동종 비교, 재무 공시에서 보기 →', 'flow-next-link co-link');
    go.type = 'button';
    go.dataset.openRoute = 'fundamental';
    go.addEventListener('click', openFundamental);
    box.append(go);
  }
  if (money?.rows?.length) {
    box.append(kindFold(doc, 'method', `${SOURCE_WORD[money.source] || '공시'} 기준, 상태어를 정하는 법`, [
      el(doc, 'p', '매출 성장은 최근 4개 분기 합계가 회계연도 말보다 새로우면 그 합계를 1년 전 같은 4개 분기와 비교하고, 아니면 회계연도 전년 대비입니다. 2%p 안쪽은 보합으로 적습니다.', 'ind-method__text'),
      el(doc, 'p', '순이익률·영업이익률은 0보다 크면 흑자, 작으면 적자입니다. 잉여현금흐름은 영업현금흐름에서 설비투자를 뺀 값이고, 순현금은 현금·단기투자에서 장기부채를 뺀 값입니다(리스 부채 제외). 은행·보험사는 이 두 줄을 계산하지 않습니다.', 'ind-method__text'),
      money.source === 'story' ? el(doc, 'p', '공시 수집본에 이 회사 숫자가 없어 회사가 발표한 실적을 조사일 기준으로 옮겼습니다.', 'ind-method__text') : null
    ]));
  }
  return box;
}

function sourcesFold(doc, { story, profile, place }) {
  const items = [];
  for (const s of story?.sources || []) items.push({ text: [s.publisher, s.date].filter(Boolean).join(', '), title: s.title || s.publisher || '원문', url: s.url });
  if (!story && profile?.sourceUrl) items.push({ text: profile.source || '종목 등록 정보', title: '회사 설명 원문', url: profile.sourceUrl });
  for (const row of place?.capital || []) for (const s of row.sources) items.push({ text: [`자본순환, ${row.counterparty.name}`, s.publisher, s.date].filter(Boolean).join(', '), title: s.title || s.publisher || '원문', url: s.url });
  if (!items.length && !has(story?.unverified)) return null;
  const list = el(doc, 'ol', null, 'co-sources');
  for (const item of items) {
    const li = el(doc, 'li');
    const link = el(doc, 'a', item.title);
    if (/^https:\/\//.test(item.url || '')) { link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    li.append(link, doc.createTextNode(item.text ? `, ${item.text}` : ''));
    list.append(li);
  }
  const body = [list];
  if (has(story?.unverified)) { const ul = el(doc, 'ul', null, 'co-list'); for (const text of story.unverified) ul.append(el(doc, 'li', text)); body.push(el(doc, 'p', '확인하지 못해 비워 둔 값', 'co-figure-title'), ul); }
  const what = [story?.researchedAt ? `회사 이야기 ${mdOf(story.researchedAt)} 조사` : null, items.length ? `근거 ${items.length}개` : null].filter(Boolean).join(', ') || '확인하지 못한 값';
  return kindFold(doc, 'sources', what, body);
}

// The story's citation markers ("…상충한다(s2).") point into its source list; the face drops them (the list is the
// 데이터 출처 fold).
const CITE = /\s*\((?:s\d+)(?:\s*[,·]\s*s\d+)*\)/g;
function dropCiteTags(node) {
  const walker = node.ownerDocument?.createTreeWalker?.(node, 4);
  if (!walker) return;
  for (let text = walker.nextNode(); text; text = walker.nextNode()) if (CITE.test(text.nodeValue)) { CITE.lastIndex = 0; text.nodeValue = text.nodeValue.replace(CITE, ''); }
}

/**
 * Paints the overview (쟁점 · 사업 · 재무 한눈에) into `host` and 쟁점과 전망 (the issue table, what the price discounts,
 * 사업 자세히, 밸류체인 안의 자리, the researched credit figures) into `ctx.outlookHost` (children replaced). ctx: { symbol,
 * story, profile, what, place, money, moneyEmpty, monthly, priced, thesis (stock-lens.js buildThesisFrame), industry, reports
 * (company-story.js companyReports), brief (the latest earnings brief, story-reconcile.js), quarters, outlookHost, openTicker, openMap, openIndustry, openFundamental, openOutlook,
 * openDetail, startBuyRecord, research (a node or null) }.
 */
export function renderCompanyOverview(doc, host, ctx) {
  if (!doc || !host) return null;
  const { reports = [], quarters = '', outlookHost = null, businessHost = null } = ctx;
  // Researched text speaks from its research day, never as "현재" (research-text.js); the live figures are the tables'.
  const story = datedStory(ctx.story || null);
  const freshness = story ? storyFreshness(story, reports, undefined, { quarters }) : null;
  // A report after the research day decides the story's past items and gives the segment bars (story-reconcile.js).
  const reconciled = story ? reconcileStory(story, ctx.brief || null) : null;
  const earnings = reconciled?.segments || story?.earnings;
  const outlook = outlookSection(doc, { story, thesis: ctx.thesis || null, onBuyRecord: ctx.startBuyRecord || null, reconciled, freshness });
  const detail = story ? businessSection(doc, { story, profile: ctx.profile, freshness, inMap: !!ctx.place?.inMap, earnings }) : null;
  const place = story || ctx.place?.inMap ? placeSection(doc, { place: ctx.place, story, industry: ctx.industry, openTicker: ctx.openTicker, openMap: ctx.openMap, openIndustry: ctx.openIndustry }) : null;
  const openDetail = detail?.length || place ? ctx.openDetail : null;
  const glance = (id, title) => businessGlance(doc, { story, profile: ctx.profile, place: ctx.place, what: ctx.what, freshness, openTicker: ctx.openTicker, openDetail, id, title, earnings });
  // 쟁점과 전망, in the reader's order: the issue and its table, what the price discounts, what the next report is read
  // on, the business in three lines, governance (내 메모 closes the view, entity.js). The full business account and
  // 밸류체인 안의 자리 are the 사업 view.
  if (outlookHost) {
    const parts = [outlook, pricedSection(doc, ctx.priced || null), story ? watchSection(doc, story, freshness, reconciled) : null,
      story || ctx.place?.inMap ? glance('outlook-business', '사업과 밸류체인') : null, governanceSection(doc, story)].filter(Boolean);
    outlookHost.replaceChildren(...(parts.length ? parts : [el(doc, 'p', '쟁점과 전망 자료 없음', 'co-empty')]));
    outlookHost.hidden = false;
  }
  if (businessHost) {
    const parts = [...(detail || []), place, ctx.research || null].filter(Boolean);
    businessHost.replaceChildren(...(parts.length ? parts : [businessSection(doc, { story: null, profile: ctx.profile })]));
    businessHost.hidden = false;
  }
  const nodes = [
    outlook && typeof ctx.openOutlook === 'function' ? issueSection(doc, story, ctx.openOutlook) : null,
    glance('business', '사업'),
    moneySection(doc, { money: ctx.money, emptyText: ctx.moneyEmpty, monthly: ctx.monthly, openFundamental: ctx.openFundamental, verdictLine: ctx.verdictLine || '' })
  ].filter(Boolean);
  const sources = sourcesFold(doc, { story, profile: ctx.profile, place: ctx.place });
  if (sources) nodes.push(sources);
  host.replaceChildren(...nodes);
  dropCiteTags(host);
  for (const node of [outlookHost, businessHost]) if (node) dropCiteTags(node);
  host.hidden = false;
  return { freshness };
}

/**
 * 재무 공시's company report (its children are replaced): the company's own account of the period, its industry's
 * figures, where its cash went, what the market expects, what each report is read on and the dated events ahead.
 * Hidden for a company without a researched story.
 */
export function renderCompanyReport(doc, host, { story: stored = null, today = new Date().toISOString().slice(0, 10), reports = [], quarters = '', head = false } = {}) {
  if (!doc || !host) return;
  const story = datedStory(stored);
  const box = section(doc, 'report', '실적과 현금');
  // `head`: the page has no filed series to judge (a KRX listing), so the story's own period is its head (DESIGN §6.1-1).
  const headText = head ? storyResultHead(story) : null;
  if (headText) { const p = el(doc, 'p', headText, 'fund-verdicts__head'); p.dataset.headline = ''; box.prepend(p); }
  const e = story?.earnings || {};
  // The same freshness as the 종목 overview. Once a newer report is out, the researched consensus paragraph (estimates and
  // revision counts from before it) is left out: the live estimates are on the 종목 face and in 기대와 공시.
  const freshness = story ? storyFreshness(story, reports, today, { quarters }) : null;
  const stale = staleNote(doc, freshness, '새 발표는 위 최근 실적 발표 요약에 있습니다.');
  if (stale) box.append(stale);
  // Once a newer report is out, the researched account of the quarter before it is a source, not the face.
  const told = has(e.text) ? block(doc, `회사가 발표한 실적${e.period ? `, ${String(e.period).replace(/\s*\(.*$/, '')}` : ''}`, el(doc, 'p', e.text, 'co-text')) : null;
  const metrics = has(e.industryMetric) ? block(doc, '이 업종이 평가받는 숫자', list(doc, e.industryMetric.map((m) => `${m.name}: ${m.value}`))) : null;
  // `filed`: the page has filed statements (a US listing): the period's figures are in its tables and the live estimates
  // in 기대와 공시, so the research's own account, industry figures and estimate note are a source, folded (DESIGN
  // §6.1-8; they ran to 14 figures in a sentence). A KRX listing (`head`) has no filed series, so they are its face.
  const filed = !head;
  const researchedAt = story?.researchedAt ? `, ${mdOf(story.researchedAt)} 조사` : '';
  if (!stale && !filed) box.append(...[told, metrics].filter(Boolean));
  const cash = cashBars(doc, story?.useOfCash);
  if (cash || has(story?.useOfCash?.text)) box.append(block(doc, `현금을 쓴 곳${story.useOfCash.period ? `, ${String(story.useOfCash.period).replace(/\s*\(.*$/, '')}` : ''}`, cash, has(story.useOfCash.text) ? el(doc, 'p', story.useOfCash.text, 'co-text') : null));
  // A research note that says the estimate was not found is the method's, not the face's (DESIGN §6.1-8).
  const estimate = !stale && has(story?.estimates?.text) ? el(doc, 'p', story.estimates.text, 'co-text') : null;
  const unfound = !!estimate && /확인하지 못|확인되지 않|미확인|찾지 못/.test(story.estimates.text);
  if (estimate && unfound) box.append(kindFold(doc, 'method', '시장 예상, 조사 메모', [estimate]));
  else if (estimate && !filed) box.append(block(doc, '시장 예상', estimate));
  const researched = !stale && filed ? [told, metrics, estimate && !unfound ? block(doc, '시장 예상', estimate) : null].filter(Boolean) : [];
  if (researched.length) box.append(kindFold(doc, 'sources', `회사 발표·업종 숫자·시장 예상, 조사 글${researchedAt}`, researched));
  if (stale && (told || metrics)) box.append(kindFold(doc, 'sources', `직전 분기 조사 글${researchedAt}`, [told, metrics].filter(Boolean)));
  // What each report is read on, the dated events ahead and the governance line are 쟁점과 전망's (watchBlocks).
  if (box.childElementCount === (stale ? 2 : 1) + (headText ? 1 : 0)) { host.hidden = true; host.replaceChildren(); return; }
  dropCiteTags(box);
  box.querySelector('h2').id = 'fund-company-report-title';
  box.setAttribute('aria-labelledby', 'fund-company-report-title');
  host.replaceChildren(box);
  host.hidden = false;
}

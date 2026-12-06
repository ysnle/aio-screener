#!/usr/bin/env node
// The words the screens print as named measures must have a glossary entry. The glossary a reader searches is
// assembled at runtime (src/ui/knowledge/glossary-bridge.js): js/aio-glossary.js, the screen-term lists under
// src/domain/knowledge/ and the canonical concepts (concept-core.js). A UI word is covered when it equals an entry's term,
// the term before its bracket, a name inside the bracket, or one of its aliases.
//   1. REQUIRED_UI_TERMS — words a screen prints that had no entry (칼만, 포켓 피벗, CVaR, …). Add a word here when a
//      screen starts printing a new named measure.
//   2. Every screener column label (SCREENER_COLUMN_REGISTRY) is covered, maps to a named entry (COLUMN_TERMS), or is
//      declared plain (PLAIN_COLUMN_LABELS). A new column fails until it is classified.
//   3. Every TERM_MARKS target names an assembled entry.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

export const REQUIRED_UI_TERMS = Object.freeze([
  '칼만', '추세 속도', '혁신', '후속 확인', '포켓 피벗', '일드갭', '주식위험프리미엄', 'ERP', '발생액 비율', 'CVaR',
  '거래량 배수', 'RVOL', '종합 순위', '전체 순위', '베이스', '앵커 VWAP',
  // 매크로's 10-year split and Taylor tile (macro-board.js), 시장 폭's 데이터 출처 (page-sources.js).
  'BEI', 'r*', 'T2108'
]);
// Column label → the glossary entry that defines it (the label is a short form of that entry).
export const COLUMN_TERMS = Object.freeze({
  '시총': '시가총액(Market Cap)',
  '52주 장중 고점 대비': '52주 신고가/신저가',
  '52주 위치': '52주 신고가/신저가',
  'RS 백분위(6개월)': '상대강도 순위(RS Rank)',
  'RS 백분위(12개월)': '상대강도 순위(RS Rank)',
  'vs 50MA': '이동평균 (50일선 · 200일선)',
  '50일선 거리(변동폭 배수)': '이동평균 (50일선 · 200일선)',
  '수축 구조(VCP)·충족도': 'VCP 패턴',
  '수축': 'VCP 패턴',
  // The ladder 돌파 대기 ⊂ 베이스 완성 ⊂ 템플릿 통과 stands on the 8-check trend template, defined under SEPA.
  '후보 상태': 'SEPA (Specific Entry Point Analysis)',
  '피벗 대비': '피벗 (피벗 가격)',
  '밸류': '팩터',
  '퀄리티': '팩터'
});
// Plain words and app controls: the column hint says what they are; they name no measure to look up.
export const PLAIN_COLUMN_LABELS = Object.freeze(['관심', '순서', '상위', '1주', '1개월', '6M', '순이익률', '매출 성장', '일평균 변동폭', '거래대금(30일)', '상대 상태', '테마 단계', '최신뉴스·근거', '미충족 이유', '다음 실적']);

const norm = (text) => String(text || '').toLowerCase().replace(/[\s·,()（）\-−_/]/g, '');

export async function assembledGlossary() {
  const context = {};
  vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'js/aio-glossary.js'), 'utf8')}\n;this.__glossary = GLOSSARY;`, context);
  const { SCREEN_TERM_MARKED } = await load('src/domain/knowledge/screen-term-marked.js');
  const { SCREEN_TERM_ADDITIONS } = await load('src/domain/knowledge/screen-term-additions.js');
  const { DEFERRED_SCREEN_TERMS } = await load('src/domain/knowledge/deferred-screen-terms.js');
  const { CONCEPT_CORE } = await load('src/domain/knowledge/concept-core.js');
  return [
    ...context.__glossary, ...SCREEN_TERM_MARKED, ...SCREEN_TERM_ADDITIONS, ...DEFERRED_SCREEN_TERMS,
    ...CONCEPT_CORE.map((concept) => ({ term: concept.term, alias: [...concept.aliases, ...(concept.covers || [])].join(', ') }))
  ];
}

export function glossaryNames(entries) {
  const names = new Set();
  for (const entry of entries) {
    const term = String(entry?.term || '');
    names.add(norm(term));
    names.add(norm(term.replace(/\s*[(（].*$/, '')));
    for (const match of term.matchAll(/[(（]([^)）]*)[)）]/g)) for (const part of match[1].split(/[·,]/)) names.add(norm(part));
    // Aliases are comma lists (js/aio-glossary.js) or space lists (screen-term files): a phrase of up to four words counts.
    for (const piece of String(entry?.alias || '').split(/[,、]/)) {
      names.add(norm(piece));
      const words = piece.trim().split(/\s+/);
      for (let i = 0; i < words.length; i += 1) for (let k = 1; k <= 4 && i + k <= words.length; k += 1) names.add(norm(words.slice(i, i + k).join(' ')));
    }
  }
  names.delete('');
  return names;
}

export async function checkGlossaryVocabulary() {
  const entries = await assembledGlossary();
  const names = glossaryNames(entries);
  const terms = new Set(entries.map((entry) => entry.term));
  const failures = [];
  for (const word of REQUIRED_UI_TERMS) if (!names.has(norm(word))) failures.push(`UI word "${word}" has no glossary entry`);
  const { SCREENER_COLUMN_REGISTRY } = await load('src/ui/pages/screener/model.js');
  const labels = new Set();
  for (const column of SCREENER_COLUMN_REGISTRY) {
    const label = String(column.label || '');
    labels.add(label);
    if (names.has(norm(label))) continue;
    if (Object.hasOwn(COLUMN_TERMS, label)) { if (!terms.has(COLUMN_TERMS[label])) failures.push(`column "${label}" maps to missing entry "${COLUMN_TERMS[label]}"`); continue; }
    if (PLAIN_COLUMN_LABELS.includes(label)) continue;
    failures.push(`screener column "${label}" (${column.key}) has no glossary entry and is not declared in COLUMN_TERMS or PLAIN_COLUMN_LABELS`);
  }
  for (const label of [...Object.keys(COLUMN_TERMS), ...PLAIN_COLUMN_LABELS]) if (!labels.has(label)) failures.push(`stale classification: no screener column is labelled "${label}"`);
  const { TERM_MARKS } = await load('src/ui/components/term-marks.js');
  for (const [text, term] of TERM_MARKS) if (!terms.has(term)) failures.push(`term mark "${text}" names missing entry "${term}"`);
  failures.push(...await checkGlossaryEntries());
  return { entries: entries.length, required: REQUIRED_UI_TERMS.length, columns: SCREENER_COLUMN_REGISTRY.length, failures };
}

// A screen name written in a definition → the route the entry must offer as "이 개념이 쓰이는 화면".
export const SCREEN_NAMES_IN_DEFS = Object.freeze({
  '포트폴리오 화면': 'portfolio', '대가 보유 종목 화면': 'masters', '시장 상태 화면': 'signal', '투자 심리 화면': 'sentiment',
  '투자심리 화면': 'sentiment', '시장 폭 화면': 'breadth', '차트 화면': 'charts', '기술적 분석 화면': 'charts', '재무 화면': 'fundamental',
  '테마 화면': 'themes', '스크리너 화면': 'screener', '매크로 화면': 'macro', '금리와 환율 화면': 'fxbond'
});

// v60.70: the glossary as the page assembles it (glossary-bridge.js order), checked entry by entry.
//  1. Screen links: every route is a real route (architecture/route-owners.json); a link comes from the entry's concept id or
//     a whole name equal to a declared name (substring matching sent 프리미엄 to 금리와 환율 through 기간 프리미엄, and
//     풋/콜 패리티 to 투자 심리, which no longer shows put/call); a definition that names a screen links to it.
//  2. The popover shows the first sentence only (term-marks.js firstSentence): it must carry a Korean meaning.
//  3. The HY credit-judgement sentence states creditState's rule with the RULES.credit numbers and the screen words.
async function checkGlossaryEntries() {
  const failures = [];
  const context = {};
  vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'js/aio-glossary.js'), 'utf8')}\n;this.__glossary = GLOSSARY;`, context);
  const glossary = context.__glossary;
  const { appendScreenTerms } = await load('src/domain/knowledge/screen-term-additions.js');
  const { DEFERRED_SCREEN_TERMS } = await load('src/domain/knowledge/deferred-screen-terms.js');
  const { mergeConceptCore, screensForEntry } = await load('src/ui/knowledge/glossary-merge.js');
  const { normalize } = await load('src/ui/knowledge/glossary-bridge.js');
  const { CONCEPT_SURFACES, SCREEN_TERMS, screenRoutesFor } = await load('src/domain/knowledge/concept-surfaces.js');
  const { CONCEPT_CORE } = await load('src/domain/knowledge/concept-core.js');
  // Declared names → the routes they may link (independent of the bridge's lookup, so a looser lookup fails here).
  const declared = new Map();
  for (const id of Object.keys(CONCEPT_SURFACES)) {
    const concept = CONCEPT_CORE.find((row) => row.id === id);
    for (const name of SCREEN_TERMS[id] || (concept ? [concept.term, ...concept.aliases] : [])) declared.set(normalize(name), [...(declared.get(normalize(name)) || []), ...screenRoutesFor(id)]);
  }
  const ownNames = (term) => {
    const head = String(term || '').replace(/\s*\(.*$/, '');
    return [head, ...head.split('/'), ...[...String(term || '').matchAll(/\(([^)]*)\)/g)].flatMap((match) => match[1].split(/[·,/]/))].map(normalize).filter(Boolean);
  };
  const { firstSentence } = await load('src/ui/components/term-marks.js');
  const { RULES } = await load('src/domain/rules/thresholds.js');
  appendScreenTerms(glossary);
  mergeConceptCore(glossary);
  appendScreenTerms(glossary, DEFERRED_SCREEN_TERMS);
  const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'architecture/route-owners.json'), 'utf8')).routes;
  for (const entry of glossary) {
    const linked = screensForEntry(entry).map((screen) => screen.route);
    for (const route of linked) if (!Object.hasOwn(routes, route)) failures.push(`v60.70 glossary "${entry.term}" links to unknown route "${route}"`);
    const allowed = new Set(entry.conceptId ? screenRoutesFor(entry.conceptId) : ownNames(entry.term).flatMap((name) => declared.get(name) || []));
    const undeclared = linked.filter((route) => !allowed.has(route));
    if (undeclared.length) failures.push(`v60.70 glossary "${entry.term}" links ${undeclared.join(',')} without a declared name match`);
    for (const [name, route] of Object.entries(SCREEN_NAMES_IN_DEFS)) {
      if (String(entry.def || '').includes(name) && !linked.includes(route)) failures.push(`v60.70 glossary "${entry.term}" names "${name}" but has no link to route ${route}`);
    }
    const first = firstSentence(entry.def);
    if (first && !/[가-힣]/.test(first)) failures.push(`v60.70 glossary "${entry.term}" first sentence is Latin-only: "${first}"`);
  }
  const byTerm = new Map(glossary.map((entry) => [entry.term, entry]));
  for (const [term, wrong] of [['프리미엄', ['fxbond']], ['풋/콜 패리티', ['sentiment']]]) {
    const linked = screensForEntry(byTerm.get(term)).map((screen) => screen.route);
    if (!byTerm.has(term) || wrong.some((route) => linked.includes(route))) failures.push(`v60.70 glossary "${term}" must not link to ${wrong.join(',')} (got ${linked.join(',') || 'none'})`);
  }
  // v60.72: one concept, one entry. These names had two to three entries each (HY three, credit balance three); the
  // copies merged into one entry whose term or aliases carry every name, so search and term marks reach the same entry.
  for (const names of [['하이일드 스프레드', 'HY 스프레드', 'OAS'], ['수익률 곡선', 'Yield Curve'], ['와인스타인 스테이지', 'Weinstein Stage Analysis'],
    ['신용잔고', '신용융자', '개인 신용융자'], ['공포·탐욕 지수', 'Fear & Greed Index']]) {
    const holders = glossary.filter((entry) => { const own = glossaryNames([entry]); return names.some((name) => own.has(norm(name))); }).map((entry) => entry.term);
    if (holders.length !== 1 || !names.every((name) => glossaryNames(glossary.filter((entry) => entry.term === holders[0])).has(norm(name)))) failures.push(`v60.72 glossary names ${names.join(' / ')} must belong to one entry, got ${holders.length}: ${holders.join(' | ')}`);
  }
  const C = RULES.credit;
  const rule = `AIO 신용 판정은 ${C.tightBelowBp}bp 미만이고 5거래일 변화가 +${C.calm5dBp}bp 이하, 20거래일 확대가 +${C.widen20dBp}bp 미만이며 60관측 동안 CCC가 하이일드보다 ${C.cccGap60dBp}bp 이상 더 벌어지지 않으면 양호, ${C.stressAtBp}bp 이상이거나 5거래일 +${C.widen5dBp}bp 이상 확대, 또는 20거래일 확대가 자체 기록 상위 ${100 - C.stress20dPct}%면 부담, 그 밖은 중립입니다.`;
  if (C.dispersionSessions !== 60) failures.push(`v60.70 RULES.credit.dispersionSessions is ${C.dispersionSessions}: update the 60관측 in the glossary credit rule`);
  for (const term of ['하이일드 스프레드 (HY 스프레드 · OAS)']) {
    const def = String(byTerm.get(term)?.def || '');
    const said = def.match(/AIO 신용 판정은[^.]*\./)?.[0] || null;
    if (said !== rule) failures.push(`v60.70 glossary "${term}" credit rule must read RULES.credit: expected "${rule}", got "${said}"`);
  }
  return failures;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const result = await checkGlossaryVocabulary();
  if (result.failures.length) {
    console.error(`[glossary-vocabulary] FAIL ${result.failures.length}`);
    for (const failure of result.failures) console.error(` - ${failure}`);
    process.exit(1);
  }
  console.log(`[glossary-vocabulary] OK: ${result.required} UI words, ${result.columns} screener columns, assembled glossary ${result.entries} entries`);
}

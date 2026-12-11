// v60.79 (live 2026-12-01): what the figure filter leaves behind and what the header says about it.
// (1) A qualifier of a withheld sentence ("다만 연간 공시 수치라 …") is withheld with it, so no published sentence leans on
//     one the reader cannot see; a sentence with its own supported figure is never withheld for following a removal.
// (2) A premise notice needs a premise the classifier could check: "오늘 시장 왜 올랐어?" names no stock and no period, so it
//     says nothing; an observed opposite move says so in plain words.
// Each property runs on the real code and on a broken variant that reproduces the defect; the variant must fail.
import { forAll, gen, report } from '../lib/property.mjs';
import { extractAnswerFallbackResult, premiseCheckable, qualifiesPrevious, splitAnswerSentences, summarizeAnswerLimitations } from '../../src/ai/response/publication.js';
import { createQuestionPlan } from '../../src/ai/orchestrator/question-planner.js';
import { createQuestionPremise } from '../../src/ai/orchestrator/premise.js';

const TODAY = '2026-11-28';
const ROWS = [
  { id: 'e0', status: 'ok', asOf: '2026-11-27', value: 182.25, unit: 'USD', metric: 'level' },
  { id: 'e1', status: 'ok', asOf: '2026-11-27', value: 31.5, unit: 'X', metric: 'level' }
];
const realFilter = (text) => extractAnswerFallbackResult(text, true, { evidenceRows: ROWS, today: TODAY }).text;

// Sentence kinds. `figure`: a supported current figure; `unsupported`: a current figure no row gives; `qualifier`: leans on
// the sentence before it; `figureQualifier`: opens like a qualifier but carries its own supported figure; `subject`: opens
// with a connective but names its own subject; `plain`: an ordinary sentence.
const KINDS = {
  figure: ['현재 이 종목의 종가는 182.25달러입니다.', '현재 해당 값은 $182.25입니다.'],
  unsupported: ['현재 이 종목의 매출은 1,300억 달러입니다.', '현재 해당 비율은 47.3%입니다.', '현재 관련 값은 9,431.7달러입니다.'],
  qualifier: ['다만 연간 공시 수치라 가장 최근 분기 실적과는 구분해야 합니다.', '하지만 이는 일시적일 수 있습니다.', '이 수치는 연간 기준입니다.', '단, 회계 기준을 바꾸기 전 수치와는 다릅니다.', '따라서 그대로 비교하기 어렵습니다.'],
  figureQualifier: ['다만 현재 PER은 31.5배입니다.', '또한 현재 종가는 182.25달러입니다.'],
  subject: ['그러나 수요 기대는 여전히 높습니다.', '또한 공급 병목이 풀리는 시점도 봐야 합니다.'],
  plain: ['수요와 공급을 함께 봐야 합니다.', '판단을 바꿀 신호는 따로 정리합니다.']
};
const KIND_NAMES = Object.keys(KINDS);
const answerGen = gen.map(gen.array(gen.array(gen.record({ kind: gen.pick(KIND_NAMES), at: gen.int(0, 4) }), 1, 4), 1, 4), (paragraphs) =>
  paragraphs.map((sentences) => sentences.map(({ kind, at }) => ({ kind, text: KINDS[kind][at % KINDS[kind].length] }))));
const textOf = (paragraphs) => paragraphs.map((sentences) => sentences.map((s) => s.text).join(' ')).join('\n\n');

// The output as a subsequence of the input: each published sentence matched, in order, to an input position.
function publishedPositions(input, output) {
  const flat = input.flat();
  const kept = new Set();
  let cursor = 0;
  const paragraphs = output.split(/\n\s*\n/).map((block) => block.split('\n').flatMap((line) => splitAnswerSentences(line)));
  const firsts = [];
  const tidied = new Set();
  for (const sentences of paragraphs) {
    sentences.forEach((sentence, index) => {
      // QA-CHAT-EVAL-CLAUDE-01: after a withheld sentence the linking word of the next one goes ("그러나 수요 …" → "수요 …").
      while (cursor < flat.length && flat[cursor].text !== sentence && flat[cursor].text.replace(LINKING, '') !== sentence) cursor += 1;
      if (cursor >= flat.length) throw new Error(`published text not in the input: ${sentence}`);
      if (flat[cursor].text !== sentence) tidied.add(cursor);
      kept.add(cursor);
      if (index === 0) firsts.push(cursor);
      cursor += 1;
    });
  }
  return { flat, kept, firsts, tidied };
}
const LINKING = /^(?:그러나|하지만|다만|또한|따라서)\s*,?\s+/;
// No published qualifier follows a withheld sentence, and in particular no paragraph opens with one; a linking word is
// taken off only a sentence that follows a withheld one.
const noOrphan = (filter) => (input) => {
  const { flat, kept, firsts, tidied } = publishedPositions(input, filter(textOf(input)));
  const orphan = [...kept].find((at) => at > 0 && flat[at].kind === 'qualifier' && !kept.has(at - 1));
  if (orphan !== undefined) return `"${flat[orphan].text}" published after the withheld "${flat[orphan - 1].text}" (paragraph start: ${firsts.includes(orphan)})`;
  const loose = [...tidied].find((at) => at === 0 || kept.has(at - 1));
  if (loose !== undefined) return `"${flat[loose].text}" lost its linking word though the sentence before it was published`;
  return true;
};
// A sentence with its own supported figure is always published, wherever it stands.
const figuresStay = (filter) => (input) => {
  const { flat, kept } = publishedPositions(input, filter(textOf(input)));
  const lost = flat.findIndex((s, at) => (s.kind === 'figure' || s.kind === 'figureQualifier') && !kept.has(at));
  return lost < 0 || `the supported "${flat[lost].text}" was withheld`;
};

// The defect: each sentence judged alone, so a qualifier outlives the sentence it qualified.
const aloneFilter = (text) => text.split('\n').map((line) => splitAnswerSentences(line).filter((s) => realFilter(s) !== '').join(' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
// Over-reach: every connective sentence after a removal goes, figure or not.
const CONNECTIVE = /^(?:다만|단,|그러나|하지만|반면|또한|따라서|이는|이 수치는)/;
const greedyFilter = (text) => {
  let afterRemoved = false;
  return text.split('\n').map((line) => splitAnswerSentences(line).filter((s) => {
    const keep = realFilter(s) !== '' && !(afterRemoved && CONNECTIVE.test(s));
    afterRemoved = !keep;
    return keep;
  }).join(' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

// ---- the premise notice ----------------------------------------------------------------------------------------------
const NOW = new Date('2026-12-01T03:00:00Z');
const PERIOD = { start: '2026-11-30T14:30:00Z', end: '2026-11-30T21:00:00Z' };
const ASSERTION = { entityId: 'NVDA', metricId: 'price-change-pct', unit: '%', timeframe: 'session', period: PERIOD };
const ROW = { ...ASSERTION, observedAt: PERIOD.end, source: 'fixture-exchange', sourceKind: 'exchange', evidenceId: 'fixture:nvda', status: 'verified', allowedUse: 'decision', allowedUseCeiling: 'decision',
  currentClaim: true, claimUse: 'current-claim', qualityStatus: 'CURRENT', quality: { status: 'CURRENT' }, freshnessStatus: 'fresh', freshnessMs: 86400000, revisionId: 'fixture-rev', rightsId: 'fixture-rights' };
// The header for a premise, as the request pipeline builds it (reason from a checkable premise, then the one line).
const headerFor = (checkable) => (premise) => {
  const status = String(premise?.status || '').toUpperCase();
  const reasons = checkable(premise) && ['CONTRADICTED', 'CONFLICT', 'UNVERIFIED'].includes(status) ? [`premise-${status.toLowerCase()}`] : [];
  return summarizeAnswerLimitations(reasons, { figuresShown: true });
};
// The defect: any assertion the classifier wrote down counted as a premise to report.
const anyAssertion = (premise) => Array.isArray(premise?.assertions) && premise.assertions.length > 0;
const oldHeader = (premise) => {
  const status = String(premise?.status || '').toUpperCase();
  return anyAssertion(premise) && status !== 'VERIFIED' && status !== 'NONE' ? '※ 질문 전제 확인 안 됨 — 조건부 설명' : '';
};
const ORDINARY = ['오늘 시장 왜 올랐어? 이번 주에는 뭘 봐야 해?', '엔비디아 지금 사도 돼?', '반도체가 요즘 왜 떨어졌어?', '금리가 오르면 성장주는 어떻게 돼?', '코스피 오늘 왜 내렸어?', 'PER이 뭐야?'];
const premiseCases = () => [
  ...ORDINARY.map((query) => ({ query, premise: createQuestionPlan({ query, route: 'home', root: {}, now: NOW.toISOString() }).premise, notice: false })),
  { query: 'NVDA up (fell)', premise: createQuestionPremise({ assertions: [{ ...ASSERTION, direction: 'up' }], evidence: [{ ...ROW, value: -2.4 }], now: NOW }), notice: true },
  { query: 'NVDA down (rose)', premise: createQuestionPremise({ assertions: [{ ...ASSERTION, direction: 'down' }], evidence: [{ ...ROW, value: 1.1 }], now: NOW }), notice: true },
  { query: 'NVDA up (rose)', premise: createQuestionPremise({ assertions: [{ ...ASSERTION, direction: 'up' }], evidence: [{ ...ROW, value: 1.1 }], now: NOW }), notice: false },
  { query: 'NVDA up (no data)', premise: createQuestionPremise({ assertions: [{ ...ASSERTION, direction: 'up' }], evidence: [], now: NOW }), notice: false }
];
const premiseProp = (header) => ({ query, premise, notice }) => {
  const line = header(premise);
  const says = /전제|반대 방향/.test(line);
  return says === notice || `${query}: ${notice ? 'no notice for a contradicted premise' : `notice "${line}" on a question with nothing contradicted`}`;
};

export default async function run({ fail }) {
  const results = [];
  const mustFail = (label, message) => { if (!message) fail(`answer-orphans: the broken variant "${label}" passed — the property does not test what it claims`); };

  for (const text of KINDS.qualifier) if (!qualifiesPrevious(text, null)) fail(`answer-orphans: "${text}" is not read as a qualifier`);
  for (const text of [...KINDS.subject, ...KINDS.figureQualifier, ...KINDS.plain, ...KINDS.figure]) if (qualifiesPrevious(text, null)) fail(`answer-orphans: "${text}" has its own subject or figure but is read as a qualifier`);

  results.push(forAll('a qualifier never outlives the sentence it qualified', answerGen, noOrphan(realFilter), { runs: 400 }));
  mustFail('each sentence judged alone', forAll('orphans (alone)', answerGen, noOrphan(aloneFilter), { runs: 400 }));
  results.push(forAll('a sentence with its own supported figure is always published', answerGen, figuresStay(realFilter), { runs: 400 }));
  mustFail('every connective after a removal', forAll('figures (greedy)', answerGen, figuresStay(greedyFilter), { runs: 400 }));

  for (const item of premiseCases()) {
    const real = premiseProp(headerFor(premiseCheckable))(item);
    if (real !== true) results.push(`premise notice: ${real}`);
  }
  if (premiseCases().every((item) => premiseProp(oldHeader)(item) === true)) mustFail('any written assertion counts', null);
  if (headerFor(premiseCheckable)(premiseCases()[ORDINARY.length].premise) !== '※ 질문과 달리 실제 움직임은 반대 방향이었습니다') fail('answer-orphans: the contradicted-premise header changed wording');
  report(fail, results);
}

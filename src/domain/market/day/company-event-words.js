// The fixed vocabulary of a company event (company-events.js), on its own so the faces that only print a stored event
// (오늘's why rows, why-rows.js) load the words without the matcher, the leader set and the news readers.

export const COMPANY_EVENT_KIND = 'company-event';

/** The evidence grade of a record: 'filing' (an official filing), 'reported' (an article), 'relayed' (two or more
 *  independent channels and no article) or 'single' (one channel, however many posts: kept in the ledger, off the faces).
 *  Counted by lineage (`sources`, company-events.js): three posts of one channel are one; a record stored before lineages
 *  counts its posts. */
export function eventGrade(reports = {}, sources = null) {
  if ((reports?.official || 0) > 0) return 'filing';
  if ((reports?.news || 0) > 0) return 'reported';
  const channels = sources ? sources.channels || 0 : reports?.telegram || 0;
  return channels >= 2 ? 'relayed' : 'single';
}
/** Whether a record is on a face (오늘, 브리핑, 테마, 종목, the chat): an article or a filing, or two channels. */
export const eventShown = (fact) => eventGrade(fact?.reports, fact?.sources) !== 'single';

// The event words a face prints (fixed vocabulary; the record holds the id).
export const EVENT_WORDS = Object.freeze({ deal: '계약·제휴', product: '제품·로드맵 발표', results: '실적 발표', filing: '정기 공시', regulatory: '규제·법적 절차', capital: '자금 조달·자본', statement: '입장 발표', research: '연구 발표' });

// What a product or regulatory event is about (fixed words; the record keeps the id).
export const EVENT_TOPICS = Object.freeze([
  ['space', /\bspace\b|\borbit(?:al|s)?\b|우주|궤도/i, '우주 컴퓨팅'], ['inference', /inference|추론/i, 'AI 추론'], ['fuel-cell', /fuel cells?|연료전지/i, '연료전지'],
  ['hearing', /hearing|testif|testimony|statement to congress|청문회|증언/i, '의회 청문회'], ['export', /export|수출/i, '수출 통제'], ['lawsuit', /lawsuit|\bsues?\b|소송/i, '소송'],
  ['autonomous', /autonomous|robotaxi|ride-hailing|자율주행/i, '자율주행'], ['us-production', /us production|made in america|미국 내 (?:생산|제조)/i, '미국 내 생산'],
  // What an AI lab's or hyperscaler's event is about.
  ['encryption', /encryption|post-quantum|cryptograph|암호/i, '암호 보안'], ['ai-safety', /superintelligen|speed limit|\bpace\b|safety|초지능|안전/i, 'AI 안전·속도 조절'],
  ['ai-coding', /coding|\bcursor\b|grok build|코딩/i, 'AI 코딩'], ['ai-device', /devices?|gadgets?|hardware|glasses|기기|단말/i, 'AI 기기'],
  ['ai-chip', /trainium|\btpu\b|\bchips?\b|accelerator|칩/i, 'AI 칩'], ['ai-model', /\bmodels?\b|open[- ]weights?|pre-?training|모델|사전\s?학습/i, 'AI 모델'],
  ['news-licensing', /news (?:outlets|publishers)|publishers|언론사/i, '뉴스 콘텐츠 제휴']
]);

/**
 * The count of a company's other events of the same session, saying what it counts ("같은 날 소식 5건 더"); '' for none.
 * A bare "외 5건" after a reason or a report count read as five more reasons or reports. `MORE_EVENTS` is the template a
 * claim fills ({n}); `moreEventsText` the plain text.
 */
export const MORE_EVENTS = '같은 날 소식 {n}건 더';
export const moreEventsText = (count) => (Number.isInteger(count) && count > 0 ? MORE_EVENTS.replace('{n}', String(count)) : '');

/** An unlisted subject (an AI lab by its company-graph node, '@OPENAI') has no 종목 screen. */
export const isUnlistedSubject = (key) => String(key || '').startsWith('@');

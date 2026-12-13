// One decision for a question about the reader's own holdings or watchlist.
//
// The question decides the scope (questionScope): `general` (a concept, a lesson or another subject: no consent card,
// no personal data, on the 포트폴리오 screen too), `holdings`, `watchlist` or `both`. The screen is only a hint for a
// question that names no subject ("위험은?" on 포트폴리오). A reader with data in that scope who has not consented is asked
// in the chat, once, with both ways forward; a consented reader sees what the answer will include above the input and
// can leave it out for that question (the same withoutHoldings path the card's "no" takes).
import { portfolioCheckBlock, PORTFOLIO_CHECK_MAX_CHARS, PORTFOLIO_CHECK_OFFER } from './portfolio-check-lines.js';

// What the reader gets by entering holdings: the 포트폴리오 screen's own checks, so the answer points there instead of an essay.
const NO_HOLDINGS_OFFER = `맨 끝에 한 줄로, 포트폴리오 화면에 보유 종목을 넣으면(채팅 전송은 동의 후) 화면의 점검(${PORTFOLIO_CHECK_OFFER})으로 그 종목 기준으로 답한다고 알린다.`;

// The subject axis. OWN is a possessive on a personal object ("내 종목", "내가 산"; not the 내 inside 국내 or 연내).
const OWN = /(?<![가-힣])(?:내|제|나의|저의|우리)\s*(?:포트폴리오|종목|주식|보유|관심|계좌|자산|투자|것|거)|(?<![가-힣])(?:내가|제가)\s*(?:가진|갖고\s*있는|보유한|보유\s*중인|산|사\s*둔|들고\s*있는|담은|담아\s*둔|찜한)|\bmy\s+(?:portfolio|holdings?|stocks?|watch\s*list)\b/gi;
// Holdings and watchlist words without a first-person possessive: the reader's only when no other holder is named
// before them in the same clause ("보유 종목 위험은?" yes; "버핏이 보유한 종목", "외국인 관심 종목" no).
const HOLDINGS = /보유\s*(?:한|중인|하고\s*있는|종목|주식|자산|비중|포지션|내역|현황)|(?:가진|갖고\s*있는|들고\s*있는)\s*(?:종목|주식)|(?<![가-힣])계좌|\bholdings?\b/gi;
// 찜 only as its own word or 찜한·찜해 둔 with a stock object (not 찜질방).
const WATCH = /관심\s*(?:종목|목록|리스트|기업)|워치\s*리스트|(?<![가-힣])찜(?:(?:한|해\s*둔|해\s*놓은)\s*(?:종목|주식|기업|회사|것|거)|\s*(?:목록|리스트)|(?![가-힣]))|즐겨\s*찾기|\bwatch\s*list\b/gi;
const BOTH = /보유\s*(?:[·,/]|와|과|및|랑|이랑|하거나)\s*관심|관심\s*(?:[·,/]|과|와|및|랑|이랑)\s*보유/g;
// A mention followed within two words by one of these is set aside ("내 보유 종목 말고 버핏 보유 종목").
const NEGATION = /말고|빼고|제외하고|대신|아니라|아니고/;
const CLAUSE_BREAK = /[,.!?·]|말고|빼고|제외하고|대신|아니라|아니고|(?<=[가-힣])(?:랑|하고)(?![가-힣])|\s및\s/;
// Words that name the reader's own lists, never a holder.
const OBJECT_STEMS = ['보유', '종목', '주식', '관심', '목록', '리스트', '계좌', '자산', '워치', '찜'];
// A subject word that is the reader's only when nothing else is named ("포트폴리오 점검" yes, "60/40 포트폴리오 수익률" no).
const PORTFOLIO_WORD = /포트폴리오|\bportfolio\b/i;
// The intent axis: a concept or a lesson. Without a possessive it is a general question wherever it is asked.
const CONCEPT = /(?<=[가-힣])이란|(?<=[가-힣])란\s*(?:\?|$)|(?:뭐야|뭔가요|뭐예요|뭐에요|무엇|뭐지|뭔데|뭔지)|(?<![가-힣])뜻|개념|정의|의미|원리|이론|공식|공부|배우|입문|초보|교과서|강의|어떻게\s*(?:계산|구하|짜|만들|구성|읽)|(?:하는|짜는|만드는|구성하는|고르는|줄이는|늘리는)\s*(?:법|방법)|방법(?:은|이|론)?|\bwhat\s+is\b|\bexplain\b|\bdefinition\b/i;
// On 포트폴리오, a position action asked about a named stock ("NVDA 비중 줄일까?") is about the reader's holding.
const POSITION_ACTION = /비중|리밸런싱|줄일|줄여|늘릴|늘려|팔아|팔까|팔지|매도|손절|익절|정리할/;
// A question with no subject of its own: every word is an ask (a judgement or a fact: 위험, 팔까, 실적 언제), a time, a
// portfolio word or a filler. The time axis (지금·이번 주·요즘) never changes the scope.
const FILLERS = new Set(['좀', '더', '다', '뭘', '뭐', '왜', '것', '거', '꼭', '이거', '그럼', '혹시', '어디', '어느', '어떤', '전체', '모두', '전부', '나', '난', '저', '해', '돼', '줘', '주', '이', '그', '내', '제']);
const ASK_STEMS = ['실적', '언제', '어땠', '일정', '얼마', '전망', '소식', '뉴스', '배당', '위험', '리스크', '어때', '어떤가', '어떻', '괜찮', '점검', '진단', '상태', '문제', '리밸런', '비중', '쏠림', '집중', '분산', '수익', '손실', '손익', '성과', '복기', '정리', '팔아', '팔까', '팔지', '매도', '매수', '줄이', '줄여', '줄일', '늘리', '늘려', '늘릴', '조정', '유지', '손절', '익절', '버틸', '버텨', '대응', '할까', '해야', '해도', '하나', '되나', '될까', '필요', '지금', '오늘', '이번', '요즘', '최근', '앞으로', '당분간', '체크', '봐줘', '알려', '해줘', '평가', '약점', '강점', '개선', '변동', '하락', '상승', '충격', '영향', '민감', '노출', '방어', '헤지', '포트폴리오', 'portfolio'];
const generic = (token) => FILLERS.has(token) || ASK_STEMS.some((stem) => token.startsWith(stem));
const ownSubjectWords = (text) => String(text).toLowerCase().split(/[^0-9a-z가-힣]+/).filter(Boolean);

// Another holder named before a mention in its clause: any word left once ask, time, filler and list words are removed.
function holderBefore(prefix) {
  const clause = prefix.split(CLAUSE_BREAK).pop();
  return ownSubjectWords(clause).some((token) => !generic(token) && !OBJECT_STEMS.some((stem) => token.startsWith(stem)));
}

// Every holdings or watchlist mention in order: { start, end, kind: hold|watch|both, own, holder, negated }.
function mentions(text) {
  const out = [];
  const overlaps = (start, end) => out.some((m) => start < m.end && end > m.start);
  for (const match of text.matchAll(OWN)) out.push({ start: match.index, end: match.index + match[0].length, kind: /관심|찜|\bwatch\s*list\b/i.test(match[0]) ? 'watch' : 'hold', own: true });
  for (const [pattern, kind] of [[BOTH, 'both'], [HOLDINGS, 'hold'], [WATCH, 'watch']]) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index, end = start + match[0].length;
      if (!overlaps(start, end)) out.push({ start, end, kind, own: false });
    }
  }
  out.sort((a, b) => a.start - b.start);
  return out.map((m, i) => ({ ...m, holder: !m.own && holderBefore(text.slice(0, m.start)),
    negated: NEGATION.test(text.slice(m.end, i + 1 < out.length ? out[i + 1].start : text.length).trim().split(/\s+/).slice(0, 2).join(' ')) }));
}

export const SCOPES =Object.freeze(['general', 'holdings', 'watchlist', 'both']);
const SCOPE_WORDS = Object.freeze({ holdings: '보유 종목', watchlist: '관심 종목', both: '보유·관심 종목' });
export const scopeHasHoldings = (scope) => scope === 'holdings' || scope === 'both';
export const scopeHasWatchlist = (scope) => scope === 'watchlist' || scope === 'both';

/**
 * Whose data the question is about: { scope, basis }. basis: 'concept' (a lesson, general), 'named' (the question names
 * the reader's holdings or watchlist), 'route' (no subject, asked on 포트폴리오), 'ambiguous' (no subject elsewhere,
 * general), 'other' (another subject, general), 'empty'.
 */
export function questionScope(query, ctxId = '') {
  const text = String(query || '').trim();
  if (!text) return { scope: 'general', basis: 'empty' };
  const found = mentions(text);
  if (!found.some((m) => m.own) && CONCEPT.test(text)) return { scope: 'general', basis: 'concept' };
  // The reader's mentions that stand: not set aside by a negation, and either possessive or with no other holder.
  const live = found.filter((m) => !m.negated && (m.own || !m.holder));
  const hold = live.some((m) => m.kind !== 'watch'), watch = live.some((m) => m.kind !== 'hold');
  if (hold && watch) return { scope: 'both', basis: 'named' };
  if (watch) return { scope: 'watchlist', basis: 'named' };
  if (hold) return { scope: 'holdings', basis: 'named' };
  // A holdings or watchlist word that is someone else's, or set aside, makes the question general on every screen.
  if (found.length) return { scope: 'general', basis: 'other' };
  const rest = ownSubjectWords(text).filter((token) => !generic(token));
  if (!rest.length && PORTFOLIO_WORD.test(text)) return { scope: 'holdings', basis: 'named' };
  if (ctxId === 'portfolio' && (!rest.length || POSITION_ACTION.test(text))) return { scope: 'holdings', basis: 'route' };
  return { scope: 'general', basis: rest.length ? 'other' : 'ambiguous' };
}

/** True when the question is about the reader's own holdings or watchlist. */
export const personalQuestion = (query, ctxId = '') => questionScope(query, ctxId).scope !== 'general';

// Whether the holdings can be read at all: a PIN-locked vault and a workspace not loaded yet both read as an empty list,
// which is not the same as having no holdings.
function holdingsState(root) {
  try { if (typeof root.isPortfolioLocked === 'function' && root.isPortfolioLocked() === true) return 'locked'; } catch (_) { return 'locked'; }
  return typeof root.getPortfolioData === 'function' ? 'ready' : 'loading';
}
const UNREADABLE_HOLDINGS = Object.freeze({
  locked: '사용자의 보유 종목은 PIN으로 잠겨 있어 이번 답변에 보내지 못했다. 보유가 없다고 말하지 말고, 잠금을 풀면 보유 종목 기준으로 답할 수 있다고 맨 끝에 한 줄로 알린다.',
  loading: '사용자의 보유 종목을 아직 불러오는 중이라 이번 답변에 보내지 못했다. 보유가 없다고 말하지 말고, 잠시 뒤 다시 물으면 보유 종목 기준으로 답할 수 있다고 맨 끝에 한 줄로 알린다.'
});
function holdingsCount(root) {
  try { return (typeof root.getPortfolioData === 'function' ? root.getPortfolioData() || [] : []).filter((row) => row && row.ticker).length; } catch (_) { return 0; }
}

/** The consent card for the data a scope sends. */
export function consentCard(scope) {
  if (scope === 'watchlist') return { text: '관심 종목을 AI에 보내서 답할까요? 관심 목록의 종목 기호만 보냅니다. 보유 종목·수량·매수가·메모·계좌 정보는 보내지 않습니다. 이 기기에서 한 번 동의하면 다음부터 묻지 않습니다.', yes: '동의하고 답하기', no: '관심 종목 없이 답하기' };
  if (scope === 'both') return { text: '보유·관심 종목을 AI에 보내서 답할까요? 보유 종목은 종목·섹터·비중·수익률과 그 값으로 계산한 포트폴리오 화면의 점검 결과, 관심 종목은 종목 기호만 보냅니다. 수량·매수가·목표가·메모·계좌 정보는 보내지 않습니다. 이 기기에서 한 번 동의하면 다음부터 묻지 않습니다.', yes: '동의하고 답하기', no: '보유·관심 종목 없이 답하기' };
  return PERSONAL_CONSENT_CARD;
}

/**
 * What the chat does with a personal question before the model is called. `watchlist` is the reader's saved symbols
 * (read by the caller). `ask` — data exists in the question's scope, no consent yet, and the reader has not chosen
 * "without" for this question (`withoutHoldings`, which also marks the turn `excluded`).
 */
export function personalGate({ root = globalThis, query = '', ctxId = '', withoutHoldings = false, watchlist = [] } = {}) {
  const { scope, basis } = questionScope(query, ctxId);
  if (scope === 'general') return { personal: false, ask: false, scope, basis };
  const holdings = scopeHasHoldings(scope) ? holdingsCount(root) : 0;
  const watch = scopeHasWatchlist(scope) ? (Array.isArray(watchlist) ? watchlist.length : 0) : 0;
  const consented = root.AIO?.hasPortfolioAIConsent?.() === true;
  const excluded = withoutHoldings === true;
  return { personal: true, scope, basis, holdings, watch, consented, excluded, ask: holdings + watch > 0 && !consented && !excluded, card: consentCard(scope) };
}

/** The chat card shown instead of a model call when `personalGate().ask` is true (holdings scope). */
export const PERSONAL_CONSENT_CARD = Object.freeze({
  text: '보유 종목을 AI에 보내서 답할까요? 종목·섹터·비중·수익률과 그 값으로 계산한 포트폴리오 화면의 점검 결과만 보냅니다. 수량·매수가·목표가·메모·계좌 정보는 보내지 않습니다. 이 기기에서 한 번 동의하면 다음부터 묻지 않습니다.',
  yes: '동의하고 답하기',
  no: '보유 종목 없이 답하기'
});

/**
 * The line above the input for the question being typed: null unless consented data in its scope will go with it.
 * `toggle` is the button that leaves it out of (or puts it back into) this question's answer.
 */
export function includeNote(gate) {
  if (!gate?.personal || !gate.consented || gate.holdings + gate.watch === 0) return null;
  const word = SCOPE_WORDS[gate.scope];
  return gate.excluded ? { text: `이번 답변에서 ${word} 제외`, toggle: '포함', excluded: true } : { text: `이번 답변에 ${word} 포함`, toggle: '제외', excluded: false };
}

/** The exclusion kept after a send: the same question (a retry, the re-send after the card) keeps it, another ends it. */
export const keptExclusion = (declinedFor, query) => (declinedFor != null && declinedFor === query ? declinedFor : null);

/**
 * The personal part of the prompt. `pending` is the prompt the 포트폴리오 workbench built from the same rows.
 * Only the question's scope goes, only with consent, and nothing when the reader left it out of this turn (`excluded`).
 */
export function personalTurn({ root = globalThis, query = '', ctxId = '', pending = null, watchlist = [], excluded = false, wrap = (kind, text) => text } = {}) {
  if (pending && String(pending).trim() === query) return { data: true, prompt: '', scope: 'holdings' };
  const gate = personalGate({ root, query, ctxId, withoutHoldings: true, watchlist });
  if (!gate.personal) return { data: false, prompt: '', scope: 'general' };
  const withHoldings = scopeHasHoldings(gate.scope), withWatch = scopeHasWatchlist(gate.scope);
  const word = SCOPE_WORDS[gate.scope];
  if (gate.consented && !excluded) {
    const line = withHoldings && gate.holdings && typeof root.AIO?.portfolioRowsLine === 'function' ? root.AIO.portfolioRowsLine(root) : '';
    const watch = withWatch ? (Array.isArray(watchlist) ? watchlist : []).slice(0, 40) : [];
    const parts = [
      ...(withHoldings ? [line ? `사용자 보유 종목(비식별, 종목·섹터·비중·수익률만): ${line}` : UNREADABLE_HOLDINGS[holdingsState(root)] || `사용자가 앱에 입력한 보유 종목이 없다. ${NO_HOLDINGS_OFFER}`] : []),
      ...(withWatch ? [watch.length ? `사용자 관심 종목: ${watch.join(', ')}` : '사용자가 등록한 관심 종목이 없다.'] : []),
      `${word} 각각에 대해 도구로 종가·추세·실적 일정을 확인해 답하고, 목록에 없는 종목을 사용자의 것처럼 말하지 않는다.${line ? ' 보유 위험·쏠림은 아래 포트폴리오 점검 줄의 상태어와 숫자로 답한다.' : ''}`
    ];
    // The screen's own checks go only with consented holdings, in their own block (user-entered tickers stay quarantined).
    const checks = line ? wrap('PORTFOLIO_CHECKS', portfolioCheckBlock(root), { maxChars: PORTFOLIO_CHECK_MAX_CHARS + 200 }) : '';
    return { data: !!line || watch.length > 0, prompt: wrap('PORTFOLIO_ROWS', parts.join('\n'), { maxChars: 4000 }) + checks, scope: gate.scope };
  }
  const state = withHoldings ? holdingsState(root) : 'ready';
  const why = excluded || gate.holdings + gate.watch > 0 ? `사용자가 ${word} 없이 답을 받기로 함`
    : state === 'locked' ? '보유 종목이 PIN으로 잠겨 있음' : state === 'loading' ? '보유 종목을 아직 불러오는 중' : `입력된 ${word} 없음, 전송 동의 전`;
  return { data: false, scope: gate.scope,
    prompt: `\n\n[포트폴리오]\n이번 질문에는 사용자의 ${word}이 전송되지 않았다(${why}). 보유 종목·비중·수익률을 추정하지 말고, 지금 시장 상태에서 ${word}을 점검하는 기준과 순서를 답한다. ${withHoldings ? NO_HOLDINGS_OFFER : ''}\n` };
}

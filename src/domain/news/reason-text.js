// What a reason cell on 뉴스 › 사건 and 브리핑's 움직인 것 may print, and when a machine-translated headline needs its
// original beside it. Review 12/11 (A-10): Apple's row read only "보도" and "외 5건" — a reason that names the kind of
// source and nothing it said. A cell prints a reason or nothing; a kind word alone is nothing.
const QUALIFIER = '(?:관련|언론|미확인|해외|외신|채널|공식|회사|기업|보도된)';
const KIND = '(?:보도|발표|공시|기사|소식|전언|뉴스|이유|자료|헤드라인|제목)';
const KIND_ONLY = new RegExp(`^(?:${QUALIFIER}\\s*)*${KIND}(?:\\s*${KIND})*(?:\\s*외\\s*\\d+\\s*건)?$`);

/** True when `text` says no more than the kind of its source ("보도", "관련 보도", "언론 보도 외 5건") or is empty. */
export function isKindOnlyReason(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').replace(/[.:·,]+$/, '').trim();
  return !t || /^외\s*\d+\s*건$/.test(t) || KIND_ONLY.test(t);
}

/** The reason a cell prints: the text, or '' when it is kind-only. */
export const reasonText = (text) => (isKindOnlyReason(text) ? '' : String(text).trim());

// Keep the full article on the news page. Describe a reported postponement without attributing the stock move to it.
export function reportTopic(title) {
  const text = reasonText(title);
  if (/부인|정정|반박|사실무근|아니|않았|오보/.test(text)) return text;
  if (/(?:기능|출시|제품|모델)[^,.]{0,16}연기(?:했|된|됐|한다|$)/.test(text)) {
    return /개인\s?정보\s?보호/.test(text) ? '개인정보 보호 관련 일정 연기 보도' : '제품 일정 연기 보도';
  }
  return text;
}

// The free headline model leaves a translation in the dictionary form of its last verb ("…5% 하락하다", "…타격을 입다"),
// which no Korean headline uses; the producer's judge (market-narrative.mjs judgeKoreanTitle) catches only 말하다 and
// its kin and marks those titleKoFailed. A finished past or present form (했다, 됐다, 한다, 입었다) is a headline.
const DICTIONARY_END = /(?<![았었였했됐겠])(?:하|되|지|르|입|받|이|리|오|키|치|주|우|추|내|나|가|서|두|보|쓰)다[.!…]?\s*$/;
const FINISHED = /(?:한다|된다|진다|있다|없다|이다|았다|었다|였다|했다|됐다|겠다|는다)[.!…]?\s*$/;

// A Latin word fragment glued to Hangul is a half-translated word ("1,070억 달러 재재structuring 테스트", "서ullivan"):
// Hangul directly before a Latin word, or a Latin word directly before Hangul that is not its particle. Allowed: an
// acronym or ticker either side ("美AI", "AI칩"), and a name or term followed by its particle ("OpenAI와의", "capex에",
// "iMessage에서", "TSMC는").
const ACRONYM = /^[A-Z0-9][A-Z0-9&.-]{0,5}$/;
const PARTICLE = /^(?:은|는|이|가|을|를|의|와|과|도|로|으로|에|만|까지|부터|보다|처럼|나|랑)/;
export function gluedLatinFragment(text) {
  const s = String(text || '');
  for (const m of s.matchAll(/[A-Za-z]+/g)) {
    const word = m[0]; const before = s[m.index - 1] || ''; const after = s.slice(m.index + word.length);
    if (ACRONYM.test(word)) continue;
    if (/[가-힣]/.test(before)) return true;
    if (/^[가-힣]/.test(after) && !PARTICLE.test(after)) return true;
  }
  return false;
}

/**
 * True when a Korean title is a machine translation of low quality the reader should check against the original: the
 * producer marked it failed (`titleKoFailed`), it ends in a verb's dictionary form, or a Latin fragment is glued to its
 * Hangul (gluedLatinFragment). `ko` the Korean title shown, `original` the source title; a title written in Korean by its
 * outlet (no Latin original) is never flagged.
 */
export function lowQualityTranslation(ko, original = '', { failed = false } = {}) {
  const text = String(ko || '').trim();
  if (!/[가-힣]/.test(text) || /[가-힣]/.test(String(original || ''))) return false;
  if (!/[A-Za-z]/.test(String(original || ''))) return false;
  if (failed || /(?:하며|되며|지며|면서)[.!…]?$/.test(text) || gluedLatinFragment(text)) return true;
  return DICTIONARY_END.test(text) && !FINISHED.test(text);
}

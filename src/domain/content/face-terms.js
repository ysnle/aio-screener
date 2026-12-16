// The face words of _artifacts/ux-audit-20261202/DESIGN.md §6.1-5: the terms a reader meets on a screen's face, and what
// the face does with each. A term is shown one of two ways: by its plain face name (`plain`, preferred where it stays
// precise; the term itself then lives in the fold or the glossary), or as the term with a gloss on the screen — the
// glossary popover of src/ui/components/term-marks.js (`mark`, the TERM_MARKS text that carries it) or a parenthetical
// gloss written beside it ("cRPO(1년 안에 매출이 될 계약 잔액)").
// scripts/ci-face-words-check.mjs reads FACE_TERMS against the rendered face (folds excluded): every term found must be
// glossed on that view. One import (the bp → %p arithmetic of credit-units.js), no side effects: safe to load lazily,
// never part of the boot bundle.
import { spreadFace } from '../market/credit/credit-units.js';

/** { id, pattern (RegExp source, matched against face text), plain (the face name screens write), mark (TERM_MARKS text) } */
export const FACE_TERMS = Object.freeze([
  Object.freeze({ id: 'guidance', pattern: '가이던스', plain: '회사 전망', mark: '가이던스' }),
  Object.freeze({ id: 'bp', pattern: '\\dbp(?![A-Za-z])', plain: '%p', mark: 'bp' }),
  Object.freeze({ id: 'median', pattern: '중앙값', plain: '중간값', mark: '중앙값' }),
  Object.freeze({ id: 'per', pattern: '(?<![A-Za-z])PER(?![A-Za-z])', plain: '이익 대비 주가(PER)', mark: 'PER' }),
  Object.freeze({ id: 'non-gaap', pattern: '비\\s?GAAP|non-GAAP', plain: '일회성 항목 제외', mark: '비GAAP' }),
  Object.freeze({ id: 'crpo', pattern: 'cRPO', plain: '1년 안에 매출이 될 계약 잔액', mark: 'cRPO' }),
  Object.freeze({ id: 'sofr', pattern: 'SOFR', plain: '현금성 금리', mark: 'SOFR' }),
  Object.freeze({ id: 'iorb', pattern: 'IORB', plain: '지준 이자율', mark: 'IORB' }),
  Object.freeze({ id: 'ccc', pattern: '(?<![A-Za-z])CCC(?![A-Za-z])', plain: '최하위 등급', mark: 'CCC' }),
  Object.freeze({ id: 'ftd', pattern: '(?<![A-Za-z])FTD(?![A-Za-z])', plain: '확인 상승일', mark: null }),
  Object.freeze({ id: 'ad-line', pattern: 'A/D\\s?라인', plain: '상승·하락 종목 누적선', mark: null }),
  Object.freeze({ id: 'on-off', pattern: '켜짐|꺼짐', plain: '신호 있음 / 없음', mark: null }),
  Object.freeze({ id: 'template', pattern: '템플릿', plain: '추세 조건', mark: null }),
  Object.freeze({ id: 'base', pattern: '(?<!데이터)베이스(?!라인|\\s?다이)', plain: '바닥 다지기', mark: null }),
  Object.freeze({ id: 'fake-break', pattern: '가짜 이탈', plain: '저점 회복', mark: null })
]);

// Sector names a screen prints in English (GICS) → the face name. The 스크리너 filter row already speaks these.
export const SECTOR_NAMES = Object.freeze({
  'Information Technology': '기술', Technology: '기술', 'Communication Services': '통신', Communication: '통신',
  'Consumer Discretionary': '경기소비재', 'Consumer Cyclical': '경기소비재', 'Consumer Staples': '필수소비재', 'Consumer Defensive': '필수소비재',
  Consumer: '소비재', Energy: '에너지', Financials: '금융', 'Financial Services': '금융', Financial: '금융', 'Health Care': '헬스케어', Healthcare: '헬스케어',
  Industrials: '산업재', Materials: '소재', 'Basic Materials': '소재', 'Real Estate': '부동산', Utilities: '유틸리티'
});

/** The face name of a sector: the Korean name for a GICS spelling, else the input unchanged. */
export const sectorName = (name) => SECTOR_NAMES[String(name || '').trim()] || String(name || '');

/**
 * The face's unit for a rate or spread change (§6.1-5: %p on the face, bp in the fold): every "+18bp" in an owner's text
 * becomes "+0.18%p". For values written by an owner that also feeds the fold and the AI packet in bp. The arithmetic is
 * credit-units.js spreadFace's (one owner); the sign written in the text is kept as written.
 */
const bpFace = (value) => spreadFace(Number(String(value).replace(/,/g, '')));
export const faceUnits = (text) => String(text ?? '').replace(/([+\-−]?)(\d[\d,]*(?:\.\d+)?)bp(?![A-Za-z])/g, (_, sign, value) => `${sign}${bpFace(value)}`);

/** The face name of the high-yield spread (the extra yield over Treasuries), so it never reads like the high-yield yield. */
export const HY_SPREAD_FACE = '하이일드 국채 대비 추가 금리';
/**
 * Credit words on a face: the high-yield spread level is "하이일드 국채 대비 추가 금리 3.51%p" (a gap, %p), the
 * high-yield yield stays "하이일드 금리 8.42%"; then every other bp through faceUnits. "하이일드 351bp" and
 * "하이일드 스프레드 351bp" both name the spread.
 */
export const faceCreditTerms = (text) => faceUnits(String(text ?? '').replace(/하이일드(?:\s?스프레드)?\s+(\d[\d,]*)bp(?![A-Za-z])/g, (_, value) => `${HY_SPREAD_FACE} ${bpFace(value)}`)
  .replace(/하이일드\s?스프레드(?=[가는이를의])/g, '하이일드 추가 금리').replace(/자체 기록 상위/g, '지난 기록 상위'));

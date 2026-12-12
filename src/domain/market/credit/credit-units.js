// The one unit of a credit spread (review A-02/C-14). The owner text of every credit reading — the domain sentences,
// the folds, the AI packet — counts the spread in bp: "365bp", "+35bp", lines "450bp". A face prints the same figures in
// %p through the face formatter (content/face-terms.js faceUnits / faceCreditTerms: "3.65%p", "+0.35%p", "4.50%p"), the
// rule of DESIGN §6.1-5 that 25-odd face call sites already follow. What is never written is a third unit: a spread level
// in "%" ("3.65%", "부담 기준 4.5%") beside bp moves, which credit-reading.js once printed.
// No imports beyond number.js: safe for any reader.
import { readNumber, signedText } from '../../shared/number.js';

/** The face unit of a spread level, a spread move and a spread line. */
export const SPREAD_FACE_UNIT = '%p';
/** The owner (fold, AI, domain sentence) unit of the same figures. */
export const SPREAD_OWNER_UNIT = 'bp';

/** A spread level or line in the owner unit: 365 → "365bp" (digits only when a line must stay apart from its value). */
export const spreadBp = (bp, digits = 0) => (readNumber(bp) == null ? '—' : `${Number(bp).toFixed(digits)}bp`);
/** A spread move in the owner unit: 35 → "+35bp", -12 → "-12bp". */
export const spreadMoveBp = (bp, digits = 0) => signedText(bp, digits, 'bp');
/** A spread level or line on a face: 365 → "3.65%p". The one bp → %p rule: face-terms.js faceUnits calls it for "365bp" in text. */
export const spreadFace = (bp) => (readNumber(bp) == null ? '—' : `${(Number(bp) / 100).toFixed(2)}%p`);
/** A spread move on a face: 35 → "+0.35%p". */
export const spreadMoveFace = (bp) => (readNumber(bp) == null ? '—' : signedText(Number(bp) / 100, 2, '%p'));

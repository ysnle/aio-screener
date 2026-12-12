// The one paragraph every AI-written block paints (the per-screen readings, 브리핑's 해설, 오늘's confirmed verdict line,
// the chart's 분석): the model writes in the owner's units ("신용 스프레드는 365bp로 중립", "인상 반영(+91bp)"), and a face
// prints a spread or a rate change in %p — the same formatter the chat answer uses (face-terms.js faceCreditTerms). Text
// goes in as text. Small on purpose: 오늘 loads it with its verdict line.
import { faceCreditTerms } from '../../domain/content/face-terms.js';

/** The face text of an AI reading. */
export const aiReadingFace = (text) => faceCreditTerms(String(text ?? ''));

/** A `<p>` of AI reading text with `className`, in face units. */
export function aiReadingParagraph(doc, text, className = 'screen-reading__text') {
  const node = doc.createElement('p');
  if (className) node.className = className;
  node.textContent = aiReadingFace(text);
  return node;
}

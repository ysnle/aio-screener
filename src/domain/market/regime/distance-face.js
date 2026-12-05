// A verdict's distance to its next state in plain words, for every face that prints one (시장 상태's factor cells, 시장 폭's
// flip line): "중립까지 -2%p" → "2%p 더 내리면 중립", "부담까지 +30bp" → "0.30%p 더 오르면 부담", a VIX point named
// ("VIX 0.4 더 내리면 양호"). The signed label (market-read.js flipDistance.label) stays the raw table's and the hover's.
import { faceUnits } from '../../content/face-terms.js';

/** `d`: a flipDistance ({ value, text, towardLabel, label, short?, subject? }); '' without one. */
export function distanceFace(d) {
  if (!d?.towardLabel || !Number.isFinite(d.value) || !d.text) return d?.label ? faceUnits(d.label) : '';
  if (d.value === 0) return `${d.towardLabel} 기준선`;
  const size = faceUnits(String(d.text).replace(/^[+\-−]/, ''));
  // A point move names its index from the subject ("VIX가" → "VIX"); `short` names the line ("VIX 18"), not the index.
  const name = String(d.subject || '').replace(/(?:이|가)$/, '').trim();
  const amount = /pt$/.test(size) ? `${name} ${size.replace(/pt$/, '')}`.trim() : size;
  return `${amount} 더 ${d.value > 0 ? '오르면' : '내리면'} ${d.towardLabel}`;
}

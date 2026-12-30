export interface DivergingScale {
  /** Position of the 0 reference line across the full track width, in [0, 100]. */
  readonly zeroPct: number;
  /** Total linear value span represented by 100% of the track width (always > 0). */
  readonly totalSpan: number;
}

/**
 * Computes a single honest linear scale across negative and positive values so
 * all-positive or all-negative charts reclaim wasted empty half-track space
 * while preserving exact proportional bar lengths on both sides of zero.
 */
export function computeDivergingScale(values: readonly number[]): DivergingScale {
  let maxNeg = 0;
  let maxPos = 0;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < 0) maxNeg = Math.max(maxNeg, -v);
    else if (v > 0) maxPos = Math.max(maxPos, v);
  }

  if (maxNeg === 0 && maxPos === 0) {
    return { zeroPct: 50, totalSpan: 1 };
  }

  // When data exists only on one side, reserve a slim 6% visual margin on the opposite side
  // so the 0-axis anchor remains clearly visible without wasting 50% of the chart track.
  if (maxNeg === 0) {
    const pad = maxPos * (6 / 94);
    const totalSpan = maxPos + pad;
    return { zeroPct: (pad / totalSpan) * 100, totalSpan };
  }
  if (maxPos === 0) {
    const pad = maxNeg * (6 / 94);
    const totalSpan = maxNeg + pad;
    return { zeroPct: (maxNeg / totalSpan) * 100, totalSpan };
  }

  const totalSpan = maxNeg + maxPos;
  return { zeroPct: (maxNeg / totalSpan) * 100, totalSpan };
}

export function divergingBarGeometry(
  value: number,
  scale: DivergingScale,
): { readonly leftPct: number; readonly widthPct: number } {
  if (!Number.isFinite(value) || value === 0 || scale.totalSpan <= 0) {
    return { leftPct: scale.zeroPct, widthPct: 0 };
  }
  const widthPct = Math.min(100, (Math.abs(value) / scale.totalSpan) * 100);
  if (value > 0) {
    return { leftPct: scale.zeroPct, widthPct: Math.min(100 - scale.zeroPct, widthPct) };
  }
  const clamped = Math.min(scale.zeroPct, widthPct);
  return { leftPct: Math.max(0, scale.zeroPct - clamped), widthPct: clamped };
}

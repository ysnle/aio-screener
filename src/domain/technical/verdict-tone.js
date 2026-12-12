// The chart screens' verdict tone (review C-03). A verdict word ('추세 이탈', '하락 추세', '돌파 실패', the price
// under which the card weakens) is favourable, neutral or a burden, and is painted with the verdict tokens
// (chart-quality.css: favourable green, burden amber). The Korean direction colours (up red, down blue) are for a price
// change only: a candle, a close's day change, a volume bar. market-charts.js mapped favourable → 'up' and burden →
// 'down', so every verdict word on 기술적 분석 read in the falling-price blue.
export const VERDICT_TONES = Object.freeze(['favorable', 'neutral', 'burden']);

/** A classifier tone as a verdict tone; anything else is neutral. */
export const verdictTone = (tone) => (tone === 'favorable' || tone === 'burden' ? tone : 'neutral');

/** A reading's side ('up' | 'down': an average order, a crossing held or failed, a study above or below its line) as a verdict tone. */
export const sideTone = (side) => (side === 'up' ? 'favorable' : side === 'down' ? 'burden' : 'neutral');

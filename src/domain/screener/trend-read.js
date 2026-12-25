// Pure trend, rate-of-change and breadth-health models for the screener page.
// Zero DOM/I/O/data-layer imports: consumes normalized rows and history.json rows only.
// Follows R697/R698 (factual observation & comparison, never buy/sell orders or invented probabilities)
// and honesty rules (missing values stay null and are omitted rather than estimated).
import { directionOf, finiteNumber as finite, median, signedText } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';

const round1 = (value) => (value == null ? null : Math.round(value * 10) / 10);

const BREADTH_WINDOWS = Object.freeze([
  { id: 'd20', label: '20일선', rowKey: 'pctSma20', historyKey: 'breadth20', tone: 'short' },
  { id: 'd50', label: '50일선', rowKey: 'pctSma50', historyKey: 'breadth50', tone: 'mid' },
  { id: 'd200', label: '200일선', rowKey: 'pctSma200', historyKey: 'breadth200', tone: 'long' }
]);

const ROC_WINDOWS = Object.freeze([
  { key: 'ret1d', label: '1일' },
  { key: 'ret5d', label: '5일' },
  { key: 'ret1m', label: '1개월' },
  { key: 'ret3m', label: '3개월' },
  { key: 'ret6m', label: '6개월' }
]);

const RESULT_HORIZONS = Object.freeze([
  { key: 'ret5d', label: '5일' },
  { key: 'ret1m', label: '1개월' },
  { key: 'ret3m', label: '3개월' }
]);

const MA_WINDOWS = Object.freeze([
  { key: 'pctSma20', label: '20일선' },
  { key: 'pctSma50', label: '50일선' },
  { key: 'pctSma200', label: '200일선' }
]);

function rowValue(row, key, readField) {
  if (typeof readField === 'function') return finite(readField(row, key));
  return finite(row?.[key]);
}

function streakSince(series, key, kind) {
  if (series.length < 6) return null;
  const latest = series[series.length - 1]?.[key];
  if (latest == null) return null;
  let passed = 0;
  let priorDate = null;
  for (let i = series.length - 2; i >= 0; i -= 1) {
    const val = series[i]?.[key];
    if (val == null) continue;
    const broken = kind === 'high' ? val >= latest : val <= latest;
    if (broken) { priorDate = series[i].date; break; }
    passed += 1;
  }
  if (passed < 5) return null;
  return { sessions: passed, sinceDate: priorDate, allWindow: priorDate == null };
}

function summarizeHistorySeries(series, key) {
  const valid = series.filter((point) => point[key] != null);
  if (!valid.length) return null;
  const last = valid[valid.length - 1];
  const prev1 = valid.length >= 2 ? valid[valid.length - 2] : null;
  const prev5 = valid.length >= 6 ? valid[valid.length - 6] : null;
  const values = valid.map((point) => point[key]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return {
    latest: round1(last[key]),
    latestDate: last.date,
    prev1: prev1 ? round1(prev1[key]) : null,
    delta1d: prev1 ? round1(last[key] - prev1[key]) : null,
    delta5d: prev5 ? round1(last[key] - prev5[key]) : null,
    min: round1(min),
    max: round1(max),
    highStreak: streakSince(valid, key, 'high'),
    lowStreak: streakSince(valid, key, 'low')
  };
}

/**
 * Builds the screener result-set trend-health model (MA breadth bars + US market breadth
 * time series + multi-horizon return medians + concise factual Korean reading).
 */
export function buildScreenerBreadthModel(rows = [], { history = [], market = 'US', rangeDays = 126, basis = null, readField = null } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const alignedRows = basis ? safeRows.filter((row) => !row?.factorSessionDate || row.factorSessionDate === basis) : safeRows;
  const activeRows = alignedRows.length ? alignedRows : safeRows;

  const cleanHistory = (Array.isArray(history) ? history : [])
    .filter((pt) => pt && typeof pt.date === 'string' && (finite(pt.breadth20) != null || finite(pt.breadth50) != null || finite(pt.breadth200) != null))
    .map((pt) => ({
      date: pt.date.slice(0, 10),
      breadth20: finite(pt.breadth20),
      breadth50: finite(pt.breadth50),
      breadth200: finite(pt.breadth200),
      spx: finite(pt.spx),
      advanceRatio: finite(pt.advanceRatio)
    }));
  const windowSize = Math.max(20, Math.min(260, Number(rangeDays) || 126));
  const series = market === 'US' && cleanHistory.length >= 2 ? cleanHistory.slice(-windowSize) : [];
  const historySummary = {};
  for (const win of BREADTH_WINDOWS) {
    historySummary[win.id] = series.length ? summarizeHistorySeries(series, win.historyKey) : null;
  }

  const maBars = BREADTH_WINDOWS.map((win) => {
    let above = 0;
    let measured = 0;
    for (const row of activeRows) {
      const value = rowValue(row, win.rowKey, readField);
      if (value == null) continue;
      measured += 1;
      if (value >= 0) above += 1;
    }
    const pct = measured ? round1((above / measured) * 100) : null;
    const hist = historySummary[win.id];
    return {
      id: win.id,
      label: win.label,
      tone: win.tone,
      pct,
      above,
      measured,
      history: hist
    };
  }).filter((bar) => bar.measured > 0 || bar.history);

  const horizons = RESULT_HORIZONS.map((item) => {
    const values = [];
    let up = 0;
    let down = 0;
    for (const row of activeRows) {
      const val = rowValue(row, item.key, readField);
      if (val == null) continue;
      values.push(val);
      const dir = directionOf(val, 1);
      if (dir === 'up') up += 1;
      else if (dir === 'down') down += 1;
    }
    return {
      key: item.key,
      label: item.label,
      measured: values.length,
      median: values.length ? round1(median(values)) : null,
      up,
      down,
      upPct: values.length ? round1((up / values.length) * 100) : null
    };
  }).filter((item) => item.measured > 0);

  const dateTag = shortDate(basis || series[series.length - 1]?.date || '');
  const readingParts = [];
  const b20 = maBars.find((bar) => bar.id === 'd20');
  const b50 = maBars.find((bar) => bar.id === 'd50');
  const b200 = maBars.find((bar) => bar.id === 'd200');

  if (b50?.pct != null && b200?.pct != null) {
    const stance = b50.pct >= 60 && b200.pct >= 60
      ? '중기·장기 추세 모두 절반을 크게 웃돌고 있습니다'
      : b50.pct >= 50 && b200.pct < 50
        ? '중기(50일선)는 절반을 넘겼지만 장기(200일선) 위 종목은 아직 절반 아래입니다'
        : b50.pct < 50 && b200.pct >= 50
          ? '장기 추세는 절반을 유지하지만 단기·중기(50일선) 탄력은 눌려 있습니다'
          : '50일선·200일선 위 종목이 모두 절반 아래로 추세 체력이 약한 구간입니다';
    readingParts.push(`표시된 ${activeRows.length}종목 중 50일선 위 ${b50.pct.toFixed(1)}%, 200일선 위 ${b200.pct.toFixed(1)}%로 ${stance}.`);
  } else if (b20?.pct != null) {
    readingParts.push(`표시된 ${activeRows.length}종목 중 20일선 위는 ${b20.pct.toFixed(1)}%입니다.`);
  }

  if (b50?.history && b50.history.prev1 != null && b50.history.delta1d != null) {
    const h = b50.history;
    const streakNote = h.highStreak
      ? (h.highStreak.allWindow ? `최근 ${series.length}거래일 중 가장 높습니다` : `${shortDate(h.highStreak.sinceDate)} 이후 가장 높습니다`)
      : h.lowStreak
        ? (h.lowStreak.allWindow ? `최근 ${series.length}거래일 중 가장 낮습니다` : `${shortDate(h.lowStreak.sinceDate)} 이후 가장 낮습니다`)
        : `기간 범위(${h.min.toFixed(1)}~${h.max.toFixed(1)}%) 안에 있습니다`;
    const d5 = h.delta5d != null ? `, 5일 전 대비 ${signedText(h.delta5d, 1, '%p')}` : '';
    readingParts.push(`미국 유니버스 50일선 위 비율은 ${h.prev1.toFixed(1)}% → ${h.latest.toFixed(1)}%(${signedText(h.delta1d, 1, '%p')}${d5})로 ${streakNote}.`);
  }

  const h5 = horizons.find((item) => item.key === 'ret5d');
  const h3m = horizons.find((item) => item.key === 'ret3m');
  if (h5?.median != null && h3m?.median != null) {
    const shift = h5.median > 0 && h3m.median < 0
      ? '중기 약세 속 단기 반등이 나타나는 흐름입니다'
      : h5.median < 0 && h3m.median > 0
        ? '중기 상승 추세 안에서 단기 숨고르기가 진행 중입니다'
        : h5.median >= 0 && h3m.median >= 0
          ? '단기·중기 수익률 중간값이 모두 플러스입니다'
          : '단기·중기 수익률 중간값이 모두 마이너스입니다';
    readingParts.push(`수익률 중간값은 5일 ${signedText(h5.median, 1, '%')} · 3개월 ${signedText(h3m.median, 1, '%')}로 ${shift}.`);
  }

  const reading = readingParts.length ? `${dateTag ? `${dateTag} 읽기: ` : '읽기: '}${readingParts.join(' ')}` : '';
  return {
    available: maBars.length > 0 || horizons.length > 0 || series.length > 0,
    market,
    basis: basis || series[series.length - 1]?.date || null,
    rangeDays: windowSize,
    rowCount: activeRows.length,
    maBars,
    horizons,
    series,
    hasHistory: series.length >= 2,
    reading
  };
}

/**
 * Builds the per-stock rate-of-change, 20-session cumulative + daily bar series,
 * moving-average distance/slope readout, and factual Korean summary for the screener inspector.
 */
export function buildStockTrendModel(row = {}, { dates = null, readField = null } = {}) {
  if (!row || typeof row !== 'object') return { available: false, roc: [], daily: [], ma: [], reading: '' };

  const roc = ROC_WINDOWS.map((win) => ({
    key: win.key,
    label: win.label,
    value: round1(rowValue(row, win.key, readField))
  })).filter((item) => item.value != null);

  const rawRets = Array.isArray(row.rets) ? row.rets.map(finite).filter((v) => v != null) : [];
  const alignedDates = Array.isArray(dates) && dates.length >= rawRets.length
    ? dates.slice(-rawRets.length)
    : [];

  let equity = 1;
  let upDays = 0;
  let downDays = 0;
  let minCum = 0;
  let maxCum = 0;
  const daily = rawRets.map((ret, index) => {
    equity *= 1 + ret / 100;
    const cum = round1((equity - 1) * 100);
    if (ret > 0) upDays += 1;
    else if (ret < 0) downDays += 1;
    if (cum < minCum) minCum = cum;
    if (cum > maxCum) maxCum = cum;
    return {
      index,
      date: alignedDates[index] || null,
      label: alignedDates[index] ? shortDate(alignedDates[index]) : `${index + 1}일`,
      ret: round1(ret),
      cum
    };
  });
  const periodCum = daily.length ? daily[daily.length - 1].cum : null;

  const ma = MA_WINDOWS.map((win) => ({
    key: win.key,
    label: win.label,
    value: round1(rowValue(row, win.key, readField))
  })).filter((item) => item.value != null);

  const sma200Slope = round1(rowValue(row, 'sma200Rise21Pct', readField));
  const rvol20 = round1(rowValue(row, 'rvol20', readField));
  const margin = round1(rowValue(row, 'margin', readField));
  const priorMargin = round1(rowValue(row, '_marginPriorFyMedian', readField));
  const priorMarginYears = rowValue(row, '_marginPriorFyYears', readField);
  const marginDeltaPp = margin != null && priorMargin != null ? round1(margin - priorMargin) : null;

  const parts = [];
  const r5 = roc.find((item) => item.key === 'ret5d')?.value ?? null;
  const r1m = roc.find((item) => item.key === 'ret1m')?.value ?? null;
  const r3m = roc.find((item) => item.key === 'ret3m')?.value ?? null;
  if (r5 != null && r3m != null) {
    const momentumShape = r5 > 0 && r3m > 0
      ? '단기·중기 흐름이 같은 상승 방향입니다'
      : r5 > 0 && r3m < 0
        ? '중기 하락 뒤 단기 반등이 나오는 구간입니다'
        : r5 < 0 && r3m > 0
          ? '중기 상승 추세 안에서 단기 되돌림이 진행 중입니다'
          : '단기·중기 모두 하락 압력이 이어지고 있습니다';
    const midNote = r1m != null ? ` · 1개월 ${signedText(r1m, 1, '%')}` : '';
    parts.push(`5일 ${signedText(r5, 1, '%')}${midNote} · 3개월 ${signedText(r3m, 1, '%')}로 ${momentumShape}.`);
  }

  if (daily.length >= 5 && periodCum != null) {
    parts.push(`최근 ${daily.length}거래일 중 ${upDays}일 상승·${downDays}일 하락(누적 ${signedText(periodCum, 1, '%')})했습니다.`);
  }

  const extras = [];
  if (sma200Slope != null) {
    const dir = Math.abs(sma200Slope) < 0.2 ? '보합' : sma200Slope > 0 ? '우상향' : '우하향';
    extras.push(`200일선 21일 기울기 ${signedText(sma200Slope, 1, '%')}(${dir})`);
  }
  if (rvol20 != null && rvol20 >= 1.5) extras.push(`거래량 20일 평균의 ${rvol20.toFixed(1)}배`);
  if (marginDeltaPp != null && priorMarginYears) {
    extras.push(`순이익률(${margin.toFixed(1)}%)은 과거 ${priorMarginYears}년 중앙값(${priorMargin.toFixed(1)}%) 대비 ${signedText(marginDeltaPp, 1, '%p')}`);
  }
  if (extras.length) parts.push(`${extras.join(', ')}.`);

  const available = roc.length > 0 || daily.length > 0 || ma.length > 0;
  return {
    available,
    basis: row.factorSessionDate || null,
    roc,
    daily,
    dailySummary: daily.length ? { count: daily.length, upDays, downDays, periodCum, minCum, maxCum } : null,
    ma,
    sma200Slope,
    rvol20,
    marginShift: marginDeltaPp != null ? { margin, priorMargin, priorMarginYears, deltaPp: marginDeltaPp } : null,
    reading: parts.join(' ')
  };
}

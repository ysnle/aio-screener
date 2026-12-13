// Completed-session and Yahoo-payload bar helpers, split from stock-chart.js so boot-time readers do not load
// the chart module just to trim a live bar. ADR-0003 S4: they normalise provider payloads, so they live in src/data.
// During the session Yahoo's last daily bar is still moving; it was analysed and
// labelled 종가. A bar dated today in the exchange's zone is kept only after the close (+20 minutes for the
// official print); the regular-session end comes from the payload when present (16:00 by default).
export function completedBars(bars, payload, nowMs = Date.now()) {
  if (!bars.length) return { bars, droppedLive: false };
  const tz = payload?.meta?.exchangeTimezoneName || 'America/New_York';
  const dayOf = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: tz });
  const today = dayOf(nowMs);
  // A bar dated after the exchange's today is not a session that has happened.
  const dated = bars[bars.length - 1].time > today ? bars.filter((bar) => !(bar.time > today)) : bars;
  const future = dated !== bars ? { droppedFuture: true } : {};
  if (!dated.length) return { bars: dated, droppedLive: false, ...future };
  const last = dated[dated.length - 1];
  if (last.time !== today) return { bars: dated, droppedLive: false, ...future };
  // The payload's regular-session end counts only when it is today's: a cached meta still holding yesterday's end
  // read as "closed" and kept the moving bar.
  const endMs = Number(payload?.meta?.currentTradingPeriod?.regular?.end) * 1000;
  const end = Number.isFinite(endMs) && endMs > 0 && dayOf(endMs) === today ? endMs : null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(nowMs)).map((p) => [p.type, p.value]));
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const closeMinutes = tz === 'Asia/Seoul' ? 15 * 60 + 30 : tz === 'America/New_York' ? 16 * 60 : null;
  const closed = end != null ? nowMs >= end + 20 * 60000 : closeMinutes != null && minutes >= closeMinutes + 20;
  return closed ? { bars: dated, droppedLive: false, ...future } : { bars: dated.slice(0, -1), droppedLive: true, ...future };
}

export function barsFromYahoo(payload) {
  if (!payload || !Array.isArray(payload.timestamps)) return [];
  const tz = payload.meta?.exchangeTimezoneName || 'America/New_York';
  const day = (ts) => new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: tz });
  // Yahoo can send the latest daily bar with its open, high and low but no close (seen after an early close) while the
  // quote of the same session carries the last regular price: that price is the bar's close. completedBars still
  // decides whether the session is over.
  const lastIndex = payload.timestamps.length - 1;
  const quote = Number(payload.meta?.regularMarketPrice), quoteAt = Number(payload.meta?.regularMarketTime);
  const quoteClose = quote > 0 && Number.isFinite(quoteAt) && day(quoteAt) === day(payload.timestamps[lastIndex]) ? quote : null;
  return payload.timestamps.map((ts, i) => {
    const bar = { time: day(ts), open: payload.opens?.[i], high: payload.highs?.[i], low: payload.lows?.[i], close: payload.closes?.[i] ?? (i === lastIndex ? quoteClose : null), volume: payload.volumes?.[i] };
    // The quote's price came later than the bar's high and low: the range widens to hold it, so a candle never closes
    // outside its own wick.
    if (bar.close === quoteClose && payload.closes?.[i] == null && bar.high > 0 && bar.low > 0) Object.assign(bar, { high: Math.max(bar.high, bar.close), low: Math.min(bar.low, bar.close) });
    return bar;
  }).filter((bar) => [bar.open, bar.high, bar.low, bar.close].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0));
}

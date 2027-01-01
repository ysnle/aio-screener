/** Match one prior-year period, tolerating 52/53-week fiscal years and missing reports. */
export function comparableQuarter<T extends {periodEnd:string}>(series:readonly T[], current:T) {
  const matches = series.filter(p => {
    const days = (Date.parse(current.periodEnd) - Date.parse(p.periodEnd)) / 86400000;
    return days >= 350 && days <= 380;
  });
  return matches.length === 1 ? matches[0] : undefined;
}

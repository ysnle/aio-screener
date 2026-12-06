// Two SEC plausibility bounds the boot-time screener provider reads; kept apart from sec-report.js so that module (and
// sec-earnings.js) load only with the screens and the chat that read a filing. sec-report.js re-exports both.

// F05: a net margin above 100% means the revenue concept is a subtotal (ESS customer-contract revenue 9.4M
// against 1.89B total revenues), not a business fact; the margin is withheld.
export const SEC_MARGIN_HOLD_ABOVE_PCT = 100;
// Reference market-cap plausibility: a share basis whose implied daily turnover falls outside this band is
// a scale, ADR-ratio or share-class error, not a company size.
export const SEC_REFERENCE_TURNOVER_BOUNDS = Object.freeze({ min: 0.0005, max: 0.2 });

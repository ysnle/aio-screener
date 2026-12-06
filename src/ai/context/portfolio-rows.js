// The redacted holdings line — ticker, sector, weight, return and the valuation basis — that the chat sends beside the
// holdings checks and the portfolio workbench prompts use (only after the session consent). The rows come from the
// data layer the 포트폴리오 screen renders from (data/selectors/portfolio-surface.js), so the line is complete whether or
// not the screen has rendered. Loaded with the chat (src/app/chat-globals.js), never at boot.
import { readPortfolioSurface, portfolioAiRows } from '../../data/selectors/portfolio-surface.js';

const signedPct = (value) => `${value >= 0 ? '+' : ''}${value}%`;

export function portfolioRowsLine(root = globalThis, { now = Date.now() } = {}) {
  const positions = typeof root.getPortfolioData === 'function' ? root.getPortfolioData() || [] : [];
  let snap = null;
  try {
    const { surface } = readPortfolioSurface({ root, now });
    if (surface?.readState === 'ready') snap = portfolioAiRows(root, surface);
  } catch (_) { snap = null; }
  const rows = snap?.available && snap.rows.length ? snap.rows
    : typeof root.AIO?.redactPortfolioForAI === 'function' ? root.AIO.redactPortfolioForAI(positions) : positions.map((p) => ({ ticker: p.ticker }));
  const line = rows.map((p) => {
    const facts = [p.sector && p.sector !== 'unknown' ? p.sector : null, p.allocationPct != null ? `비중 ${p.allocationPct}%` : null, p.returnPct != null ? `수익률 ${signedPct(p.returnPct)}` : null].filter(Boolean);
    return p.ticker + (facts.length ? `(${facts.join(', ')})` : '');
  }).join(', ');
  if (!snap?.available || !snap.rows.length) return line;
  const cash = snap.cashPct != null ? `, 현금 ${snap.cashPct}%${snap.cashCurrencies?.length ? `(${snap.cashCurrencies.join('·')}${snap.cashBasis ? `, ${snap.cashBasis} 환산` : ''})` : ''}` : '';
  return `${line} [기준 통화 ${snap.baseCurrency || (snap.valuationCurrency ? `미선언(종목 상장 통화 ${snap.valuationCurrency}로 계산)` : '미선언')}, 평가 기준일 ${snap.asOf || '미확인'}, 비중은 현금 포함 총자산 대비${cash}]`;
}

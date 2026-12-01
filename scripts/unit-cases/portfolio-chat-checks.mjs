// v60.79: the chat's holdings facts are the 포트폴리오 screen's own checks. Over generated portfolios (weights exactly on the
// 10/25% tier lines, one currency or a USD/KRW mix, one sector or several, an S&P 500 tracker, a mix without a rate, empty),
// every check line carries exactly the state word and figure derivePortfolioChecks returns, the 실질 분산 line the
// criterion portfolioSpread returns, and the top-3 line the exposure panel's model; without consent nothing is sent. A
// formatter that recomputes the single-holding tier with >= (the 25% line read as over it) must fail the property.
import { forAll, gen, report } from '../lib/property.mjs';
import { derivePortfolioSurface } from '../../src/domain/portfolio/surface.js';
import { derivePortfolioChecks, checkLookups, checksHoldText, CHECK_STATE_WORD } from '../../src/domain/portfolio/checks.js';
import { portfolioSpread, criterionStateWord } from '../../src/domain/portfolio/spread.js';
import { baseValueRows, deriveExposurePanel, exposurePanelInput } from '../../src/domain/portfolio/exposure-panel.js';
import { portfolioRowsForAI } from '../../src/domain/portfolio/portfolio-read.js';
import { portfolioCheckLines, portfolioCheckModel, portfolioCheckBlock, PORTFOLIO_CHECK_MAX_CHARS } from '../../src/ai/context/portfolio-check-lines.js';
import { personalTurn } from '../../src/ai/context/personal-turn.js';
import { portfolioRowsLine } from '../../src/ai/context/portfolio-rows.js';

const NOW = Date.parse('2026-11-30T00:00:00Z');
const US = [['AAPL', 'Technology'], ['MSFT', 'Technology'], ['NVDA', 'Technology'], ['JPM', 'Financial Services'], ['XOM', 'Energy'], ['KO', 'Consumer Defensive'], ['LLY', 'Healthcare'], ['AMZN', 'Consumer Cyclical'], ['CAT', 'Industrials'], ['NEE', 'Utilities']];
const KR = [['005930.KS', 'Technology'], ['000660.KS', 'Technology'], ['035720.KQ', 'Communication Services']];
const SCREENER = [...US, ...KR].map(([sym, sector]) => ({ sym, sector, index: 'SP500' })).concat([{ sym: 'SPY', sector: 'ETF', index: 'ETF' }]);
const SP500 = { asOf: '2026-11-28', rows: [{ sym: 'NVDA', weight: 7, sector: 'Technology' }, { sym: 'MSFT', weight: 6, sector: 'Technology' }, { sym: 'AAPL', weight: 6, sector: 'Technology' }, { sym: 'JPM', weight: 1.5, sector: 'Financials' }, { sym: 'ZZZ', weight: 79.5, sector: 'Industrials' }] };
// Weight sets that sit exactly on the holding tiers (10, 15, 25) and the sector line (40).
const EXACT = [[25, 25, 25, 25], [25, 15, 10, 50], [25, 75], [40, 25, 15, 10, 10], [15, 15, 15, 15, 15, 25], [10, 10, 10, 10, 10, 10, 10, 10, 10, 10]];

const portfolio = (r, size = 1) => {
  const kind = r.pick(['exact', 'exact', 'mixed', 'oneSector', 'spread', 'tracker', 'noRate', 'empty']);
  const fx = { rate: Math.round((900 + r.next() * 700) * 100) / 100, date: '2026-11-27', prevRate: null, label: 'USD/KRW 11/27 종가 기준' };
  const k = r.int(1, 50);
  if (kind === 'empty') return { kind, base: 'USD', fx, positions: [], sp500: null };
  if (kind === 'exact') return { kind, base: 'USD', fx, sp500: null, positions: r.pick(EXACT).map((w, i) => ({ symbol: US[i][0], sector: US[i][1], shares: w * k, price: 1 })) };
  if (kind === 'oneSector') return { kind, base: 'USD', fx, sp500: null, positions: US.filter(([, s]) => s === 'Technology').map(([symbol, sector]) => ({ symbol, sector, shares: r.int(1, 300), price: r.int(5, 900) })) };
  const n = 2 + r.int(0, Math.round(5 * size));
  const pool = kind === 'spread' ? US : [...US.slice(0, 4), ...KR];
  const positions = pool.slice(0, n).map(([symbol, sector]) => ({ symbol, sector, shares: r.int(1, 300), price: /\.(KS|KQ)$/.test(symbol) ? r.int(10, 9000) * 100 : r.int(5, 900) }));
  if (kind === 'tracker') positions.push({ symbol: 'SPY', sector: 'ETF', shares: r.int(1, 300), price: 600 });
  if (kind === 'noRate') return { kind, base: null, fx: null, sp500: null, positions: [...positions.filter((p) => !/\.K/.test(p.symbol)).slice(0, 2), { symbol: '005930.KS', sector: 'Technology', shares: 10, price: 70000 }] };
  return { kind, base: r.pick(['USD', 'KRW']), fx, positions, sp500: kind === 'tracker' && r.next() < 0.7 ? SP500 : null };
};

function screen(p, { consented = true } = {}) {
  const state = { readState: 'ready', baseCurrency: p.base, cashKnown: true, holdings: p.positions.map((x) => ({ ...x })), cashBalances: [] };
  const surface = derivePortfolioSurface({ state, now: NOW, cashFx: p.fx });
  const root = {
    SCREENER_DB: SCREENER, _aioGetCanonicalScreenerRows: () => SCREENER,
    getPortfolioData: () => p.positions.map((x) => ({ ticker: x.symbol })),
    _aioPortfolioAiRows: () => portfolioRowsForAI(surface, {}),
    _aioPortfolioScreenFacts: () => ({ surface, sp500: p.sp500, read: null }),
    AIO: { hasPortfolioAIConsent: () => consented, portfolioRowsLine: (r) => portfolioRowsLine(r) }
  };
  return { surface, root };
}

// The state words and figures the screen's own functions return, computed here apart from the chat module.
function expected(p) {
  const { surface, root } = screen(p);
  const checks = derivePortfolioChecks({ surface, ...checkLookups(SCREENER, () => null) });
  const spread = portfolioSpread({ surface, sp500: p.sp500, checks });
  const input = exposurePanelInput({ surface, base: baseValueRows(surface, root.getPortfolioData()), screenerRows: SCREENER });
  const exposure = !input.blocked && input.total > 0 ? deriveExposurePanel({ rows: input.rows, total: input.total, posSum: input.posSum }) : null;
  return { surface, root, checks, spread, exposure };
}

const linesMatchScreen = (format) => (p) => {
  const want = expected(p);
  const lines = format(portfolioCheckModel(want.root));
  const text = lines.join('\n');
  if (/undefined|NaN|Infinity|null/.test(text)) return `prints a missing value: ${text.slice(0, 200)}`;
  if (want.checks.status !== 'current') {
    const hold = checksHoldText(want.checks, want.surface);
    return (lines.length === 1 && lines[0].startsWith('- 점검 보류: ') && (!hold || lines[0].includes(hold))) || `held checks printed as ${JSON.stringify(lines)}`;
  }
  for (const check of want.checks.checks) {
    const line = lines.find((item) => item.startsWith(`- ${check.label}: `));
    if (!line) return `no line for ${check.label}`;
    const word = CHECK_STATE_WORD[check.status];
    const head = `- ${check.label}: ${word}`;
    if (!(line === head || line.startsWith(`${head} · `) || line.startsWith(`${head}. `))) return `${check.label} state "${line.slice(0, 60)}" want ${word}`;
    if (check.value !== word && !line.startsWith(`${head} · ${check.value}`)) return `${check.label} figure "${line.slice(0, 80)}" want ${check.value}`;
  }
  const spreadLine = lines.find((item) => item.startsWith('- 실질 분산: '));
  if (!spreadLine?.startsWith(`- 실질 분산: ${criterionStateWord(want.spread.ok, want.spread.held)} · ${want.spread.value}`)) return `spread "${spreadLine}" want ${criterionStateWord(want.spread.ok, want.spread.held)} ${want.spread.value}`;
  const top3 = lines.find((item) => item.startsWith('- 상위 3종목 집중: '));
  const top3Want = want.exposure.top3Over ? want.exposure.warnings.find((w) => w.startsWith('상위 3종목')) : `${Math.round(want.exposure.top3 * 100)}%`;
  if (!top3?.includes(top3Want)) return `top-3 "${top3}" want ${top3Want}`;
  const look = lines.find((item) => item.startsWith('- ETF 속 겹침: '));
  if (p.kind === 'tracker' && !look) return 'a tracker book says nothing about the look-through';
  if (p.kind === 'tracker' && !p.sp500 && !look.includes('자료가 아직 없어')) return `look-through not loaded is not said: ${look}`;
  return true;
};

// The defect class: a formatter that reads the tier itself, with >=, instead of the screen's status.
const brokenTier = (model) => portfolioCheckLines(model).map((line) => {
  if (!line.startsWith('- 한 종목 쏠림: ') || model?.checks?.status !== 'current') return line;
  const pct = model.checks.breakdowns.holdings[0].pct;
  const word = pct >= 25 ? '주의' : pct >= 10 ? '참고' : '양호';
  return line.replace(/^- 한 종목 쏠림: [^ ·.]+/, `- 한 종목 쏠림: ${word}`);
});

const consentOnly = (p) => {
  const symbols = p.positions.map((x) => x.symbol);
  const off = personalTurn({ root: screen(p, { consented: false }).root, query: '내 포트폴리오에서 위험한 데 어디야?', wrap: (kind, text) => `[${kind}] ${text}` });
  if (off.data || off.prompt.includes('[PORTFOLIO_CHECKS]') || symbols.some((symbol) => off.prompt.includes(symbol))) return `sent without consent: ${off.prompt.slice(0, 160)}`;
  const on = personalTurn({ root: screen(p).root, query: '내 포트폴리오에서 위험한 데 어디야?', wrap: (kind, text) => `[${kind}] ${text}` });
  const sent = on.prompt.includes('[PORTFOLIO_CHECKS]');
  if (sent !== symbols.length > 0) return `checks block ${sent ? 'sent' : 'missing'} with ${symbols.length} holdings`;
  if (!symbols.length && !on.prompt.includes('포트폴리오 화면에 보유 종목을 넣으면')) return 'the no-holdings note does not point to 포트폴리오';
  return portfolioCheckBlock(screen(p).root).length <= PORTFOLIO_CHECK_MAX_CHARS || 'block over its cap';
};

export default async function run({ fail }) {
  const results = [
    forAll('chat check lines carry the screen functions\' state words and figures', portfolio, linesMatchScreen(portfolioCheckLines), { runs: 300 }),
    forAll('holdings facts go only with consent; the empty note names the checks', portfolio, consentOnly, { runs: 200 })
  ];
  if (!forAll('[variant tier recomputed with >=]', portfolio, linesMatchScreen(brokenTier), { runs: 300 })) results.push('variant brokenTier (tier recomputed with >=) not caught');
  // A reader with holdings whose 포트폴리오 screen has not computed yet is told so, not given the rows alone as checks.
  const bare = screen({ positions: [{ symbol: 'NVDA', sector: 'Technology', shares: 1, price: 100 }], base: 'USD', fx: null }).root;
  delete bare._aioPortfolioScreenFacts;
  if (portfolioCheckModel(bare) !== null || !portfolioCheckBlock(bare).includes('포트폴리오 화면이 아직 계산되지 않아')) results.push('v60.79 a missing screen computation is not said');
  report(fail, results);
}

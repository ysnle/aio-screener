// The 포트폴리오 screen's own checks of the reader's holdings, as chat fact lines. Every state word and figure comes from
// the function the screen calls with the screen's inputs (점검 card: derivePortfolioChecks; 점검 기준 실질 분산 and the ETF
// look-through card: portfolioSpread; 익스포저·집중도 panel: deriveExposurePanel; 내 포트폴리오와 시장: buildPortfolioRead
// over portfolioReadInput), so a holdings answer cannot contradict the card beside it. The surface and the read's input
// come from the data layer the screen renders from (data/selectors/portfolio-surface.js), so the checks do not wait for
// the screen to render. This file only formats.
import { derivePortfolioChecks, checkLookups, checksHoldText, CHECK_STATE_WORD } from '../../domain/portfolio/checks.js';
import { baseValueRows, deriveExposurePanel, exposurePanelInput } from '../../domain/portfolio/exposure-panel.js';
import { portfolioSpread, criterionStateWord } from '../../domain/portfolio/spread.js';
import { lookThroughSentence, SP500_TRACKERS } from '../../domain/portfolio/look-through.js';
import { buildPortfolioRead, portfolioSectorLabel } from '../../domain/portfolio/portfolio-read.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { readPortfolioSurface, portfolioReadInput, loadedSp500Weights, loadSp500Weights } from '../../data/selectors/portfolio-surface.js';

export const PORTFOLIO_CHECK_MAX_CHARS = 2400;
// Checks whose detail is a fixed reference sentence: the value carries the reading.
const VALUE_ONLY = new Set(['region', 'asset-type', 'fees']);
const NOT_SENT = '평균 상관·시장 민감도(베타)·채권 완충·시나리오 노출은 보내지 않았고, 종목별 50·200일선 거리는 화면에도 없다.';

/** What the product checks once holdings are entered, in one line (the no-holdings note names it). */
export const PORTFOLIO_CHECK_OFFER = '한 종목·한 통화·섹터 쏠림, 상위 3종목 집중, 실질 종목 수, ETF 속 겹침(S&P 500 추적 ETF), 현금 비중, 보유 종목 추세와 지금 시장 상태의 연결';

const checkLine = (check) => {
  const word = CHECK_STATE_WORD[check.status] || CHECK_STATE_WORD.info;
  const head = `- ${check.label}: ${word}${check.value === word ? '' : ` · ${check.value}`}`;
  if (VALUE_ONLY.has(check.id)) return head;
  return `${head}. ${String(check.detail || '').replace(/\.$/, '')}. (${check.basis})`;
};

/**
 * Pure formatter over the screen functions' results.
 * @param {{ checks: object|null, surface?: object|null, spread?: object|null, exposure?: {model:object, input:object}|null, read?: object|null, sp500Loaded?: boolean }} model
 */
export function portfolioCheckLines({ checks = null, surface = null, spread = null, exposure = null, read = null, sp500Loaded = false } = {}) {
  const lines = [];
  if (!checks || checks.status !== 'current') {
    const hold = checksHoldText(checks, surface);
    lines.push(`- 점검 보류: ${hold || (checks?.reason === 'no-valued-holdings' ? '가격을 받은 보유 종목이 없어 점검을 계산하지 않았다.' : '평가액이 있는 보유 종목이 없어 점검을 계산하지 않았다.')}`);
    return lines;
  }
  lines.push(`- 비중 기준: 투자금(현금 제외)${checks.currency ? ` ${checks.currency}` : ''}${checks.excluded ? `, 평가액이 없는 ${checks.excluded}종목 제외` : ''}`);
  lines.push(...checks.checks.map(checkLine));
  if (exposure?.model) {
    const { model, input } = exposure;
    const top3 = model.warnings.find((text) => text.startsWith('상위 3종목'));
    lines.push(`- 상위 3종목 집중: ${top3 || `${Math.round(model.top3 * 100)}%(점검선 ${RULES.portfolio.top3Over}% 이하)`}, ${input.basisNote}`);
  }
  if (spread?.available) {
    lines.push(`- 실질 분산: ${criterionStateWord(spread.ok, spread.held)} · ${spread.value}. (기준: ${spread.basis})`);
    const tracked = (surface?.rows || []).some((row) => SP500_TRACKERS.includes(String(row?.symbol || '').toUpperCase()));
    if (spread.lookThrough) lines.push(`- ETF 속 겹침: ${lookThroughSentence(spread.lookThrough)}`);
    else if (tracked && !sp500Loaded) lines.push('- ETF 속 겹침: S&P 500 구성 비중 자료가 아직 없어 계산하지 않았다.');
    else if (!tracked) lines.push('- ETF 속 겹침: 펼칠 S&P 500 추적 ETF(SPY·VOO·IVV·SPLG)를 보유하지 않았다.');
  }
  if (read?.available) {
    if (read.headline) lines.push(`- 시장과 연결(화면 머리말): ${read.headline}`);
    for (const id of ['trend', 'market']) {
      const point = read.points.find((item) => item.id === id);
      if (point) lines.push(`- ${point.title}: ${point.text}`);
    }
  } else if (read?.reason) lines.push(`- 시장과 연결: ${read.reason}`);
  else if (!read) lines.push('- 시장과 연결: 이번 세션에서 계산되지 않았다.');
  lines.push(`- 보내지 않은 것: ${NOT_SENT}`);
  return lines;
}

/** Keeps the block under `max` characters, dropping the market lines before any check line. */
function capLines(lines, max) {
  const out = lines.slice();
  const droppable = (line) => line.startsWith('- 보유 종목 추세') || line.startsWith('- 시장 환경') || line.startsWith('- 시장과 연결');
  while (out.join('\n').length > max) {
    const index = out.findLastIndex(droppable);
    if (index < 0) break;
    out.splice(index, 1);
  }
  const text = out.join('\n');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * The stored holdings valued by the data layer the screen renders from (readPortfolioSurface), then the same functions
 * the screen calls — so the checks exist whether or not the 포트폴리오 screen has rendered in this session.
 * Null only when the holdings themselves are not readable (the portfolio slice is not ready: locked, loading, failed).
 */
export function portfolioCheckModel(root = globalThis, { now = Date.now(), sp500 = loadedSp500Weights() } = {}) {
  let read = null;
  try { read = readPortfolioSurface({ root, now }); } catch (_) { read = null; }
  const surface = read?.surface || null;
  if (!surface || surface.readState !== 'ready') return null;
  const checks = derivePortfolioChecks({ surface, ...checkLookups(root?.SCREENER_DB, (symbol) => root?._aioOnDemandSymbol?.(symbol)) });
  const spread = portfolioSpread({ surface, sp500, checks });
  let exposure = null;
  try {
    const positions = typeof root?.getPortfolioData === 'function' ? root.getPortfolioData() || [] : [];
    const screenerRows = typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() || [] : [];
    const input = exposurePanelInput({ surface, base: baseValueRows(surface, positions), screenerRows });
    if (!input.blocked && input.total > 0) exposure = { input, model: deriveExposurePanel({ rows: input.rows, total: input.total, posSum: input.posSum, sectorLabel: portfolioSectorLabel }) };
  } catch (_) { exposure = null; }
  let marketRead = null;
  try { marketRead = buildPortfolioRead(portfolioReadInput({ root, surface, onDemandRows: read.onDemandRows })); } catch (_) { marketRead = null; }
  return { checks, surface, spread, exposure, read: marketRead, sp500Loaded: !!sp500 };
}

/**
 * What the checks need that the page loads only on demand: the S&P 500 weights, for a book holding an index tracker.
 * The chat awaits it before a turn (src/app/chat-globals.js loadChatInputs), through the loader the screen uses.
 */
export function loadPortfolioCheckInputs(root = globalThis) {
  if (root?.AIO?.hasPortfolioAIConsent?.() !== true) return Promise.resolve(null); // the checks go only with consent
  let positions = [];
  try { positions = typeof root?.getPortfolioData === 'function' ? root.getPortfolioData() || [] : []; } catch (_) { positions = []; }
  const tracked = positions.some((row) => SP500_TRACKERS.includes(String(row?.ticker || row?.symbol || '').toUpperCase()));
  return tracked ? loadSp500Weights(root) : Promise.resolve(null);
}

/** The holdings-check block for a consented reader with holdings. */
export function portfolioCheckBlock(root = globalThis, { max = PORTFOLIO_CHECK_MAX_CHARS, ...inputs } = {}) {
  const model = portfolioCheckModel(root, inputs);
  const head = '포트폴리오 점검(포트폴리오 화면과 같은 계산 — 상태어·숫자를 바꾸거나 새 판정을 만들지 말 것):';
  if (!model) return `${head}\n- 저장된 보유 종목을 아직 읽지 못해(잠김·불러오는 중) 점검·집중도·시장 연결 결과가 없다. 위험한 곳을 물으면 위 보유 목록만으로 판정하지 말고, 포트폴리오 잠금을 풀거나 불러온 뒤 같은 점검으로 답할 수 있다고 알린다.`;
  return `${head}\n${capLines(portfolioCheckLines(model), max - head.length - 1)}`;
}

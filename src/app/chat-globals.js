// v59.48 (boot budget): the chat-only window.AIO helpers that src/ui/chat/panel.js reads — the question-selected market facts
// (market-content.js, with the chart-scenario, company-analysis and custom-condition readers it pulls in), the answer
// shape (answer-modes.js) and the answer principles (answer-principles.js). No boot caller reads them, so they left
// compatibility-globals.js: the panel module imports this file and installs it before it defines anything, and
// src/app/chat-loader.js replays queued panel calls (and resolves AIO.loadChat, which the T-tests wait on) after that.
// The screener query engine joins them; it reads the page's rows and quotes itself (screenerInput), the factor
// date through AIO.screenerFactorAsOf in compatibility-globals.js beside the screener state.
import { buildMarketContentContext, buildQuestionDomainContext } from '../ai/context/market-content.js';
import { buildScreenerAiContext, runScreen, screenerInput } from '../ai/context/screener-query.js';
import { chooseAnswerMode, answerModeGuide } from '../ai/response/answer-modes.js';
import { buildAnswerPrinciples, describeAnswerVisuals, promptWithoutWebSearch } from '../ai/response/answer-principles.js';
import { CHAT_REFERENCE_BUDGET } from '../ai/context/reference-budget.js'; // 2026-11-02 chat context budget
import { buildChatMacroLines, kstStamp } from '../ai/context/chat-macro-lines.js';
import * as macroReleaseEvidence from '../ai/context/macro-release-evidence.js';
import * as closeBasisEvidence from '../ai/context/close-basis-evidence.js';
import { AI_WORKER_CONTRACT } from '../domain/ai/worker-contract.js'; // S5: model id, body limit, header names
import { recordAnswerQuality, summariseAnswerQuality } from '../ai/telemetry/answer-quality-log.js';
import { answerReferenceText } from '../ai/response/publication.js';
import { earlierTurnsPromptBlock, relatedEarlierTurns, turnEntities } from '../ai/session/earlier-turns.js';
import { addNotes, loadNotes, notesPromptBlock } from '../ai/session/reader-notes.js';
import { chatToolKit } from '../ai/tools/loop.js';
import { toolsPromptWithoutSearch } from '../ai/tools/registry.js';
import { createChatRunKit } from '../ui/components/chat-run-status.js';
import { includeNote, keptExclusion, personalGate, personalTurn, PERSONAL_CONSENT_CARD } from '../ai/context/personal-turn.js';
import { loadPortfolioCheckInputs } from '../ai/context/portfolio-check-lines.js';
import { portfolioRowsLine } from '../ai/context/portfolio-rows.js';
import { readWatchlistSymbols } from '../data/watchlist-store.js';
import { paintIncludeNote, showConsentChoices } from '../ui/components/chat-consent-choices.js';
import { registerActions } from '../ui/actions/registry.js';
import { companyMatcher } from '../domain/briefing/news-picks.js';
import { decideQuoteBasis, quoteBasisLine } from '../ai/time/quote-basis.js'; // close vs intraday price basis
import { composeLeanPrompt } from '../ai/prompt/lean-prompt.js'; // the system prompt of a turn that offers the tools
import { marketFlowFor } from '../ai/context/market-flow.js';
import { loadWeekInputs, symbolEventLines } from '../ai/context/week-schedule.js';
import { refreshSharedArtifact } from '../data/shared-artifacts.js';
import { SCENARIO_STATE } from '../data/artifact-registry.js';
import { requestConsensusEstimates } from '../data/consensus-estimates.js';
import { investigationContext } from '../ai/context/investigation-context.js';
import { marketReadingContext } from '../ai/context/daily-readings.js';
import { questionFrame } from '../ai/prompt/question-frame.js';
import { shapeVisuals } from '../domain/ai/answer-shapes.js';
import { selectNativeSearch, attachNativeSearch, hasInternalCurrentEvidence, searchOutcome, searchMustRun, nativeSearchOptions } from '../ai/research/native-search.js';
import { answerChromeModel } from '../ui/chat/answer-chrome.js';
import { symbolLabel } from '../ai/tools/symbol.js';
import { installChatContracts } from '../ai/response/chat-contracts.js';
import { installChatHistoryPolicy } from './chat-history-policy.js';
import { formatSecResearchEvidence } from '../ai/context/sec-fundamentals.js';
import { chooseAnswerVisuals } from '../ai/response/answer-visual-choice.js';
import { buildChatPolicyLines } from '../ai/context/policy-lines.js';
import { resolveChatTickers } from '../ai/entity/chat-tickers.js';
import { boundThread } from '../ai/session/chat-sessions.js';

/** The 흐름 block (market-flow.js): the opening read, the week's confirmations and Korea's links, grouped, from what the page holds. */
function marketOpeningContext(root, now) {
  try { return marketFlowFor(root, { now }).text; } catch (_) { return ''; }
}

/** The named companies' own dated events (week-schedule.js), beside the rows that already carry those symbols. */
function tickerEventContext(root, tickers, now) {
  try {
    const lines = symbolEventLines(root, tickers, { nowMs: now });
    return lines.length ? `질문 종목의 다가오는 일정:\n${lines.join('\n')}` : '';
  } catch (_) { return ''; }
}

export function installChatGlobals(root = globalThis) {
  root.AIO = root.AIO || {};
  Object.assign(root.AIO, { buildMarketContentContext, buildQuestionDomainContext, chooseAnswerMode, answerModeGuide, buildAnswerPrinciples, describeAnswerVisuals, promptWithoutWebSearch, chatReferenceBudget: CHAT_REFERENCE_BUDGET, buildChatMacroLines, closeBasisEvidence, macroReleaseEvidence, aiWorkerContract: AI_WORKER_CONTRACT });
  // The answer-quality log: the response pipeline records each finished answer; the operator reads the summary from the console.
  const storage = () => { try { return root.localStorage || null; } catch (_) { return null; } };
  // The native web-search decisions the panel reads (moved off the boot set from compatibility-globals.js).
  Object.assign(root.AIO, { selectNativeSearch, attachNativeSearch, hasInternalCurrentEvidence, searchOutcome, searchMustRun, nativeSearchOptions }); // searchOutcome: the answer's status line and 웹검색 badge
  // Also moved off the boot set: the SEC fact lines (the fundamentals tool), the answer figure choice (the panel), the
  // policy lines (chat-macro-lines.js) and the ticker resolver (the panel and js/aio-ui.js model choice, a chat-send step).
  Object.assign(root.AIO, { formatSecResearchEvidence, chooseAnswerVisuals, buildChatPolicyLines, resolveChatTickers, boundThread }); // boundThread: the open conversation's bound
  root.AIO.recordAnswerQuality = (entry) => recordAnswerQuality(storage(), entry);
  root.AIO.answerQualitySummary = (options) => summariseAnswerQuality(storage(), options);
  root.AIO.answerReferenceText = answerReferenceText; // the injected data an answer's figures are checked against
  // The chat-only contracts (failure shape, quote evidence row, request records, retrieval, untrusted block, history
  // policy, action permission) install before anything in the panel runs.
  installChatContracts(root);
  installChatHistoryPolicy(root);
  // The chat's quote evidence (src/ai/response/quote-evidence.js buildAIQuoteEvidenceRow) reads its price basis here;
  // without it a quote is never usable.
  root.AIO.decideQuoteBasis = decideQuoteBasis;
  root.AIO.quoteBasisLine = quoteBasisLine;
  // Holdings and watchlist questions (personal-turn.js); the watchlist is read here, the consent buttons are drawn by the UI.
  // The holdings line is read by personal-turn.js and by the workbench prompt (js/aio-workspace.js), whose chips exist
  // only once the panel has loaded (src/ui/components/chat-sessions.js installs after it).
  // The question decides the scope; the watchlist goes only with a scope that includes it, and is never logged.
  const watchlist = () => { try { return readWatchlistSymbols(root.localStorage); } catch (_) { return []; } };
  const gateOf = (turn) => personalGate({ ...turn, watchlist: watchlist() });
  // The line above the input naming what the typed question's answer will include. Its button leaves that data out of
  // (or back into) this question through the panel's withoutHoldings choice (root._aioHoldingsDeclinedFor), which
  // the question's retry keeps (keptExclusion).
  const typed = () => String(root.document?.getElementById('ai-panel-inp')?.value || '').trim();
  const paintChatIncludeNote = () => {
    const query = typed(), ctxId = root._aiCurrentCtx;
    paintIncludeNote(root.document, includeNote(query && ctxId ? gateOf({ root, query, ctxId, withoutHoldings: root._aioHoldingsDeclinedFor === query }) : null), '_aioChatIncludeToggle');
  };
  registerActions({ _aioChatIncludeToggle: () => {
    const query = typed();
    if (!query) return;
    root._aioHoldingsDeclinedFor = root._aioHoldingsDeclinedFor === query ? null : query;
    paintChatIncludeNote();
  } }, root);
  Object.assign(root.AIO, { portfolioRowsLine, personalGate: gateOf, personalTurn: (turn) => personalTurn({ ...turn, watchlist: watchlist() }), personalConsentCard: PERSONAL_CONSENT_CARD,
    showHoldingsConsentChoices: (card = PERSONAL_CONSENT_CARD) => showConsentChoices(root.document, card, '_aioHoldingsConsentAnswer'),
    paintChatIncludeNote, keptExclusion });
  // The opening read the 오늘 and 시장 상태 faces lead with, and the day's investigation 오늘 shows, join the screen basis,
  // so the chat tells the same story.
  // A named company's hearings, next report and last report brief join too. Their artifacts load when a question is
  // sent, not with the chat module: the module loads after boot on every screen, and three fetches there cost each
  // visit and hid the 포트폴리오 screen's own market-day request. A slow load never holds the answer past 2.5 s.
  let weekInputs = null;
  // The theme stages and the consensus rows join them: the trend tool's 연결 block (stock-connections.js) reads them and
  // downloads nothing itself.
  // The holdings checks' S&P 500 weights (a consented book with an index tracker) load through the screen's own loader.
  root.AIO.loadChatInputs = () => Promise.race([Promise.all([weekInputs ||= Promise.all([loadWeekInputs(root), refreshSharedArtifact(root, SCENARIO_STATE), requestConsensusEstimates(root)]).catch(() => null),
    loadPortfolioCheckInputs(root).catch(() => null)]),
  new Promise((resolve) => setTimeout(resolve, 2500))]);
  // The day's verified market reading joins them too (daily-readings.js): what the app wrote about today reaches the chat on every refresh.
  // A turn that carries its question gets the question reading after the rows (questionFrameBlock below).
  root.AIO.composeLeanPrompt = (turn) => {
    // The opening (its headline indexes first) leads: the close rows after it also list instruments no screen heads with.
    const lean = composeLeanPrompt({ ...turn, root, screenBasis: [marketOpeningContext(root, turn?.now ?? Date.now()), turn?.screenBasis, marketReadingContext(root, { now: turn?.now ?? Date.now() }), investigationContext(root),
      tickerEventContext(root, turn?.tickers, turn?.now ?? Date.now())].filter(Boolean).join('\n') });
    return turn?.query ? { ...lean, prompt: lean.prompt + root.AIO.questionFrameBlock(turn) } : lean;
  };
  // What the app read in the question (question-frame.js): its subjects by kind, its period as dates, what it asks and
  // which data answers each part. The subjects of this turn are kept on the conversation state for the next one.
  root.AIO.questionFrameBlock = ({ query = '', plan = null, tickers = [], state = null, now = Date.now() } = {}) => {
    const frame = questionFrame({ query, plan, tickers, prior: Array.isArray(state?._lastChatSubjects) ? state._lastChatSubjects : [], label: (symbol) => symbolLabel(root, symbol), now });
    const subjects = frame.subjects.length ? frame.subjects : frame.carried;
    if (state && subjects.length) state._lastChatSubjects = subjects.slice();
    // The turn's reading stays on the state for the app-drawn parts around the answer (src/ui/chat/answer-chrome.js).
    if (state) state._turnFrame = frame;
    return frame.text;
  };
  root.AIO.shapeVisuals = shapeVisuals; // the one app figure an answer shape allows (answer-shapes.js)
  // The app-drawn parts around an answer (읽기 줄, 화면 연결, 이어서 물을 것) from the turn's question frame.
  root.AIO.answerChromeModel = ({ frame = null, query = '' } = {}) => answerChromeModel(root, { frame, query, label: (symbol) => symbolLabel(root, symbol) });
  root.AIO.chatTools = chatToolKit(root); // the data tools the model may call (src/ai/tools/), run by callSharedAi
  root.AIO.promptWithoutWebSearch = (prompt) => toolsPromptWithoutSearch(promptWithoutWebSearch(prompt)); // a retry runs without search
  // The waiting line of a running answer; its question is kept in this tab's sessionStorage until the answer arrives, so
  // a reload during the wait offers it again once the panel loads.
  root.AIO.chatRun = createChatRunKit(root, root.document, { storage: () => { try { return root.sessionStorage || null; } catch (_) { return null; } } });
  try { root.AIO.chatRun.showPendingCard(); } catch (_) { /* the panel works without the card */ }
  // Reader memory on this device: the ids a question is about, and earlier saved conversations about the same ids. The
  // saved conversations come from the panel's session api (src/ui/components/chat-sessions.js), which returns none
  // without the conversation-saving consent; the open conversation is already in the model context.
  root.AIO.chatTurnEntities = ({ tickers = [], themeId = null } = {}) => turnEntities([...(Array.isArray(tickers) ? tickers : []), ...(themeId ? [`THEME:${themeId}`] : [])]);
  root.AIO.relatedEarlierTurnsBlock = ({ entities = [], now = Date.now() } = {}) => {
    const sessions = root.__aioChatSessions;
    return sessions?.saved ? earlierTurnsPromptBlock(relatedEarlierTurns(sessions.saved(), { entities, excludeSessionId: sessions.sessionId || null, now })) : '';
  };
  // What the reader told the assistant (an answer plan's `remember`), under the same consent. The returned line is shown
  // once under the answer, so nothing is remembered silently.
  const consented = () => root.__aioChatSessions?.consented?.() === true;
  root.AIO.readerNotesBlock = () => (consented() ? notesPromptBlock(loadNotes(storage())) : '');
  root.AIO.rememberReaderNotes = (notes, { now = Date.now() } = {}) => {
    const added = addNotes(storage(), notes, { consented: consented(), now });
    return Array.isArray(added) && added.length ? `기억해 둡니다: ${added.map((text) => `"${text}"`).join(', ')}. 답변 맞춤에서 보거나 지울 수 있습니다.` : '';
  };
  root._aioCompanyMatcher = (symbol, name, aliases) => companyMatcher(symbol, name, { aliases }); // the chat's stock-news filter reads headlines by the news issuer rule
  root._aioKstStamp = kstStamp; // the chat's and the workspace prompt's assembly time, in KST on any device
  // One screener engine (src/ai/context/screener-query.js) for the screen tool, the broad comparison sample and the
  // T-tests (_aioRunScreen takes the tool's structured spec).
  root._aioRunScreen = (spec) => runScreen(spec, screenerInput(root));
  root._aioBuildScreenerAiContext = (query, messages, logger) => buildScreenerAiContext(query, messages, { ...screenerInput(root), logger });
  return root.AIO;
}

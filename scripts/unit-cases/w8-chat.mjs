// v61.02 review batch, stream w8-chat: the AI panel's conversation across screens (B-01), one search fact for the badge and
// the status line (B-02), the answer in the face's units (B-03) and the phone panel (C-21).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const panelSource = read('src/ui/chat/panel.js');
  const cut = (from, to) => { const a = panelSource.indexOf(from), b = panelSource.indexOf(to, a); if (a < 0 || b <= a) { fail(`v61.02 w8-chat: ${from} is found in src/ui/chat/panel.js`); return ''; } return panelSource.slice(a, b); };

  // B-01: the panel's real request lifecycle and context switch, with the saved-conversation glue's shared state.
  {
    const { installChatSessions } = await load('src/ui/components/chat-sessions.js');
    const { createThread } = await load('src/ui/chat/thread.js');
    const node = (id) => ({ id, innerHTML: '', scrollTop: 0, scrollHeight: 0, disabled: false, value: '', textContent: '', attrs: {},
      setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; }, querySelectorAll: () => [] });
    const els = { 'ai-panel': node('ai-panel'), 'ai-panel-msgs': node('ai-panel-msgs'), 'ai-panel-btn': node('ai-panel-btn'), 'ai-panel-inp': node('ai-panel-inp'), 'ai-panel-title': node('ai-panel-title'), 'ai-panel-chips': node('ai-panel-chips') };
    const msgs = els['ai-panel-msgs'];
    const win = { CHAT_CONTEXTS: { home: { title: '오늘' }, macro: { title: '매크로' } }, AbortController, Date, String, Object, Array, Math, Promise, clearTimeout, setTimeout };
    const inert = () => new Proxy(function () {}, { apply: () => undefined, get: (_, key) => (key === 'then' ? undefined : inert()) });
    const sessions = installChatSessions(win, { getElementById: () => null, querySelector: () => null, createElement: () => inert() }, { storage: null });
    const doc = { getElementById: (id) => els[id] || null, createElement: () => node('x') };
    Object.assign(win, { window: win, document: doc, createThread: (deps) => createThread({ ...deps, doc, win }), _aiDefaultChips: {}, _aiCtxMap: { home: 'home', macro: 'macro' },
      _aioSyncQuestionCount() {}, _aioRenderAiPanelBasis() {}, paintScreenChips() {}, stripChips: (t) => t, renderMarkdownLight: (t) => t, escHtml: (t) => String(t),
      _appendAIMsg: (role, html) => { msgs.innerHTML += `<div class="ai-msg ${role}">${html}</div>`; return null; } });
    const context = vm.createContext(win);
    vm.runInContext(`${cut('const chatState = {};', "if (typeof window !== 'undefined') {")}
var _aiCurrentCtx = 'home';
${cut('function updateAIPanelContext(', 'function _aioSyncQuestionCount(')}
this._panel = { begin: _aioBeginChatRequest, release: _aioReleaseChatRequest, current: _aioIsCurrentChatRequest, update: updateAIPanelContext, painted: _aioThreadPainted, state: getChatState, ctx: () => _aiCurrentCtx };`, context);
    const panel = context._panel;
    const shared = sessions.shared;
    ok(panel.state('home') === shared && panel.state('macro') === shared, 'v61.02 the panel reads one conversation on every screen (the saved-conversation glue\'s shared state)');
    const run = panel.begin('home', '반도체 왜 빠졌어?', { entrypoint: 'unified-chat', buttonId: 'ai-panel-btn', idleLabel: '전송' });
    shared.messages.push({ role: 'user', content: '반도체 왜 빠졌어?', ctx: 'home' });
    panel.painted();
    msgs.innerHTML = '<div class="ai-msg user">반도체 왜 빠졌어?</div><div class="ai-msg ai" id="ai-panel-loading">분석 중</div>';
    panel.update('macro');
    ok(!run.controller.signal.aborted && panel.current('home', run) && shared._activeRequest === run, 'v61.02 a route change with a run in flight keeps the run (the answer keeps streaming into the thread)');
    ok(msgs.innerHTML.includes('반도체 왜 빠졌어?') && msgs.innerHTML.includes('ai-panel-loading'), 'v61.02 a route change with a run in flight leaves the question and its waiting line in the thread', msgs.innerHTML);
    ok(panel.ctx() === 'macro' && els['ai-panel-btn'].disabled === true, 'v61.02 the panel takes the new screen while the running answer still owns 전송');
    // The answer arrives on the new screen: it is the thread's, with its badge, and a later screen change keeps it as drawn.
    shared.messages.push({ role: 'assistant', content: '금리 우려로 빠졌습니다.' });
    panel.painted();
    msgs.innerHTML = msgs.innerHTML.replace('<div class="ai-msg ai" id="ai-panel-loading">분석 중</div>', '<div class="ai-msg ai">금리 우려로 빠졌습니다.<div class="lch-src-badge">매크로 화면 기준</div></div>');
    panel.release(run);
    const drawn = msgs.innerHTML;
    panel.update('home');
    ok(msgs.innerHTML === drawn, 'v61.02 a screen change after the answer keeps the thread as drawn (badges included), not a text repaint', msgs.innerHTML);
    panel.update('masters'); // a screen without an AI context
    ok(msgs.innerHTML === drawn && els['ai-panel-inp'].disabled === true, 'v61.02 a screen without an AI context keeps the conversation and only turns the box off');
    // A replaced conversation (새 대화) repaints: the list shows this session's recent questions.
    shared.messages.length = 0;
    panel.update('home');
    ok(!msgs.innerHTML.includes('ai-msg') && els['ai-panel'].attrs['data-thread'] === 'empty', 'v61.02 a new conversation clears the list', msgs.innerHTML);
    ok(!panelSource.includes("'route-changed'") && !panelSource.includes("'context-changed'"), 'v61.02 no screen-change cancel reason is left in the panel');
  }

  // B-01: the question carries the screen it was asked on, also from a reopened saved conversation.
  {
    const s = await load('src/ai/session/chat-sessions.js');
    const messages = s.sessionMessages({ turns: [{ ctx: 'macro', q: '금리는?', a: '답', at: 1 }, { ctx: '', q: '그럼?', a: '답2', at: 2 }] });
    ok(messages[0].ctx === 'macro' && !('ctx' in messages[2]) && !('ctx' in messages[1]), 'v61.02 a reopened conversation keeps each question\'s screen', JSON.stringify(messages));
    ok(/thread\.appendQuestion\(_draft, ctxId, thread\.lastQuestionCtx\(state\.messages\)\)/.test(panelSource) && /\{ role: 'user', content: q, ctx: ctxId \}/.test(panelSource),
      'v61.02 a sent question is drawn with its screen and stored with it');
    // The thread's bound: over 60,000 characters the oldest turns go until 40,000; the newest two always stay.
    const long = (n) => 'x'.repeat(n);
    const thread = [{ role: 'user', content: long(20000) }, { role: 'assistant', content: long(20000) }, { role: 'user', content: long(15000) }, { role: 'assistant', content: long(15000) }];
    const under = thread.slice(0, 3);
    ok(s.boundThread(under) === false && under.length === 3, 'v61.02 a conversation within 60,000 characters is kept whole');
    ok(s.boundThread(thread) === true && thread.length === 2 && thread.reduce((n, m) => n + m.content.length, 0) <= 40000, 'v61.02 the conversation is bounded to 40,000 characters once it passes 60,000', thread.length);
    const two = [{ role: 'user', content: long(70000) }, { role: 'assistant', content: long(1) }];
    ok(s.boundThread(two) === false && two.length === 2, 'v61.02 the newest question and answer are never trimmed');
    ok(s.THREAD_BOUND.over === 60000 && s.THREAD_BOUND.keep === 40000 && /boundThread\(state\.messages\)/.test(panelSource), 'v61.02 the panel trims through the one bound');
  }

  // B-02: the status line and the 웹검색 badge are one fact, whether a search ran in this answer.
  {
    const { searchOutcome, searchStatusText } = await load('src/ai/research/native-search.js');
    const { sourceBadge } = await load('src/ai/context/choosing-blocks.js');
    const badge = (outcome) => sourceBadge({}, 'home', { domain: true, searched: outcome.searched });
    const cases = [
      [{ attached: true, citationCount: 0, searchCalls: 0 }, false, '웹검색 없이'],
      [{ attached: true, citationCount: 3, searchCalls: 2 }, true, '웹검색으로 보강해'],
      [{ attached: true, citationCount: 0, searchCalls: 1 }, true, '웹검색을 했지만'],
      [{ attached: true, citationCount: 2, searchCalls: null }, true, '웹검색으로 보강해'],
      [{ attached: false, citationCount: 0, searchCalls: null }, false, '검색 없이']
    ];
    for (const [input, searched, words] of cases) {
      const outcome = searchOutcome(input);
      ok(outcome.searched === searched && outcome.text.includes(words) && searchStatusText(input) === outcome.text, `v61.02 the search outcome of ${JSON.stringify(input)} is ${searched ? 'searched' : 'not searched'} with its line`, JSON.stringify(outcome));
      ok(badge(outcome).includes('웹검색') === searched, `v61.02 the badge says 웹검색 exactly when the line says a search ran (${JSON.stringify(input)})`, badge(outcome));
    }
    ok(!sourceBadge({}, 'home', { aiWeb: true, web: true }).includes('웹검색'), 'v61.02 an offered search alone puts no 웹검색 badge on the answer');
    ok(/_aioSettleWebSearchStatus\(_uniSearch\.text\)/.test(panelSource) && /searched: _uniSearch\.searched/.test(panelSource) && !/aiWeb:/.test(panelSource),
      'v61.02 the panel writes the line and the badge from the one outcome');
  }

  // B-03: the answer speaks the face's units: a spread or rate figure in bp is shown in %p as the screens show it.
  {
    const { faceCreditTerms } = await load('src/domain/content/face-terms.js');
    const said = faceCreditTerms('하이일드 스프레드 348bp로 20거래일 +22bp 벌어졌고 10년물은 -5bp입니다.');
    ok(said === '하이일드 국채 대비 추가 금리 3.48%p로 20거래일 +0.22%p 벌어졌고 10년물은 -0.05%p입니다.', 'v61.02 an answer\'s bp figures read in the face unit', said);
    ok(/var visible = answerFaceText\(_uniDoneResult\.text\)/.test(panelSource) && /_uniSafeRender\(answerFaceText\(preview\.text\)\)/.test(panelSource)
      && /import \{ faceCreditTerms as answerFaceText \} from '\.\.\/\.\.\/domain\/content\/face-terms\.js'/.test(panelSource),
      'v61.02 the finished answer and its streamed preview both pass the face formatter');
    // The figure check runs before the conversion and binds a %p figure to a bp row either way.
    const pub = await load('src/ai/response/publication.js');
    ok(pub.figuresSupported('스프레드는 20거래일 +0.22%p 벌어졌습니다.', [{ value: 22, unit: 'bp', signed: true }]) === true, 'v61.02 a %p figure is the same figure as its bp evidence');
  }

  // C-21: the phone panel's close is 44x44 on any pointer, the header clears the top edge, and an empty conversation fills
  // the list with the recent questions and the screen questions as full rows.
  {
    const css = read('src/ui/styles/chat-sessions.css');
    const phone = css.slice(css.indexOf('@media (max-width: 743px)'), css.indexOf('}\n', css.indexOf('#ai-panel .ai-empty-q { min-height: 44px; }')));
    ok(/\.ai-ph-close \{[^}]*min-width: 44px; min-height: 44px;/.test(phone), 'v61.02 the phone close button is 44x44 on any pointer', phone.slice(0, 200));
    ok(/body #ai-panel \.ai-ph \{ padding: max\(12px, env\(safe-area-inset-top\)\)/.test(phone), 'v61.02 the phone header has top padding');
    ok(/data-thread="empty"\] \.ai-chips \{ flex-direction: column;/.test(phone) && /최근 질문/.test(read('src/ui/chat/thread.js')), 'v61.02 an empty conversation shows recent questions and full-row screen questions');
  }
}

// The AI panel's message list drawn from its one conversation. A screen change keeps the list as drawn (answers keep
// their badges, figures and sources) unless the conversation itself was replaced (a saved one reopened, a new one
// started); a question bubble is headed by the screen it was asked on where the conversation moves to another screen.
import { escapeHtml } from '../html.js';

/** The screen a question was asked on, as the thread names it ("매크로"). */
export function screenName(ctxId, win = globalThis) {
  const sessions = win.__aioChatSessions;
  const named = typeof sessions?.screenLabel === 'function' ? sessions.screenLabel(ctxId) : '';
  if (typeof named === 'string' && named) return named;
  const title = (win.CHAT_CONTEXTS || {})[ctxId]?.title;
  return title ? String(title).replace(/^AI\s*/i, '').replace(/분석가/g, '리서치') : '';
}

/** The screen of the newest question in `messages`, or null. */
export function lastQuestionCtx(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) if (messages[i]?.role === 'user') return messages[i].ctx || null;
  return null;
}

/**
 * Questions asked in this page session, newest first (a conversation replaced by 새 대화 keeps its questions here), then
 * the saved conversations' when the reader agreed to saving. Never stored by this list itself.
 */
export function recentQuestions(asked, saved, limit) {
  const out = [];
  const add = (q) => { q = String(q || '').trim(); if (q && !out.includes(q) && out.length < limit) out.push(q); };
  asked.slice().reverse().forEach(add);
  (Array.isArray(saved) ? saved : []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .forEach((s) => (s.turns || []).slice().reverse().forEach((t) => add(t.q)));
  return out;
}

const ASKED_LIMIT = 20;

/**
 * The panel's thread. deps: { getChatState(), appendMessage(role, html) → bubble, renderAnswer(text) → html,
 * doc?, win? } (doc and win default to the page's, read at call time).
 */
export function createThread({ getChatState, appendMessage, renderAnswer, doc = null, win = null }) {
  const D = () => doc || globalThis.document;
  const W = () => win || globalThis;
  const asked = [];
  let paintedHead;

  function appendQuestion(text, ctxId, previousCtx) {
    const bubble = appendMessage('user', text);
    const name = ctxId && ctxId !== previousCtx ? screenName(ctxId, W()) : '';
    if (bubble && name && bubble.parentNode && typeof D().createElement === 'function') {
      const tag = D().createElement('div');
      tag.className = 'ai-msg-screen';
      tag.textContent = `${name} 화면에서`;
      bubble.parentNode.insertBefore(tag, bubble);
    }
    return bubble;
  }

  // Nothing happens while an answer runs (the list is its) or when the list already shows this conversation; an empty
  // conversation shows the recent questions (or, off an AI screen, the notice).
  function paint(ctxId) {
    const msgsEl = D().getElementById('ai-panel-msgs');
    if (!msgsEl) return;
    const state = getChatState();
    if (state._activeRequest) return;
    const head = state.messages[0] || null;
    D().getElementById('ai-panel')?.setAttribute?.('data-thread', head ? 'on' : 'empty');
    if (head && head === paintedHead && String(msgsEl.innerHTML || '').includes('ai-msg')) return;
    paintedHead = head;
    if (!head) {
      const sessions = W().__aioChatSessions;
      const recent = ctxId ? recentQuestions(asked, typeof sessions?.saved === 'function' ? sessions.saved() : [], 3) : [];
      msgsEl.innerHTML = !ctxId ? '<div class="ai-no-ctx">AI 분석은 주요 분석 페이지에서 사용할 수 있습니다.</div>'
        : recent.length ? `<div class="ai-empty"><p class="ai-empty-title">최근 질문</p>${recent.map((q) => `<button type="button" class="ai-empty-q" data-action="aiChipClick" data-pass-el="1">${escapeHtml(q)}</button>`).join('')}</div>`
          : '';
      return;
    }
    msgsEl.innerHTML = '';
    let previous = null;
    state.messages.forEach((m) => {
      const text = typeof m.content === 'string' ? m.content : '';
      if (m.role === 'user') { appendQuestion(text, m.ctx || null, previous); previous = m.ctx || previous; } else appendMessage('ai', renderAnswer(text));
    });
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  return {
    paint,
    appendQuestion,
    lastQuestionCtx,
    /** The list now shows the conversation as it stands (an answer drew itself). */
    painted() { paintedHead = getChatState().messages[0] || null; },
    /** A sent question, for the recent-questions list. */
    asked(q) { asked.push(q); if (asked.length > ASKED_LIMIT) asked.shift(); }
  };
}

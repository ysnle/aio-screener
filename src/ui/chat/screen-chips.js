// The AI panel's chips: the open screen's three questions (screen-questions.js) from what it shows now — the open company
// and its report read, the portfolio's day block. Painted on a context switch, and again while the panel is open and the
// conversation is empty when the company changes or a renderer marks its state later (a ticker opened with the panel
// already open read "오늘 시장").
import { screenQuestions, screenSubjects } from '../../domain/ai/screen-questions.js';
import { escapeHtml } from '../html.js';

/** Paint the chips of context `ctxId` (a screen's own list when it has one); an unchanged list is not repainted. */
export function paintScreenChips(ctxId, own = null, doc = document, win = window) {
  const host = doc.getElementById('ai-panel-chips');
  if (!host || !ctxId) return;
  const chips = own || screenQuestions(ctxId, screenSubjects(win));
  const html = chips.map((c) => `<button type="button" class="ai-chip" data-action="aiChipClick" data-pass-el="1">${escapeHtml(c)}</button>`).join('');
  if (host.innerHTML !== html) host.innerHTML = html;
}

/**
 * Keep the open panel on the shown screen: a screen change takes that screen's context (`switchTo`), and an empty
 * conversation repaints its chips (`repaint`) when the company or a renderer's state changes.
 * panel: { contextOf(pageId), current(), isEmpty(ctxId), switchTo(pageId), repaint(ctxId) }.
 */
export function installScreenChipRefresh(panel, doc = document, win = window) {
  const refresh = () => {
    if (!doc.getElementById('ai-panel')?.classList.contains('open')) return;
    const pid = (doc.querySelector('.page.active')?.id || '').replace('page-', '');
    const ctx = panel.contextOf(pid);
    if (ctx && ctx !== panel.current()) { panel.switchTo(pid); return; }
    if (panel.current() && panel.isEmpty(panel.current())) panel.repaint(panel.current());
  };
  const later = () => setTimeout(refresh, 0);
  ['aio:entityChanged', 'aio:pageShown'].forEach((name) => doc.addEventListener(name, later));
  win.addEventListener('hashchange', later);
  const observe = () => {
    const main = doc.getElementById('main-content');
    if (main && typeof MutationObserver === 'function') new MutationObserver(refresh).observe(main, { attributes: true, subtree: true, attributeFilter: ['data-report-read', 'hidden'] });
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', observe); else observe();
}

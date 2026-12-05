// One head sentence per view at head rank (DESIGN §6.1-1). A view marks its head [data-headline]; an owner may write more
// than one sentence there (the head and its "다음 확인" clause, a second reason). Only the first sentence keeps the head
// rank: the rest moves to a lede right after it (.head-lede, body-lead size in responsive.css), so every screen gets the
// 오늘 hierarchy — one large sentence, then ordinary lines — from one place instead of a rule per screen. The owner keeps
// writing its head as before; a repaint is split again, a lede whose head is gone or no longer a head is folded back.

// A sentence ends at . ! ? 。 followed by a space, after at least 12 characters with a Hangul letter (the screen-structure
// harness's sentence rule, scripts/lib/screen-structure.mjs segmentsOf).
const END = /[.!?。](?=\s)/g;
export function firstSentenceEnd(text) {
  const s = String(text || '');
  for (const m of s.matchAll(END)) {
    const head = s.slice(0, m.index + 1).trim();
    if (head.length >= 12 && /[가-힣]/.test(head)) return /\S/.test(s.slice(m.index + 1)) ? m.index + 1 : -1;
  }
  return -1;
}

// The same rule on the head's text nodes, where two sentences in sibling elements carry no space between them in the
// source ("…입니다.</span><span>숫자는…"): a stop at the end of a node counts when more text follows. { node, offset } or null.
function boundaryOf(box, documentRef) {
  const walker = documentRef.createTreeWalker(box, 4);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  let before = '';
  for (const [i, node] of nodes.entries()) {
    const s = node.nodeValue;
    for (const m of s.matchAll(/[.!?。](?=\s|$)/g)) {
      const head = (before + s.slice(0, m.index + 1)).trim();
      if (head.length < 12 || !/[가-힣]/.test(head)) continue;
      const rest = s.slice(m.index + 1) + nodes.slice(i + 1).map((x) => x.nodeValue).join('');
      return /\S/.test(rest) ? { node, offset: m.index + 1 } : null;
    }
    before += s;
  }
  return null;
}

// The element whose text is the head: a list head ([data-headline] on a ul with one item) splits inside its item.
const target = (head) => (/^(UL|OL)$/.test(head.tagName) && head.children.length === 1 ? head.firstElementChild : head);

// The head text each split left behind: the same text on a later pass is our own split (the lede stays); other text is
// the owner's repaint (the lede is rebuilt from it, or dropped when the repaint is one sentence).
const leftText = new WeakMap();

export function splitHead(head, documentRef = head.ownerDocument) {
  const box = target(head);
  let lede = head.nextElementSibling?.matches?.('[data-head-lede]') ? head.nextElementSibling : null;
  if (lede && leftText.get(head) === box.textContent) return false;
  const cut = boundaryOf(box, documentRef);
  if (!cut) {
    lede?.remove();
    leftText.delete(head);
    return false;
  }
  const range = documentRef.createRange();
  range.setStart(cut.node, cut.offset);
  range.setEnd(box, box.childNodes.length);
  const rest = range.extractContents();
  if (!lede) {
    lede = documentRef.createElement(head.tagName === 'SPAN' ? 'span' : 'p');
    lede.className = 'head-lede';
    lede.dataset.headLede = '';
    head.after(lede);
  }
  lede.replaceChildren(rest);
  // A leading space left by the split is not text.
  if (lede.firstChild?.nodeType === 3) lede.firstChild.nodeValue = lede.firstChild.nodeValue.replace(/^\s+/, '');
  lede.hidden = head.hidden;
  leftText.set(head, box.textContent);
  return true;
}

export function installHeadRank({ root = globalThis, documentRef = root?.document } = {}) {
  const main = documentRef?.getElementById?.('main-content');
  if (!main || typeof root.MutationObserver !== 'function') return () => {};
  let frame = 0;
  const pass = () => {
    frame = 0;
    observer.disconnect();
    for (const lede of main.querySelectorAll('[data-head-lede]')) {
      const head = lede.previousElementSibling;
      // The head was repainted away or stopped being a head: its lede text goes back (or away with it).
      if (!head?.matches?.('[data-headline]')) { if (head && lede.childNodes.length) target(head).append(' ', ...lede.childNodes); lede.remove(); }
    }
    for (const head of main.querySelectorAll('[data-headline]')) {
      splitHead(head, documentRef);
      const lede = head.nextElementSibling?.matches?.('[data-head-lede]') ? head.nextElementSibling : null;
      if (lede) lede.hidden = head.hidden;
    }
    observe();
  };
  const schedule = () => { if (!frame) frame = root.requestAnimationFrame(pass); };
  const observer = new root.MutationObserver(schedule);
  const observe = () => observer.observe(main, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-headline', 'hidden'] });
  observe();
  schedule();
  return () => { observer.disconnect(); if (frame) root.cancelAnimationFrame?.(frame); };
}

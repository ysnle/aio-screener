// Term marks (src/ui/components/term-marks.js markTerms) on a small DOM: a unit term written onto its number is marked
// with the number ('1.2%p', '25bp', never '%p' apart from '1.2'), a term away from any number is marked alone, and no
// word inside a headline (.home-headline, .opening-line, .br-hero, .source-headline) is marked.
// P2833 was recorded with no gate. Before that fix markTerms split the text at the term itself (the mark read '%p' and
// '1.2' stayed outside it) and the headline classes were not in its skip list; both cases below fail on it.

// A DOM just large enough for markTerms: elements with classes and children, text nodes that split, a filtered tree
// walker over text, querySelector for an existing mark, laid-out parents and a block display.
function fakeDocument() {
  class Text {
    constructor(value) { this.nodeValue = value; this.parent = null; }
    get parentElement() { return this.parent; }
    splitText(at) {
      const rest = new Text(this.nodeValue.slice(at));
      this.nodeValue = this.nodeValue.slice(0, at);
      const list = this.parent.children;
      list.splice(list.indexOf(this) + 1, 0, rest);
      rest.parent = this.parent;
      return rest;
    }
    replaceWith(node) { const list = this.parent.children; list[list.indexOf(this)] = node; node.parent = this.parent; }
  }
  class El {
    constructor(tag, className = '') { this.tag = tag; this.className = className; this.children = []; this.parent = null; this.dataset = {}; this.attrs = {}; this.tabIndex = -1; }
    get ownerDocument() { return doc; }
    setAttribute(key, value) { this.attrs[key] = value; }
    set textContent(value) { this.children = [new Text(value)]; this.children[0].parent = this; }
    get textContent() { return this.children.map((child) => (child instanceof Text ? child.nodeValue : child.textContent)).join(''); }
    getClientRects() { return [1]; }
    matches(part) {
      if (part.startsWith('.')) return this.className.split(/\s+/).includes(part.slice(1));
      if (part.startsWith('[')) return false;
      return this.tag === part;
    }
    closest(selector) {
      const parts = selector.split(',').map((part) => part.trim());
      for (let node = this; node; node = node.parent) if (parts.some((part) => node.matches(part))) return node;
      return null;
    }
    marks() { return this.children.flatMap((child) => (child instanceof El ? [...(child.className === 'aio-term' ? [child] : []), ...child.marks()] : [])); }
    querySelector() { return null; }
    querySelectorAll() { return []; }
  }
  const doc = {
    defaultView: { getComputedStyle: () => ({ display: 'block' }) },
    createElement: (tag) => new El(tag),
    el: (tag, className, kids = []) => { const el = new El(tag, className); for (const kid of kids) { kid.parent = el; el.children.push(kid); } return el; },
    text: (value) => new Text(value),
    createTreeWalker: (rootNode, _show, filter) => {
      const texts = [];
      const walk = (node) => { for (const child of node.children) { if (child instanceof Text) { if (filter.acceptNode(child) === 1) texts.push(child); } else walk(child); } };
      walk(rootNode);
      let i = 0;
      return { nextNode: () => texts[i++] || null };
    }
  };
  return doc;
}

export default async function run({ load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
  const globals = { NodeFilter: globalThis.NodeFilter, CSS: globalThis.CSS };
  globalThis.NodeFilter ||= { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  globalThis.CSS ||= { escape: (value) => String(value) };
  try {
    const { markTerms } = await load('src/ui/components/term-marks.js');
    const page = (className, text) => {
      const doc = fakeDocument();
      const p = doc.el('p', className, [doc.text(text)]);
      const root = doc.el('main', '', [p]);
      return { root, p, doc };
    };
    const marked = (className, text) => {
      const { root, p, doc } = page(className, text);
      markTerms(root, null, doc);
      return { marks: p.marks().map((mark) => ({ text: mark.textContent, term: mark.dataset.term })), text: p.textContent };
    };

    const sentence = '포트폴리오의 오늘 변화는 1.2%p 늘었고 보유 비중도 함께 바뀌었습니다.';
    const unit = marked('', sentence);
    const pp = unit.marks.find((mark) => mark.term === '%p');
    check(pp && pp.text === '1.2%p', 'v60.86 a unit term written onto its number is marked with the number (1.2%p), not %p alone', unit.marks);
    check(unit.text === sentence, 'v60.86 marking never changes the sentence text', unit.text);

    const bp = marked('', '미국 10년 금리는 하루에 -25bp 움직여 평소 하루 변동보다 컸습니다.').marks.find((mark) => mark.term === 'bp');
    check(bp && bp.text === '-25bp', 'v60.86 a signed number keeps its sign inside the bp mark', bp);

    const alone = marked('', '%p는 두 비율의 차이를 말하며 이 문장에는 붙은 숫자가 없습니다.').marks.find((mark) => mark.term === '%p');
    check(alone && alone.text === '%p', 'v60.86 a unit term away from any number is marked alone', alone);

    for (const className of ['home-headline', 'opening-line', 'br-hero', 'source-headline']) {
      const head = marked(className, sentence);
      check(head.marks.length === 0, `v60.86 no word inside a .${className} headline is marked`, head.marks);
    }
  } finally {
    if (globals.NodeFilter === undefined) delete globalThis.NodeFilter;
    if (globals.CSS === undefined) delete globalThis.CSS;
  }
}

// What an AI answer links into the product (src/ui/chat/answer-links.js, answer-markdown.js): a known ticker opens the
// 종목 screen and a screen name written as a pointer opens its route; hostile text stays escaped and the links are
// markup the answer sanitizer keeps; code, URLs, figure cells and colliding words stay plain; a symbol is linked once
// per paragraph. Each check also runs against a broken variant and must fail there. The "사용한 근거" row gives every
// data tool that returned facts a badge.
const KNOWN = new Set(['NVDA', 'NOW', 'AI', 'BRK-B', 'SK', 'IT', '005930.KS']);
const ROOT = {
  _aioIsKnownTicker: (id) => KNOWN.has(id),
  _aioNormalizeTickerInput: (raw) => (/^\d{6}$/.test(String(raw)) ? `${raw}.KS` : String(raw).toUpperCase()),
  AIO_TICKER_NAME_REGISTRY: { entries: { NVDA: { en: 'NVIDIA', kr: '엔비디아' }, NOW: { en: 'ServiceNow', kr: '서비스나우' }, AI: { en: 'C3.ai', kr: '씨쓰리에이아이' } } },
  KR_STOCK_DB: { '005930': { name: '삼성전자' } }
};
// The answer sanitizer's lists (js/aio-core.js AIO_SAFE_MD_TAGS and safeHtml ALLOWED_ATTR).
const SAFE_TAGS = new Set(['b', 'i', 'strong', 'em', 'br', 'span', 'div', 'p', 'a', 'code', 'pre', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td']);
const SAFE_ATTRS = new Set(['href', 'target', 'rel', 'class', 'style', 'title']);

const links = (html) => [...String(html).matchAll(/<a class="lch-ent" href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => `${m[2]}→${m[1]}`);

export default async function run({ load, fail }) {
  const { createAnswerLinkResolver, htmlTokens, linkify } = await load('src/ui/chat/answer-links.js');
  const { renderMarkdownLight } = await load('src/ui/chat/answer-markdown.js');
  const { sourceBadge } = await load('src/ai/context/choosing-blocks.js');
  const { chatToolKit } = await load('src/ai/tools/loop.js');
  const { CHAT_TOOLS } = await load('src/ai/tools/registry.js');
  const resolver = createAnswerLinkResolver(ROOT);
  const line = (text, use = resolver, link = linkify) => link(htmlTokens(text), use);

  const saved = {};
  for (const key of Object.keys(ROOT)) { saved[key] = globalThis[key]; globalThis[key] = ROOT[key]; }
  try {
    const render = renderMarkdownLight;
    // Each check is a predicate over a renderer; the real one must pass and the broken one must fail.
    const checks = [
      ['v60.79 hostile text stays escaped and every tag and attribute is one the answer sanitizer keeps', (md) => {
        const html = md('<img src=x onerror=alert(1)> $NVDA <script>alert(1)</script> "><svg onload=alert(1)> [x](javascript:alert(1)) NVDA" onmouseover="alert(1)');
        const tags = [...html.matchAll(/<\/?([a-z0-9]+)([^>]*)>/gi)];
        return !/<(?:img|script|svg)\b/i.test(html) && tags.every(([, tag, attrs]) => SAFE_TAGS.has(tag.toLowerCase())
          && attrs.replace(/\s([a-z-]+)="[^"]*"/gi, '').trim() === '' && [...attrs.matchAll(/\s([a-z-]+)="[^"]*"/gi)].every(([, name]) => SAFE_ATTRS.has(name.toLowerCase())))
          && links(html).join() === '$NVDA→#ticker?sym=NVDA' && [...html.matchAll(/href="([^"]*)"/g)].every(([, href]) => /^(?:#[a-z-]+(?:\?sym=[A-Z0-9.%-]+)?|https?:)/.test(href));
      }, (text) => line(text, resolver, (tokens, use) => linkify(tokens.map((token) => ({ text: token.text.replace(/&lt;/g, '<').replace(/&gt;/g, '>') })), use))],
      ['v60.79 a word that collides with a ticker links only as $SYM or beside its name', (md) => {
        const html = md('인공지능(AI) 수요와 IT 섹터, NOW 시작 전에 $AI 와 서비스나우(NOW)를 본다.');
        return links(html).join() === '$AI→#ticker?sym=AI,서비스나우→#ticker?sym=NOW';
      }, (text) => line(text, { ...resolver, plain: () => true })],
      ['v60.79 a symbol is linked once per paragraph and again in the next one', (md) => {
        const html = md('NVDA는 오르고 NVDA 거래량도 늘었다.\nNVDA 다시\n\nNVDA 새 문단');
        return links(html).join() === 'NVDA→#ticker?sym=NVDA,NVDA→#ticker?sym=NVDA';
      }, (text) => text.split('\n').map((part) => line(part)).join('<br>')],
      ['v60.79 code spans, code blocks, URLs and existing links stay as written', (md) => {
        const html = md('`NVDA` 코드와 https://example.com/NVDA 주소, [NVDA 기사](https://example.com/a)\n```\nNVDA\n```');
        return links(html).length === 0 && html.includes('<code class="lch-code">NVDA</code>') && html.includes('https://example.com/NVDA');
      }, (text) => linkify([{ text: renderMarkdownLight(text).replace(/<[^>]+>/g, '') }], resolver)],
      ['v60.79 figure-only table cells stay as written; a name cell links', (md) => {
        const html = md('| 종목 | 코드 | 1개월 |\n|---|---|---|\n| NVDA | 005930 | 12.5% |');
        return links(html).join() === 'NVDA→#ticker?sym=NVDA';
      }, (text) => line(text.replace(/\|/g, ' '), { ...resolver, named: () => true })],
      ['v60.79 a KRX code links beside its name; a name glued to a symbol does not; a particle does', (md) => {
        const html = md('삼성전자(005930) 그리고 SK하이닉스, BRK.B와');
        return links(html).join() === '삼성전자→#ticker?sym=005930.KS,BRK.B→#ticker?sym=BRK-B';
      }, (text) => line(text.replace('SK하이닉스', 'SK 하이닉스'))],
      ['a company written by its Korean name links once; a name inside a longer word and an everyday word do not', (md) => {
        const html = md('엔비디아는 오르고 삼성전자도 올랐다. 엔비디아칩 대상 종목은 엔비디아다.');
        return links(html).join() === '엔비디아→#ticker?sym=NVDA,삼성전자→#ticker?sym=005930.KS';
      }, (text) => line(text, { ...resolver, namePattern: () => null })],
      ['the 종목 screen pointer opens the company the paragraph named, and stays text when it named none', (md) => {
        const html = md('NVDA 수치는 종목 화면에서 확인한다.\n\n자세한 값은 종목 화면에서 확인한다.');
        return links(html).join() === 'NVDA→#ticker?sym=NVDA,종목→#ticker?sym=NVDA';
      }, (text) => line(text.replace('NVDA', '그 회사'))],
      ['v60.79 a screen name written as a pointer opens its route from the route registry; the bare word stays text', (md) => {
        const html = md('시장 상태 화면에서 확인하고 스크리너 탭으로 가되, 포트폴리오 비중은 그대로 둔다.');
        return links(html).join() === '시장 상태→#signal,스크리너→#screener';
      }, (text) => line(text, { ...resolver, route: () => null })]
    ];
    for (const [label, ok, broken] of checks) {
      if (!ok(render)) fail(label);
      if (ok(broken)) fail(`${label}: the broken variant also passes, so the check does not bite`);
    }
    // A streaming preview re-renders the whole text: the same input gives the same markup every time.
    const sample = '엔비디아(NVDA)는 시장 상태 화면의 판정과 함께 본다.';
    if (render(sample) !== render(sample)) fail('v60.79 rendering an answer twice gives the same links (streaming re-renders)');
    // One escape for src/ui (src/ui/html.js escapeHtml): the answer text escapes quotes like every other renderer.
    const { escapeHtml } = await load('src/ui/html.js');
    const quoted = render('A & B "인용" it\'s <b>');
    if (!quoted.includes(escapeHtml('A & B "인용" it\'s <b>'))) fail(`v61 the answer markdown escapes with the shared escapeHtml (quotes and ampersands): ${quoted}`);
  } finally {
    for (const key of Object.keys(ROOT)) { if (saved[key] === undefined) delete globalThis[key]; else globalThis[key] = saved[key]; }
  }

  // Badges: every registered data tool that returned facts shows in the row.
  const kit = chatToolKit({});
  const bare = CHAT_TOOLS.map((tool) => tool.name).filter((name) => {
    const used = kit.usedEvidence([{ name, ok: true }]);
    return sourceBadge({}, 'home', used).split('lch-src-').length < 2;
  });
  if (bare.length) fail(`v60.79 every data tool that returned facts earns a 사용한 근거 badge; none for ${bare.join(', ')}`);
  if (Object.values(kit.usedEvidence([{ name: 'macro', ok: false }])).some(Boolean)) fail('v60.79 a failed tool call earns no badge');
  const row = sourceBadge({}, 'home', kit.usedEvidence([{ name: 'macro', ok: true }, { name: 'reference', ok: true }]));
  if (row.split('사용한 근거').length !== 2 || row.split('매크로 지표').length !== 2 || row.split('리서치 자료').length !== 2) fail(`v60.79 a macro-only answer names its basis in the row: ${row}`);

  // One escaper and one external-link rule: these renderers keep no private copy of src/ui/html.js escapeHtml or
  // src/ui/knowledge/safe-external-link.js safeExternalHref.
  const { readFileSync } = await import('node:fs');
  const ROOT_DIR = new URL('../../', import.meta.url);
  for (const file of ['src/ui/chat/answer-links.js', 'src/ui/chat/answer-markdown.js', 'src/ui/panels/portfolio-declarations.js']) {
    const text = readFileSync(new URL(file, ROOT_DIR), 'utf8');
    if (/replace\(\/&\/g, ?'&amp;'\)\s*\.replace\(\/[<"]\/g/.test(text) || !/from '\.\.\/html\.js'/.test(text)) fail(`v61 ${file} escapes through the shared escapeHtml, not its own copy`);
  }
  const { safeUrl } = await load('src/ui/components/move-news.js');
  if (safeUrl('http://example.com/a') !== '' || safeUrl('https://u:p@example.com/') !== '' || safeUrl('https://example.com/a') !== 'https://example.com/a') fail(`v61 move-news links follow the shared https-only rule: ${safeUrl('http://example.com/a')}`);
}

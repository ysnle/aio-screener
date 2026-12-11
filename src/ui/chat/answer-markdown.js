// The AI answer's light markdown (tables, headings, lists, code fences, citation links), moved unchanged from
// src/ui/chat/panel.js, with the named tickers and screens linked (answer-links.js). The text is escaped before any
// markup is added; linking reads only the escaped text outside code, existing links and figure-only table cells.
import { createAnswerLinkResolver, htmlTokens, isFigureCell, linkify } from './answer-links.js';
import { escapeHtml } from '../html.js';

let resolver = null;
const linkResolver = () => (resolver ||= createAnswerLinkResolver(globalThis));

export function renderMarkdownLight(text) {
  if (typeof globalThis._aioStripPictographs === 'function') text = globalThis._aioStripPictographs(text); // No emoji in answers
  var lines = String(text ?? '').split('\n');
  var html = [];
  var inTable = false;
  var tableRows = [];
  var inCodeBlock = false;
  var codeLines = [];
  var links = linkResolver();
  var seen = new Set(); // what this paragraph already linked

  var escLine = escapeHtml; // the one escape of src/ui (quotes too: a quote never ends an attribute the markup adds)
  function inlineFmt(s) {
    var out = s.replace(/\[([^\]]+)\]\((https?:\/\/(?:(?!&quot;)[^)\s"<>])+)\)/g, function(_, label, url) { var u = url.replace(/&#39;/g, "'").replace(/&amp;/g, '&'), hashAt = u.indexOf('#'), hash = hashAt >= 0 ? u.slice(hashAt) : '', base = hashAt >= 0 ? u.slice(0, hashAt) : u, q = base.indexOf('?'), keep = q < 0 ? [] : base.slice(q + 1).split('&').filter(function(kv) { return kv && !/^(?:utm_[a-z]+|ftag|oc|fbclid|gclid)(?==)/i.test(kv); }); var plain = (q < 0 ? base : base.slice(0, q)) + (keep.length ? '?' + keep.join('&') : '') + hash, clean = plain.replace(/&/g, '&amp;'); var host = ''; try { host = new URL(plain).hostname.replace(/^www\./, ''); } catch (_) {} return '<a href="' + clean + '" target="_blank" rel="noopener noreferrer"' + (host ? ' title="' + host + '"' : '') + '>' + label + '</a>'; }) // Citations render as links without tracking parameters
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code class="lch-code">$1</code>');
    return linkify(htmlTokens(out), links, seen);
  }
  // A model row often drops its closing pipe ("| 항목 | A | B"); a line that opens with a pipe and holds another is a row.
  function isTableSep(s) { return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(s.trim()); }
  function isTableRow(s) { var v = s.trim(); return /^\|.+\|/.test(v) || (inTable && isTableSep(v)); }
  function parseTableCells(s) {
    return s.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(function(c){ var cell = escLine(c.trim()); return isFigureCell(cell) ? cell : inlineFmt(cell); });
  }
  function flushTable() {
    if (tableRows.length === 0) return;
    var hdr = tableRows[0];
    // 5컬럼 초과 시 테이블 대신 리스트로 변환 (가로 깨짐 방지)
    if (hdr.length > 5) {
      for (var r = 1; r < tableRows.length; r++) {
        var item = '<div class="lch-row">';
        for (var c = 0; c < hdr.length; c++) {
          if (tableRows[r][c]) item += '<div class="lch-row-cell"><strong class="lch-row-key">' + hdr[c] + ':</strong> ' + tableRows[r][c] + '</div>';
        }
        item += '</div>';
        html.push(item);
      }
      tableRows = []; inTable = false; return;
    }
    var t = '<div class="chat-table-wrap"><table class="chat-tbl"><thead><tr>';
    for (var h = 0; h < hdr.length; h++) t += '<th>' + hdr[h] + '</th>';
    t += '</tr></thead><tbody>';
    for (var r2 = 1; r2 < tableRows.length; r2++) {
      t += '<tr>';
      for (var c2 = 0; c2 < tableRows[r2].length; c2++) t += '<td>' + (tableRows[r2][c2] || '') + '</td>';
      t += '</tr>';
    }
    t += '</tbody></table></div>';
    html.push(t);
    tableRows = [];
    inTable = false;
  }

  for (var i = 0; i < lines.length; i++) {
    var raw = lines[i];
    var esc = escLine(raw);
    // 코드 펜스(```) 처리
    if (raw.trim().startsWith('```')) {
      if (inTable) flushTable();
      if (inCodeBlock) {
        html.push('<pre>' + codeLines.join('\n') + '</pre>');
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }
    if (inCodeBlock) {
      codeLines.push(esc);
      continue;
    }
    // 테이블 감지
    if (isTableRow(raw)) {
      if (!inTable) { inTable = true; tableRows = []; }
      if (isTableSep(raw)) continue; // 구분선 스킵
      tableRows.push(parseTableCells(raw));
      continue;
    }
    if (inTable) flushTable();
    // 헤더 (### → h5, ## → h4, # → h3)
    var hm = raw.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      var lvl = Math.min(hm[1].length + 2, 6);
      seen = new Set(); // a heading opens a paragraph
      html.push('<h' + lvl + ' class="chat-h">' + inlineFmt(escLine(hm[2])) + '</h' + lvl + '>');
      continue;
    }
    // 리스트 (- item, * item, N. item)
    var lm = raw.match(/^(\s*)([-*•]|\d+[.)]) (.+)$/);
    if (lm) {
      html.push('<div class="chat-li">' + inlineFmt(escLine(lm[3])) + '</div>');
      continue;
    }
    // 빈 줄
    if (raw.trim() === '') { seen = new Set(); html.push('<br>'); continue; }
    // 일반 텍스트
    html.push(inlineFmt(esc) + '<br>');
  }
  if (inTable) flushTable();
  if (inCodeBlock && codeLines.length) html.push('<pre>' + codeLines.join('\n') + '</pre>');
  return html.join('');
}

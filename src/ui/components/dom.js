// Shared element factory for src/ui/components (was copied into ~20 component files).
// Argument order is (doc, tag, text, className). Six helpers with the swapped (doc, tag, className, text) order remain:
// ui/knowledge/research-shell.js and ui/pages/screener/filters.js (both exported), ui/knowledge/analysis-frames.js,
// ui/components/market-investigation.js, subject-reading.js and screener-ai-conditions.js. Three pages bind the
// document in a local (tag, text, className) closure: ui/pages/portfolio.js, screener/validation-tab.js, themes/sectors.js.
export function el(doc, tag, text, className) {
  const node = doc.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

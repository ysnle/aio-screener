// The analysis slot's display controls under the chart: one 표시 설정 opener, the toggles that are on shown as chips beside
// it (pressing one turns it off), and the full groups (layers, drawing, compare) in the panel the opener shows. The rows
// themselves are built by their owners (stock-chart-layers.js, stock-chart-drawings.js, stock-chart-compare.js) into the
// panel's slots; what they draw is read in the reads slot under the chart. Open or closed is remembered on this device in
// the same storage gateway as the layer and drawing choices.
import { createStorageGateway } from '../../platform/storage.js';
import { el } from './dom.js';

const OPEN_KEY = 'chart-controls-open-v1';
const storage = createStorageGateway();
const SLOTS = ['layers', 'draw', 'compare'];

/** The panel slot a control row goes into ('layers' | 'draw' | 'compare'), or the reads slot ('reads'). */
export const controlSlot = (doc, name) => doc.getElementById(name === 'reads' ? 'stock-chart-reads' : `stock-chart-controls-${name}`);

/** Empties every slot before a new chart is drawn, so no row or read of the previous chart stays. */
export function clearChartControls(doc) {
  for (const name of [...SLOTS, 'reads']) controlSlot(doc, name)?.replaceChildren();
  syncActiveChips(doc);
}

function setOpen(doc, open) {
  const opener = doc.getElementById('stock-chart-controls-open');
  const panel = doc.getElementById('stock-chart-controls-panel');
  const active = doc.getElementById('stock-chart-active');
  if (!opener || !panel) return;
  opener.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
  if (active) active.hidden = open; // open, the groups show the same toggles pressed
}

// A chip per pressed toggle in the panel; its label is the toggle's own (or its data-chip-label when the text alone is
// ambiguous), and pressing it presses the toggle.
export function syncActiveChips(doc) {
  const host = doc.getElementById('stock-chart-active');
  const panel = doc.getElementById('stock-chart-controls-panel');
  if (!host || !panel) return [];
  const focused = [...host.children].indexOf(doc.activeElement);
  const chips = [...panel.querySelectorAll('button[aria-pressed="true"]')].map((source) => {
    const chip = el(doc, 'button', source.dataset.chipLabel || source.textContent, 'chart-chip stock-chart-active-chip');
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'true');
    chip.addEventListener('click', () => { source.click(); syncActiveChips(doc); });
    return chip;
  });
  host.replaceChildren(...chips);
  // A redraw keeps keyboard focus in the row: on the chip now at the same place, else the one before, else the opener.
  if (focused >= 0) (chips[focused] || chips[focused - 1] || doc.getElementById('stock-chart-controls-open'))?.focus?.();
  return chips;
}

/** Wires the opener and the chip mirror once per page; the remembered open state applies on the first call. */
export function installChartControls(doc) {
  const opener = doc.getElementById('stock-chart-controls-open');
  const panel = doc.getElementById('stock-chart-controls-panel');
  if (!opener || !panel || opener.dataset.aioInstalled) return;
  opener.dataset.aioInstalled = 'true';
  let open = false;
  try { open = storage.get(OPEN_KEY, '') === '1'; } catch (_) {}
  setOpen(doc, open);
  opener.addEventListener('click', () => {
    const next = opener.getAttribute('aria-expanded') !== 'true';
    setOpen(doc, next);
    try { storage.set(OPEN_KEY, next ? '1' : '0'); } catch (_) {}
  });
  const Observer = doc.defaultView?.MutationObserver;
  if (Observer) new Observer(() => syncActiveChips(doc)).observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] });
}

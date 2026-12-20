import type { KeyboardEvent } from 'react';

// Each routed page renders one tab strip and reuses one visible content panel.
function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const tabs = Array.from(event.currentTarget.closest('[role="tablist"]')
    ?.querySelectorAll<HTMLButtonElement>('button[role="tab"]:enabled') ?? []);
  const current = tabs.indexOf(event.currentTarget);
  if (current < 0) return;
  let next: number;
  switch (event.key) {
    case 'Home': next = 0; break;
    case 'End': next = tabs.length - 1; break;
    case 'ArrowLeft': next = (current + tabs.length - 1) % tabs.length; break;
    case 'ArrowRight': next = (current + 1) % tabs.length; break;
    default: return;
  }
  event.preventDefault();
  tabs[next]?.focus();
  if (next !== current) tabs[next]?.click();
}

export function pageTab(id: string, active: string) {
  return {
    role: 'tab',
    id: 'page-tab-' + id,
    'aria-selected': active === id,
    'aria-controls': 'page-panel',
    'data-active': active === id,
    tabIndex: active === id ? 0 : -1,
    onKeyDown: moveTab,
  } as const;
}

export function pagePanel(active: string) {
  return {
    role: 'tabpanel',
    id: 'page-panel',
    'aria-labelledby': 'page-tab-' + active,
    tabIndex: 0,
  } as const;
}

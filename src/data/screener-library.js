import { exportSavedScreen, importSavedScreen } from '../domain/screener/saved-screens.js';

// Explicit saves only. No watchlist contents, result rows, AI prompts or account data.
const KEY = 'aio:screener:library:v1';

export function readScreenLibrary(root) {
  const items = JSON.parse(root.localStorage.getItem(KEY) || '[]');
  if (!Array.isArray(items)) throw new Error('invalid-library');
  return items.map(({ name, scope, payload, fields }) => {
    if (typeof name !== 'string' || !name.trim() || name.length > 40 || typeof scope !== 'string' ||
        !fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('invalid-settings');
    return { name, scope, fields, definition: importSavedScreen(payload).definition };
  });
}

export function changeScreenLibrary(root, name, entry) {
  const items = readScreenLibrary(root);
  const existing = items.find(item => item.name === name);
  if (entry && existing) throw new Error('duplicate');
  const next = entry ? [...items, { ...entry, name }] : items.filter(item => item !== existing);
  const serialized = next.map(({ name, scope, fields, definition }) => {
    const payload = exportSavedScreen({ definition });
    importSavedScreen(payload);
    return { name, scope, fields, payload };
  });
  root.localStorage.setItem(KEY, JSON.stringify(serialized));
  return next;
}

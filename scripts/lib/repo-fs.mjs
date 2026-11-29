// Repository paths for scripts: the checkout root, a JSON read relative to it, and a recursive file list.
// The root comes from this file's own location, so a sandbox that copies scripts/ into a temp repo resolves there.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Parse a repo-relative JSON file (UTF-8). A missing or malformed file throws. */
export const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));

/**
 * Repo-relative paths (`dir/sub/name`, forward slashes) of the files under a repo-relative `dir`, depth first in
 * directory-listing order. `exts` keeps names ending in one of the extensions; `skip` names directories not entered.
 * A missing `dir` throws.
 */
export function walkFiles(dir, { exts = null, skip = [] } = {}) {
  return readdirSync(join(repoRoot, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return skip.includes(entry.name) ? [] : walkFiles(rel, { exts, skip });
    return !exts || exts.some((ext) => entry.name.endsWith(ext)) ? [rel] : [];
  });
}

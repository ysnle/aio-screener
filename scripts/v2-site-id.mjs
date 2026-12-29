import { isSnapshotMember } from './lib/snapshot-member.mjs';
// Name a Pages bundle by its complete file tree, independent of zip timestamps or file modes.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
const attempt = process.argv[3];
if (!root || !/^[1-9][0-9]*$/.test(attempt)) throw new Error('Missing build directory or CI attempt');
const paths = [];
function isSiteMember(name) {
  const match = name.match(/^data\/snapshots\/[\w-]+\/(.+)$/);
  if (match) return match[1] === 'manifest.json' || isSnapshotMember(match[1]);
  return /^(?:index\.html|manifest\.webmanifest|sw-v2\.js|icon\.svg|apple-touch-icon\.png|icon-(?:192|512)\.png|assets\/(?:[\w.-]+\.(?:js|css)|PretendardVariable-[\w-]+\.woff2)|data\/latest\.json)$/.test(name);
}
function scan(dir = '') {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const name = dir + entry.name;
    if (entry.isDirectory()) scan(name + '/');
    else if (entry.isFile() && isSiteMember(name)) {
      paths.push(name);
    } else throw new Error('Unexpected CI site member: ' + name);
  }
}
scan();
if (!paths.includes('index.html') || !paths.includes('data/latest.json') || !paths.some(name => name.endsWith('.js'))) {
  throw new Error('Missing CI site entry');
}
const tree = createHash('sha256');
for (const name of paths.sort()) {
  const hash = createHash('sha256').update(readFileSync(join(root, name))).digest('hex');
  tree.update(name + '\0' + hash + '\n');
}
console.log('aio-v2-' + tree.digest('hex') + '-' + attempt);

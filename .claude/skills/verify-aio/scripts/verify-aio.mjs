#!/usr/bin/env node
// Keep the skill entry point and CI on the same V2 driver.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = new URL('../../../../', import.meta.url);
const driver = fileURLToPath(new URL('scripts/verify-v2-browser.mjs', root));
const [command, ...args] = process.argv.slice(2);
if (command === 'list') {
  console.log('all (today, market, screener, stock, portfolio, library, offline AI)');
} else if (command === 'check' || command === 'doctor') {
  const result = spawnSync(process.execPath, ['--check', driver], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
  if (command === 'doctor') {
    const dist = new URL('v2/apps/web/dist/', root);
    if (!existsSync(new URL('index.html', dist))) throw Error('Missing V2 web build');
    const { manifestPath } = JSON.parse(readFileSync(new URL('data/latest.json', dist), 'utf8'));
    if (!existsSync(new URL('data/' + manifestPath, dist))) throw Error('Missing V2 snapshot');
  }
  console.log('V2 ' + command + ' OK');
} else if (command === 'drive' && args[0] === 'all') {
  const result = spawnSync(process.execPath, [driver, ...args.slice(1)], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} else {
  console.error('V2: list | check | doctor | drive all [--out directory] (automatic launch and cleanup)');
  process.exitCode = 2;
}

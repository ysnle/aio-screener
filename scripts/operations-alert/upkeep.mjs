#!/usr/bin/env node
// UPKEEP: one rolling issue (marker aio-manual-reference-expiry, kept from P1736 so the open issue carries on) for work a
// person does on a calendar, never a red watchdog run and never assigned:
//   - reference values the refresh audit wants recorded (D1-reference rows: AAII weekly survey, FOMC result, policy rates);
//   - hand-kept values past or near their window (scripts/ci-manual-reference-expiry-check.mjs --json);
//   - producer diagnostics a person resolves (producerDiagnostics): a scraped page whose shape has failed for more than
//     SHAPE_UPKEEP_AFTER_MS (event-briefs.json sourceShape) and a Korean index close the exchange series did not confirm
//     (market-temperature.json markets.<id>.exchangeCheck.unconfirmed). Both artifacts are in the job's checkout, so they
//     are read from public-data/ by default; until v60.99 only a console warning of the producer run said either.
// Before this, the reference rows failed the watchdog itself (--reference-strict) and shared the outage issue, so
// "the site is down" and "a weekly value is due" looked the same (#4: 242 comments).
//
//   node scripts/operations-alert/upkeep.mjs --expiry <expiry.json> --audit <audit-stdout.txt> --issue-body <out.md> [--github-output]
//     [--event-briefs <event-briefs.json>] [--market-temperature <market-temperature.json>]   (default: the checkout's public-data/)
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const UPKEEP_MARKER = '<!-- aio-manual-reference-expiry -->';
export const UPKEEP_TITLE = '[정기 관리] 손으로 기록할 값';

// The two forms scripts/ci-data-refresh-audit.mjs prints (strict: 'D1-reference | FAIL | B1=BLOCKED — record …';
// default: '::warning::D1-reference | B1=BLOCKED is published as-is …'). ci-workspace-contract-check pins both templates.
const REFERENCE_LINE = /D1-reference \| (?:FAIL \| )?((?:[A-Z]\d+=[A-Z_]+(?:, )?)+)/;

/** Reference rows the audit asks a person to record: [{ id, status, label, observedAt, detail }]. */
export function parseReferenceDue(auditText) {
  const text = String(auditText || '');
  const match = text.match(REFERENCE_LINE);
  if (!match) return [];
  const rows = new Map();
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    // | id | category | observed | age | cadence | status | detail |
    if (cells.length >= 8 && /^[A-Z]\d+$/.test(cells[1])) rows.set(cells[1], { label: cells[2], observedAt: cells[3], detail: cells[7] });
  }
  return [...match[1].matchAll(/([A-Z]\d+)=([A-Z_]+)/g)].map(([, id, status]) => ({ id, status, ...(rows.get(id) || { label: id, observedAt: '—', detail: '' }) }));
}

// A page shape failing this long is a parser to rewrite, not a page that answered oddly once.
export const SHAPE_UPKEEP_AFTER_MS = 24 * 3600000;

/**
 * Producer diagnostics that need a person: [{ key, kind: 'source-shape'|'exchange-close', label, since, detail }].
 * key is stable while the finding stands (the issue digest), so the issue is edited only when the list changes.
 */
export function producerDiagnostics({ eventBriefs = null, marketTemperature = null, now = Date.now() } = {}) {
  const rows = [];
  for (const [source, record] of Object.entries(eventBriefs?.sourceShape || {})) {
    const since = Date.parse(record?.failingSince || '');
    if (!Number.isFinite(since) || now - since <= SHAPE_UPKEEP_AFTER_MS) continue;
    rows.push({ key: `shape:${source}`, kind: 'source-shape', label: `이벤트 브리프 원천 ${source} 페이지 구조 변경 (${Math.floor((now - since) / 3600000)}시간째)`, since: record.failingSince, detail: `${record.status || 'shape-changed'}: ${record.detail || ''}` });
  }
  for (const [id, market] of Object.entries(marketTemperature?.markets || {})) {
    for (const row of Array.isArray(market?.exchangeCheck?.unconfirmed) ? market.exchangeCheck.unconfirmed : []) {
      rows.push({ key: `close:${id}:${row.date}`, kind: 'exchange-close', label: `${market.label || id} ${row.date} 종가 미확인`, since: row.date,
        detail: `Yahoo ${row.close} · 거래소 ${row.exchangeClose} (차이 ${row.deviationPct}%), Yahoo 값을 게시 중` });
    }
  }
  return rows.sort((a, b) => a.key.localeCompare(b.key));
}

/** Rolling upkeep issue from the expiry registry, the reference rows and the producer diagnostics. */
export function buildUpkeepIssue({ expiry, referenceDue = [], diagnostics = [] }) {
  const items = expiry?.items || [];
  const expired = items.filter((item) => item.held);
  const due = items.filter((item) => item.status === 'due');
  const digest = [String(expiry?.digest || '').split(',').filter(Boolean), referenceDue.map((row) => `ref:${row.id}=${row.status}`), diagnostics.map((row) => row.key)].flat().sort().join(',') || 'none';
  const alert = Boolean(expired.length || due.length || referenceDue.length || diagnostics.length);
  const md = (value) => value || '—';
  const lines = [
    UPKEEP_MARKER,
    `<!-- aio-manual-reference-expiry-digest:${digest} -->`,
    `## 정기 관리: 손으로 기록할 값 (${md(expiry?.today)} KST)`,
    '',
    '사이트 장애가 아닙니다. 화면은 이 값들을 날짜와 함께 그대로 보여 주고, 값을 기록하면 다음 데이터 점검이 이 목록을 줄이거나 이슈를 닫습니다.',
    ''
  ];
  if (referenceDue.length) {
    lines.push('### 기록할 기준값 (데이터 점검 D1-reference)', '', '| 항목 | 상태 | 마지막 관측 | 내용 |', '|---|---|---|---|',
      ...referenceDue.map((row) => `| ${row.label} (\`${row.id}\`) | ${row.status} | ${md(row.observedAt)} | ${String(row.detail || '').replace(/\|/g, '/').slice(0, 200)} |`), '');
  }
  if (expired.length) {
    lines.push('### 기한이 지난 수동 값', '', '| 항목 | 위치 | 확인일 | 기한 | 화면 처리 | 대신할 생산 데이터 |', '|---|---|---|---|---|---|',
      ...expired.map((item) => `| ${item.label} (\`${item.id}\`) | \`${item.where}\` | ${md(item.asOf)} | ${md(item.expiresAt)} | ${item.screen} | ${item.producer ? `\`${item.producer}\`` : '—'} |`), '');
  }
  if (diagnostics.length) {
    lines.push('### 생산 진단 (확인할 원천)', '', '| 항목 | 시작 | 내용 |', '|---|---|---|',
      ...diagnostics.map((row) => `| ${row.label} (\`${row.key}\`) | ${md(row.since)} | ${String(row.detail || '').replace(/\|/g, '/').slice(0, 200)} |`), '');
  }
  lines.push(due.length ? `곧 기한: ${due.map((item) => `\`${item.id}\` (${item.expiresAt})`).join(', ')}` : '곧 기한이 오는 값은 없습니다.', '',
    'Generated by `node scripts/operations-alert/upkeep.mjs` from `ci-data-refresh-audit.mjs --reference-strict`, `ci-manual-reference-expiry-check.mjs` (P1736), `public-data/event-briefs.json` sourceShape and `public-data/market-temperature.json` exchangeCheck.');
  return { alert, digest, body: `${lines.join('\n')}\n` };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };
  const readText = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };
  const expiryText = readText(option('--expiry'));
  const expiry = expiryText ? JSON.parse(expiryText) : { items: [], digest: '' };
  const referenceDue = parseReferenceDue(readText(option('--audit')));
  const readJson = (path) => { const text = readText(path); try { return text ? JSON.parse(text) : null; } catch { return null; } };
  const checkout = (file) => fileURLToPath(new URL(`../../public-data/${file}`, import.meta.url));
  const diagnostics = producerDiagnostics({ eventBriefs: readJson(option('--event-briefs') || checkout('event-briefs.json')),
    marketTemperature: readJson(option('--market-temperature') || checkout('market-temperature.json')) });
  const issue = buildUpkeepIssue({ expiry, referenceDue, diagnostics });
  if (option('--issue-body')) writeFileSync(option('--issue-body'), issue.body);
  if (args.includes('--github-output') && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `alert=${issue.alert}\ndigest=${issue.digest}\n`);
  console.log(`upkeep: alert=${issue.alert} reference=${referenceDue.map((row) => `${row.id}=${row.status}`).join(',') || 'none'} diagnostics=${diagnostics.map((row) => row.key).join(',') || 'none'} digest=${issue.digest}`);
}

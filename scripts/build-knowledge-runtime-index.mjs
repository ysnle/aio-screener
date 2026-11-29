import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { readJson } from './lib/repo-fs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const knowledgeDir = path.join(root, 'public-data', 'knowledge');

const [coverage, research, domains, articles] = ['coverage-matrix.json', 'research-dossiers.json', 'domain-dossiers.json', 'articles.json']
  .map((name) => readJson(`public-data/knowledge/${name}`));
const generatedAt = [coverage.generatedAt, research.generatedAt, domains.generatedAt, articles.generatedAt].filter(Boolean).sort().at(-1) || '1970-01-01T00:00:00.000Z';

const output = {
  schemaVersion: 'knowledge-runtime-status.v1',
  generatedAt,
  status: 'REFERENCE_PROGRESS_ONLY',
  boundary: 'Compact runtime counts only. Read the canonical artifacts for unit-level evidence and never infer completion from this summary.',
  coverage: {
    units: coverage.counts?.units || 0,
    coreLessons: coverage.counts?.coreLessons || 0,
    foundationLessons: coverage.counts?.foundationLessons || 0,
    taxonomyNodes: coverage.counts?.taxonomyNodes || 0
  },
  research: {
    total: research.counts?.total || 0,
    researched: research.counts?.researched || 0,
    inProgress: research.counts?.researchInProgress || 0,
    required: research.counts?.researchRequired || 0
  },
  domains: {
    total: domains.counts?.domains || 0,
    taxonomyNodes: domains.counts?.taxonomyNodes || 0,
    deepBranches: domains.counts?.deepBranches || 0
  },
  articles: {
    total: articles.counts?.total || 0,
    principles: articles.counts?.principles || 0,
    atlasFoundations: articles.counts?.atlasFoundations || 0
  },
  humanReviewComplete: false,
  publicationReady: false
};

const target = path.join(knowledgeDir, 'status-summary.json');
await atomicWriteFile(target, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ target: path.relative(root, target), bytes: Buffer.byteLength(JSON.stringify(output)), counts: output }, null, 2));

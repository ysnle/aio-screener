import { join } from 'node:path';
import {
  LibrarySnapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
  asIsoDay,
  type AtlasEdge,
  type AtlasNode,
  type GlossaryTerm,
  type IsoDay,
  type LibrarySnapshot,
  type MasterManager,
  type PrincipleEntry,
} from '@aio/contracts';
import {
  finiteOrNull,
  isRecord,
  nonEmptyStringOrNull,
  nonNegativeOrNull,
  parseCsvLine,
  readOptionalJsonFile,
  roundTo,
} from './fs-utils';
import { buildAiEcosystemAtlas } from './ai-ecosystem-builder';
import { buildInstitutionalOutlooks2027 } from './institutional-outlooks-2027';

export interface V1PrinciplesCatalog {
  readonly reviewedAt?: string;
  readonly lessons?: readonly Record<string, unknown>[];
}

export interface V1LessonLibrary {
  readonly revision?: string;
  readonly lessons?: readonly Record<string, unknown>[];
  readonly sources?: readonly { readonly id?: string; readonly title?: string; readonly url?: string; readonly publisher?: string }[];
}

interface V1NodeGuidesFile {
  readonly nodes?: readonly {
    readonly id?: string;
    readonly definition?: string;
    readonly intuition?: string;
    readonly mechanism?: string;
    readonly kpi?: string;
    readonly connection?: string;
    readonly risk?: string;
  }[];
}

interface V1DomainGuidesFile {
  readonly guides?: readonly {
    readonly id?: string;
    readonly definition?: string;
    readonly mechanism?: string;
    readonly unit?: string;
    readonly bottleneck?: string;
    readonly verificationQuestion?: string;
    readonly nodeIds?: readonly string[];
  }[];
}

export interface V1AtlasFoundations {
  readonly layers?: readonly {
    readonly id?: string;
    readonly title?: string;
    readonly summary?: string;
    readonly modules?: readonly string[];
  }[];
  readonly moduleIndex?: readonly {
    readonly id?: string;
    readonly layerId?: string;
    readonly title?: string;
    readonly summary?: string;
  }[];
}

export interface V1AtlasPlayerRegistry {
  readonly players?: readonly {
    readonly playerId?: string;
    readonly ticker?: string;
    readonly name?: string;
    readonly layerIds?: readonly string[];
    readonly taxonomyNodeIds?: readonly string[];
  }[];
}

export interface V1RelationshipGuides {
  readonly guides?: readonly {
    readonly id?: string;
    readonly title?: string;
    readonly nodes?: readonly {
      readonly id?: string;
      readonly label?: string;
      readonly group?: string;
      readonly layer?: number;
      readonly symbols?: readonly string[];
      readonly role?: string;
      readonly definition?: string;
      readonly importance?: string;
      readonly mechanism?: string;
      readonly invalidation?: string;
    }[];
    readonly edges?: readonly {
      readonly from?: string;
      readonly to?: string;
      readonly kind?: string;
      readonly type?: string;
      readonly label?: string;
    }[];
  }[];
}

export interface V1MastersIndex {
  readonly reviewedAt?: string;
  readonly latestAvailablePeriod?: string;
  readonly managers?: readonly {
    readonly id?: string;
    readonly displayName?: string;
    readonly name?: string;
    readonly profileType?: string;
    readonly status?: string;
  }[];
}

export interface V1MastersHoldingsSummary {
  readonly managers?: readonly {
    readonly id?: string;
    readonly cik?: string | null;
    readonly latestAvailablePeriod?: string | null;
    readonly verification?: {
      readonly parsedValueTotal?: number | null;
      readonly reportedPositionCount?: number | null;
      readonly fullRowCount?: number | null;
      readonly cover?: { readonly filingManager?: string | null };
    };
  }[];
  readonly holdings?: readonly Record<string, unknown>[];
  readonly managerShards?: Readonly<Record<string, { readonly url?: string; readonly reportPeriod?: string; readonly accession?: string }>>;
}

export interface MasterHoldingOutput {
  readonly rank: number;
  readonly symbol?: string;
  readonly ticker?: string;
  readonly name: string;
  readonly issuer: string;
  readonly cusip?: string;
  readonly shares: number;
  readonly valueUsd: number;
  readonly weightPct: number | null;
  readonly changePct: number | null;
  readonly status?: string;
  readonly activity?: string;
  readonly putCall?: 'Call' | 'Put';
  readonly shareType?: string;
}

export interface MasterShardOutput {
  readonly schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  readonly managerId: string;
  readonly name: string;
  readonly firm: string;
  readonly cik: string | null;
  readonly profileType: string;
  readonly latestFilingDate: IsoDay | null;
  readonly totalValueUsd: number | null;
  readonly holdingCount: number;
  readonly holdings: readonly MasterHoldingOutput[];
}

export interface BuiltLibraryBundle {
  readonly library: LibrarySnapshot;
  readonly masterShards: ReadonlyMap<string, MasterShardOutput>;
}

const UNFINISHED_MARKER_RE = /(미작성|작성\s*예정|준비\s*중|로딩\s*중|\bTODO\b|\bTBD\b|\bPENDING\b|RECONSTRUCTION_REQUIRED)/i;
const MACRO_GUIDE_IDS = new Set<string>(['neutral-rate-policy-gap']);

function isCompletedText(text: string | null): text is string {
  return text !== null && text.length >= 12 && !UNFINISHED_MARKER_RE.test(text);
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function buildPrinciples(
  catalog: V1PrinciplesCatalog | null,
  lessonLibrary: V1LessonLibrary | null,
  nodeGuides: V1NodeGuidesFile | null,
  relationshipGuides: V1RelationshipGuides | null,
  fallbackAsOf: IsoDay,
): PrincipleEntry[] {
  const entries: PrincipleEntry[] = [];
  const seenIds = new Set<string>();
  const sourceTitleById = new Map<string, string>();
  for (const s of lessonLibrary?.sources ?? []) {
    if (s.id) sourceTitleById.set(s.id, s.title ?? s.publisher ?? s.id);
  }

  // 1. Rich authored lesson-library entries first so the default landing view reads substantively.
  for (const lesson of lessonLibrary?.lessons ?? []) {
    const status = nonEmptyStringOrNull(lesson.status);
    if (status !== 'AUTHORED_REFERENCE' && status !== 'VERIFIED') continue;
    const id = nonEmptyStringOrNull(lesson.id);
    const title = nonEmptyStringOrNull(lesson.title);
    const definition = nonEmptyStringOrNull(lesson.definition);
    const mechanism = nonEmptyStringOrNull(lesson.mechanism);
    const example = nonEmptyStringOrNull(lesson.example);
    const counterScenario = nonEmptyStringOrNull(lesson.counterScenario);
    const verificationQuestion = nonEmptyStringOrNull(lesson.verificationQuestion);
    const diagram = nonEmptyStringOrNull(lesson.diagram);
    const verifiedAt = asIsoDay(lesson.reviewedAt);
    if (!id || !title || !verifiedAt || !isCompletedText(definition) || seenIds.has(id)) continue;
    seenIds.add(id);

    const sections = [definition];
    if (mechanism) sections.push(`**작동 원리**\n${mechanism}`);
    if (example) sections.push(`**사례**\n${example}`);
    if (counterScenario) sections.push(`**반대 시나리오**\n${counterScenario}`);
    if (verificationQuestion) sections.push(`**검증 질문**\n${verificationQuestion}`);
    if (diagram) sections.push(`**구조 흐름**: ${diagram}`);
    const sourceIds = Array.isArray(lesson.sourceIds)
      ? lesson.sourceIds.filter((x): x is string => typeof x === 'string')
      : [];
    const sources = sourceIds.map((sid) => sourceTitleById.get(sid) ?? sid);

    entries.push({
      id,
      title,
      category: nonEmptyStringOrNull(lesson.level) ?? '원리',
      summary: nonEmptyStringOrNull(lesson.summary) ?? definition.slice(0, 140),
      bodyMarkdown: sections.join('\n\n'),
      verifiedAt,
      sources,
    });
  }

  // 2. Macro interest-rate relationship guides belong in principles, not AI Industry Atlas.
  for (const guide of relationshipGuides?.guides ?? []) {
    const gid = nonEmptyStringOrNull(guide.id);
    if (!gid || !MACRO_GUIDE_IDS.has(gid) || seenIds.has(gid)) continue;
    const sections: string[] = [];
    for (const node of guide.nodes ?? []) {
      const label = nonEmptyStringOrNull(node.label);
      const def = nonEmptyStringOrNull(node.definition);
      if (!label || !def) continue;
      const lines = [`### ${label}`, def];
      const importance = nonEmptyStringOrNull(node.importance);
      const mechanism = nonEmptyStringOrNull(node.mechanism);
      const invalidation = nonEmptyStringOrNull(node.invalidation);
      if (importance) lines.push(`- **의미**: ${importance}`);
      if (mechanism) lines.push(`- **작동 경로**: ${mechanism}`);
      if (invalidation) lines.push(`- **주의**: ${invalidation}`);
      sections.push(lines.join('\n'));
    }
    if (sections.length === 0) continue;
    seenIds.add(gid);
    entries.push({
      id: gid,
      title: nonEmptyStringOrNull(guide.title) ?? '중립금리와 정책 스탠스',
      category: '거시·통화정책',
      summary: '실질 중립금리(r*), 장기 기대인플레이션, 명목 중립금리와 정책 격차를 연결해 통화정책 스탠스를 읽는 틀입니다.',
      bodyMarkdown: sections.join('\n\n'),
      verifiedAt: asIsoDay(catalog?.reviewedAt) ?? fallbackAsOf,
      sources: ['New York Fed LW·HLW Model Reference'],
    });
  }

  // 3. Catalog lessons enriched with matching node-guides text so none remain 1-sentence stubs.
  const guideByNodeId = new Map<string, NonNullable<V1NodeGuidesFile['nodes']>[number]>();
  for (const g of nodeGuides?.nodes ?? []) {
    if (g.id) guideByNodeId.set(g.id, g);
  }
  for (const lesson of catalog?.lessons ?? []) {
    const id = nonEmptyStringOrNull(lesson.id);
    const title = nonEmptyStringOrNull(lesson.title);
    const summary = nonEmptyStringOrNull(lesson.summary);
    const body = nonEmptyStringOrNull(lesson.body);
    const verifiedAt = asIsoDay(lesson.reviewedAt) ?? asIsoDay(catalog?.reviewedAt) ?? fallbackAsOf;
    if (!id || !title || !isCompletedText(summary) || !isCompletedText(body) || seenIds.has(id)) continue;
    seenIds.add(id);

    const sections: string[] = [body];
    const nodeIds = Array.isArray(lesson.nodeIds)
      ? lesson.nodeIds.filter((x): x is string => typeof x === 'string')
      : [];
    for (const nid of nodeIds) {
      const ng = guideByNodeId.get(nid);
      if (!ng) continue;
      const lines: string[] = [];
      if (nonEmptyStringOrNull(ng.definition)) lines.push(ng.definition!.trim());
      if (nonEmptyStringOrNull(ng.intuition)) lines.push(`- **핵심 직관**: ${ng.intuition!.trim()}`);
      if (nonEmptyStringOrNull(ng.mechanism)) lines.push(`- **작동 원리**: ${ng.mechanism!.trim()}`);
      if (nonEmptyStringOrNull(ng.kpi)) lines.push(`- **점검 지표**: ${ng.kpi!.trim()}`);
      if (nonEmptyStringOrNull(ng.risk)) lines.push(`- **유의점**: ${ng.risk!.trim()}`);
      if (lines.length > 0) sections.push(lines.join('\n'));
    }

    entries.push({
      id,
      title,
      category: nonEmptyStringOrNull(lesson.level) ?? '기초',
      summary,
      bodyMarkdown: sections.join('\n\n'),
      verifiedAt,
      sources: [],
    });
  }

  return entries;
}

function mapEdgeKind(raw: string | undefined): AtlasEdge['kind'] {
  if (!raw) return 'dependency';
  const lower = raw.toLowerCase();
  if (lower.includes('supply')) return 'supply';
  if (lower.includes('capex')) return 'capex';
  if (lower.includes('rev')) return 'revenue';
  if (lower.includes('fund')) return 'funding';
  return 'dependency';
}

const AI_VALUE_CHAIN_LAYERS: readonly {
  readonly id: string;
  readonly layer: number;
  readonly label: string;
  readonly role: string;
  readonly symbols: readonly string[];
}[] = [
  { id: 'L1-power', layer: 1, label: '전력·에너지·열관리', role: '데이터센터 전력 공급, 송배전, 냉각 및 인프라 소재', symbols: ['CEG', 'VST', 'ETN', 'VRT', 'GEV', '267260.KS'] },
  { id: 'L2-design', layer: 2, label: '설계·IP·EDA', role: '반도체 설계 자동화, 아키텍처 IP 및 커스텀 칩 설계', symbols: ['SNPS', 'CDNS', 'ARM'] },
  { id: 'L3-equip', layer: 3, label: '장비·소재', role: 'EUV 노광·증착·식각 공정 장비와 전공정 특수가스·소재', symbols: ['ASML', 'AMAT', 'LRCX', 'KLAC', '042700.KS'] },
  { id: 'L4-foundry', layer: 4, label: '파운드리·첨단 패키징', role: '선단 공정 위탁생산, CoWoS·하이브리드 본딩 및 테스트', symbols: ['TSM', '005930.KS', 'INTC', 'AMKR'] },
  { id: 'L5-compute', layer: 5, label: '연산·메모리·스토리지', role: 'AI 가속기(GPU·ASIC), HBM·DRAM 및 기업용 SSD/NAND', symbols: ['NVDA', 'AMD', 'AVGO', 'MU', '000660.KS', 'MRVL', 'QCOM'] },
  { id: 'L6-network', layer: 6, label: '네트워킹·포토닉스·클라우드', role: '고속 인터커넥트, 광통신(CPO), 랙 시스템 및 하이퍼스케일 운영', symbols: ['ANET', 'COHR', 'LITE', 'CIEN', 'DELL', 'SMCI', 'MSFT', 'AMZN', 'GOOGL'] },
  { id: 'L7-apps', layer: 7, label: '응용·경제성·수요', role: 'AI 모델·엔터프라이즈 소프트웨어, 온디바이스 및 자본효율(FCF)', symbols: ['META', 'ORCL', 'PLTR', 'NOW', 'CRM', 'SNOW', 'AAPL', 'TSLA'] },
];

const GUIDE_NODE_LAYER_MAP: Readonly<Record<string, { readonly layer: number; readonly symbols: readonly string[] }>> = {
  // ai-datacenter-gigawatt-to-token
  'generation-grid': { layer: 1, symbols: ['CEG', 'VST', 'GEV'] },
  'substation-distribution': { layer: 1, symbols: ['ETN', '267260.KS'] },
  'construction-electrical': { layer: 1, symbols: ['ETN', 'PWR'] },
  thermal: { layer: 1, symbols: ['VRT', 'TT'] },
  'rack-system': { layer: 6, symbols: ['DELL', 'SMCI', 'NVDA'] },
  'optical-network': { layer: 6, symbols: ['COHR', 'LITE', 'ANET', 'CIEN'] },
  'demand-offtake': { layer: 7, symbols: ['MSFT', 'AMZN', 'GOOGL', 'META'] },
  // semiconductor-supply-network
  'rnd-ip-eda': { layer: 2, symbols: ['SNPS', 'CDNS', 'ARM'] },
  'chip-design': { layer: 2, symbols: ['NVDA', 'AMD', 'AVGO', 'MRVL'] },
  'equipment-materials': { layer: 3, symbols: ['ASML', 'AMAT', 'LRCX', 'KLAC'] },
  'wafer-fab': { layer: 4, symbols: ['TSM', '005930.KS', 'INTC'] },
  'packaging-test': { layer: 4, symbols: ['TSM', 'AMKR', '042700.KS'] },
  'board-system': { layer: 6, symbols: ['APH', 'DELL', 'SMCI'] },
  'end-demand': { layer: 7, symbols: ['MSFT', 'AMZN', 'GOOGL', 'ORCL', 'META'] },
  // cpo-supply-map
  'switch-asic': { layer: 5, symbols: ['AVGO', 'MRVL', 'NVDA'] },
  'sip-modulator': { layer: 6, symbols: ['COHR', 'INTC', 'TSM'] },
  'inp-laser': { layer: 6, symbols: ['COHR', 'LITE'] },
  'bond-package': { layer: 4, symbols: ['TSM', 'ASE', 'AMKR'] },
  'fiber-connector': { layer: 6, symbols: ['GLW', 'APH', 'CIEN'] },
  'standard-demand': { layer: 6, symbols: ['META', 'MSFT', 'GOOGL'] },
  // nand-inference-fcf
  'context-growth': { layer: 7, symbols: ['NVDA', 'MSFT', 'GOOGL'] },
  'kv-cache': { layer: 5, symbols: ['MU', '000660.KS', '005930.KS'] },
  'enterprise-ssd': { layer: 5, symbols: ['MU', '005930.KS', '000660.KS', 'WDC'] },
  'bics-roadmap': { layer: 5, symbols: ['WDC', '005930.KS'] },
  nbm: { layer: 5, symbols: ['MU', 'WDC'] },
  'capital-efficiency': { layer: 7, symbols: ['TSM', 'MU', 'MSFT'] },
  'financial-targets': { layer: 7, symbols: ['MU', 'WDC'] },
  'fcf-per-share': { layer: 7, symbols: ['MSFT', 'NVDA', 'META'] },
  'hbf-option': { layer: 5, symbols: ['000660.KS', '005930.KS', 'MU'] },
};

const DOMAIN_GUIDE_LAYER_MAP: Readonly<Record<string, { readonly layer: number; readonly label: string; readonly symbols: readonly string[] }>> = {
  'domain-power-grid': { layer: 1, label: '전력·송배전 인프라', symbols: ['CEG', 'VST', 'ETN', 'GEV'] },
  'domain-aidc-cooling': { layer: 1, label: 'AI 데이터센터·냉각', symbols: ['VRT', 'ETN', 'DELL'] },
  'domain-resources-materials': { layer: 1, label: '자원·소재·산업재', symbols: ['FCX', 'LIN', 'CAT'] },
  'domain-foundry-equipment': { layer: 3, label: '파운드리 공정·장비·소재', symbols: ['ASML', 'AMAT', 'LRCX', 'KLAC'] },
  'domain-packaging-substrate': { layer: 4, label: '첨단 패키징·기판', symbols: ['TSM', '005930.KS', '042700.KS'] },
  'domain-compute-silicon': { layer: 5, label: '연산 실리콘 (GPU·ASIC·CPU)', symbols: ['NVDA', 'AMD', 'AVGO', 'MRVL'] },
  'domain-memory-storage': { layer: 5, label: '메모리·스토리지 (HBM·SSD)', symbols: ['MU', '000660.KS', '005930.KS'] },
  'domain-network-photonics': { layer: 6, label: '네트워크·포토닉스', symbols: ['ANET', 'COHR', 'LITE', 'CIEN'] },
  'domain-cloud-platform': { layer: 6, label: '하이퍼스케일 클라우드', symbols: ['MSFT', 'AMZN', 'GOOGL', 'ORCL'] },
  'domain-neocloud-finance': { layer: 6, label: '네오클라우드·설비 금융', symbols: ['ORCL', 'DELL', 'SMCI'] },
  'domain-ai-applications': { layer: 7, label: 'AI 애플리케이션·SaaS', symbols: ['PLTR', 'NOW', 'CRM', 'SNOW', 'ADBE'] },
  'domain-ai-economics': { layer: 7, label: 'AI 경제성·ROIC·FCF', symbols: ['MSFT', 'META', 'NVDA'] },
  'domain-on-device-physical-ai': { layer: 7, label: '온디바이스 AI', symbols: ['AAPL', 'QCOM', 'ARM'] },
  'domain-physical-ai-robotics': { layer: 7, label: '피지컬 AI·로보틱스', symbols: ['TSLA', 'NVDA'] },
};

function buildAtlas(
  domainGuides: V1DomainGuidesFile | null,
  playerRegistry: V1AtlasPlayerRegistry | null,
  relationshipGuides: V1RelationshipGuides | null,
): { nodes: AtlasNode[]; edges: AtlasEdge[] } {
  const nodes: AtlasNode[] = [];
  const edges: AtlasEdge[] = [];
  const nodeIds = new Set<string>();

  const playerSymbolsByTax = new Map<string, Set<string>>();
  for (const player of playerRegistry?.players ?? []) {
    const sym = nonEmptyStringOrNull(player.ticker)?.toUpperCase();
    if (!sym) continue;
    for (const taxId of player.taxonomyNodeIds ?? []) {
      const set = playerSymbolsByTax.get(taxId) ?? new Set<string>();
      set.add(sym);
      playerSymbolsByTax.set(taxId, set);
    }
  }

  // 1. Canonical 7-layer Korean backbone (L1 전력 -> L7 응용·수요).
  for (let i = 0; i < AI_VALUE_CHAIN_LAYERS.length; i += 1) {
    const def = AI_VALUE_CHAIN_LAYERS[i]!;
    nodeIds.add(def.id);
    nodes.push({
      id: def.id,
      layer: def.layer,
      label: def.label,
      symbols: [...def.symbols],
      role: def.role,
    });
    if (i > 0) {
      edges.push({ from: AI_VALUE_CHAIN_LAYERS[i - 1]!.id, to: def.id, kind: 'supply', label: '공급망 연결' });
    }
  }

  // 2. Rich Korean domain guides distributed into their actual AI value-chain layers.
  for (const guide of domainGuides?.guides ?? []) {
    const gid = nonEmptyStringOrNull(guide.id);
    const meta = gid ? DOMAIN_GUIDE_LAYER_MAP[gid] : undefined;
    if (!gid || !meta || nodeIds.has(gid)) continue;
    const role = nonEmptyStringOrNull(guide.definition) ?? '';
    const taxSyms = new Set<string>(meta.symbols);
    for (const nid of guide.nodeIds ?? []) {
      for (const s of playerSymbolsByTax.get(nid) ?? []) taxSyms.add(s);
    }
    nodeIds.add(gid);
    nodes.push({
      id: gid,
      layer: meta.layer,
      label: meta.label,
      symbols: Array.from(taxSyms).slice(0, 8),
      role,
    });
  }

  // 3. AI-only relationship guide nodes mapped cleanly to Layers 1–7 (excludes macro neutral-rate guide).
  for (const guide of relationshipGuides?.guides ?? []) {
    const gid = nonEmptyStringOrNull(guide.id);
    if (!gid || MACRO_GUIDE_IDS.has(gid)) continue;
    for (const n of guide.nodes ?? []) {
      const id = nonEmptyStringOrNull(n.id);
      const label = nonEmptyStringOrNull(n.label);
      if (!id || !label || nodeIds.has(id)) continue;
      const mapped = GUIDE_NODE_LAYER_MAP[id];
      const layerNum = mapped?.layer ?? (typeof n.layer === 'number' && Number.isInteger(n.layer) && n.layer >= 1 && n.layer <= 7 ? n.layer : 5);
      const explicitSyms = Array.isArray(n.symbols) ? n.symbols.filter((s): s is string => typeof s === 'string' && s.trim().length > 0) : [];
      const symbols = explicitSyms.length > 0 ? explicitSyms : [...(mapped?.symbols ?? [])];
      nodeIds.add(id);
      nodes.push({
        id,
        layer: layerNum,
        label,
        symbols,
        role: nonEmptyStringOrNull(n.role) ?? nonEmptyStringOrNull(n.definition) ?? nonEmptyStringOrNull(n.importance) ?? '',
      });
    }
    for (const e of guide.edges ?? []) {
      const from = nonEmptyStringOrNull(e.from);
      const to = nonEmptyStringOrNull(e.to);
      if (!from || !to || !nodeIds.has(from) || !nodeIds.has(to)) continue;
      edges.push({
        from,
        to,
        kind: mapEdgeKind(e.type ?? e.kind),
        ...(nonEmptyStringOrNull(e.label) ? { label: nonEmptyStringOrNull(e.label)! } : {}),
      });
    }
  }

  return { nodes, edges };
}

function mapHoldingAction(raw: string | null): string | undefined {
  if (!raw) return undefined;
  switch (raw.toUpperCase()) {
    case 'NEW':
      return '신규';
    case 'INCREASED':
      return '확대';
    case 'REDUCED':
      return '축소';
    case 'UNCHANGED':
      return '유지';
    case 'EXITED':
      return '전량 매도';
    case 'UNAVAILABLE':
      return undefined;
    default:
      return undefined;
  }
}

function buildMasters(params: {
  readonly repoRoot: string;
  readonly mastersIndex: V1MastersIndex | null;
  readonly holdingsSummary: V1MastersHoldingsSummary | null;
}): { masters: MasterManager[]; shards: Map<string, MasterShardOutput> } {
  const masters: MasterManager[] = [];
  const shards = new Map<string, MasterShardOutput>();

  const summaryById = new Map<string, NonNullable<V1MastersHoldingsSummary['managers']>[number]>();
  for (const m of params.holdingsSummary?.managers ?? []) {
    if (m.id) summaryById.set(m.id, m);
  }

  const topHoldingsByManager = new Map<string, Record<string, unknown>[]>();
  for (const h of params.holdingsSummary?.holdings ?? []) {
    const mid = nonEmptyStringOrNull(h.managerId);
    if (!mid) continue;
    const list = topHoldingsByManager.get(mid) ?? [];
    list.push(h);
    topHoldingsByManager.set(mid, list);
  }

  for (const manager of params.mastersIndex?.managers ?? []) {
    const id = nonEmptyStringOrNull(manager.id);
    if (!id) continue;
    const sum = summaryById.get(id);
    const displayName = decodeHtmlEntities(nonEmptyStringOrNull(manager.displayName) ?? nonEmptyStringOrNull(manager.name) ?? id);
    const firm = decodeHtmlEntities(nonEmptyStringOrNull(sum?.verification?.cover?.filingManager) ?? displayName);
    const cik = nonEmptyStringOrNull(sum?.cik);
    const latestFilingDate = asIsoDay(sum?.latestAvailablePeriod) ?? asIsoDay(params.mastersIndex?.latestAvailablePeriod);
    const totalValueUsd = nonNegativeOrNull(sum?.verification?.parsedValueTotal);
    const holdingCountRaw =
      finiteOrNull(sum?.verification?.reportedPositionCount) ??
      finiteOrNull(sum?.verification?.fullRowCount) ??
      (topHoldingsByManager.get(id)?.length ?? 0);
    const holdingCount = Math.max(0, Math.trunc(holdingCountRaw));
    const shardPath = `masters/${id}.json`;

    masters.push({
      id,
      name: displayName,
      firm,
      cik,
      latestFilingDate: manager.profileType === 'METHOD_ONLY' ? null : latestFilingDate,
      totalValueUsd: manager.profileType === 'METHOD_ONLY' ? null : totalValueUsd,
      holdingCount: manager.profileType === 'METHOD_ONLY' ? 0 : holdingCount,
      shardPath,
    });

    const summaryRows = topHoldingsByManager.get(id) ?? [];
    const positionKeyOf = (row: Record<string, unknown>): string | null =>
      nonEmptyStringOrNull(row.key) ??
      nonEmptyStringOrNull(row.cusipNormalized) ??
      nonEmptyStringOrNull(row.cusip) ??
      nonEmptyStringOrNull(row.issuer);

    // Aggregate manager sub-rows from diskShard only when the disk shard contains the full filing
    // (or covers >=85% of total reported value). Partial 200-row shards are SEC XML alphabetical
    // prefixes (0-9/A) and must not pollute value-ranked top holdings from holdings-summary.json.
    const aggregatedByKey = new Map<string, Record<string, unknown>>();
    const shardMeta = params.holdingsSummary?.managerShards?.[id];
    const diskRel = shardMeta?.url?.replace(/^\.\//, '');
    if (diskRel) {
      const diskShard = readOptionalJsonFile<{ holdings?: Record<string, unknown>[] }>(
        join(params.repoRoot, diskRel),
      );
      const shardRows = Array.isArray(diskShard?.holdings) ? diskShard.holdings : [];
      const fullRowCount = finiteOrNull(sum?.verification?.fullRowCount);
      const shardValueSum = shardRows.reduce(
        (acc, r) => acc + (isRecord(r) && typeof r.value === 'number' && Number.isFinite(r.value) && r.value > 0 ? r.value : 0),
        0,
      );
      const valueCoverage = totalValueUsd !== null && totalValueUsd > 0 ? shardValueSum / totalValueUsd : 0;
      const shardIsCompleteEnough =
        summaryRows.length === 0 ||
        (fullRowCount !== null && fullRowCount > 0 && shardRows.length >= fullRowCount) ||
        valueCoverage >= 0.85;
      if (shardIsCompleteEnough) {
        for (const row of shardRows) {
          if (!isRecord(row) || typeof row.value !== 'number' || !Number.isFinite(row.value) || row.value < 0) continue;
          const k = positionKeyOf(row);
          if (!k) continue;
          const existing = aggregatedByKey.get(k);
          if (!existing) {
            aggregatedByKey.set(k, { ...row });
          } else {
            existing.value = (Number(existing.value) || 0) + (Number(row.value) || 0);
            existing.shares = (Number(existing.shares) || 0) + (Number(row.shares) || 0);
            if (!nonEmptyStringOrNull(existing.tickerExact) && nonEmptyStringOrNull(row.tickerExact)) {
              existing.tickerExact = row.tickerExact;
            }
          }
        }
      }
    }

    // Overlay verified aggregated top rows from holdings-summary (includes priorShares & action).
    for (const sr of summaryRows) {
      const k = positionKeyOf(sr);
      if (!k) continue;
      aggregatedByKey.set(k, { ...sr });
    }
    const rawHoldings = Array.from(aggregatedByKey.values());

    const holdings: MasterHoldingOutput[] = rawHoldings
      .filter((h) => isRecord(h) && typeof h.value === 'number' && Number.isFinite(h.value) && h.value >= 0)
      .slice()
      .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
      .slice(0, 60)
      .map((h, idx) => {
        const issuer = decodeHtmlEntities(nonEmptyStringOrNull(h.issuer) ?? 'Unknown');
        const ticker = nonEmptyStringOrNull(h.tickerExact) ?? nonEmptyStringOrNull(h.ticker);
        const cusip = nonEmptyStringOrNull(h.cusipNormalized) ?? nonEmptyStringOrNull(h.cusip);
        const valueUsd = Number(h.value) || 0;
        const shares = Math.max(0, Math.round(Number(h.shares) || 0));
        const priorShares = finiteOrNull(h.priorShares);
        const changePct = priorShares !== null && priorShares > 0 ? roundTo(((shares - priorShares) / priorShares) * 100, 1) : null;
        const weightPct = totalValueUsd !== null && totalValueUsd > 0 ? roundTo((valueUsd / totalValueUsd) * 100, 2) : null;
        const actionLabel = mapHoldingAction(nonEmptyStringOrNull(h.action));
        const rawPutCall = nonEmptyStringOrNull(h.putCall)?.toLowerCase();
        const putCall: 'Call' | 'Put' | undefined =
          rawPutCall === 'call' ? 'Call' : rawPutCall === 'put' ? 'Put' : undefined;
        const shareType = nonEmptyStringOrNull(h.shareType) ?? undefined;

        return {
          rank: idx + 1,
          ...(ticker ? { symbol: ticker.toUpperCase(), ticker: ticker.toUpperCase() } : {}),
          name: issuer,
          issuer,
          ...(cusip ? { cusip } : {}),
          shares,
          valueUsd,
          weightPct,
          changePct,
          ...(actionLabel ? { status: actionLabel, activity: actionLabel } : {}),
          ...(putCall ? { putCall } : {}),
          ...(shareType ? { shareType } : {}),
        };
      });

    shards.set(id, {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      managerId: id,
      name: displayName,
      firm,
      cik,
      profileType: nonEmptyStringOrNull(manager.profileType) ?? 'LIVE_13F',
      latestFilingDate: manager.profileType === 'METHOD_ONLY' ? null : latestFilingDate,
      totalValueUsd: manager.profileType === 'METHOD_ONLY' ? null : totalValueUsd,
      holdingCount: manager.profileType === 'METHOD_ONLY' ? 0 : holdingCount,
      holdings: manager.profileType === 'METHOD_ONLY' ? [] : holdings,
    });
  }

  return { masters, shards };
}

function buildGlossary(rawGlossary: unknown): GlossaryTerm[] {
  if (!Array.isArray(rawGlossary)) return [];
  const terms: GlossaryTerm[] = [];
  const seen = new Set<string>();

  for (const item of rawGlossary) {
    if (!isRecord(item)) continue;
    const term = nonEmptyStringOrNull(item.term);
    const definition = nonEmptyStringOrNull(item.def) ?? nonEmptyStringOrNull(item.definition);
    if (!term || !definition || seen.has(term)) continue;
    seen.add(term);

    const aliases =
      typeof item.alias === 'string'
        ? parseCsvLine(item.alias)
        : Array.isArray(item.aliases)
          ? item.aliases.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
    const example = nonEmptyStringOrNull(item.example) ?? undefined;

    terms.push({
      term,
      aliases,
      category: nonEmptyStringOrNull(item.cat) ?? nonEmptyStringOrNull(item.category) ?? '일반',
      definition,
      ...(example ? { example } : {}),
    });
  }

  return terms;
}

/** Builds validated `library.json` plus sorted per-manager `masters/<id>.json` shards. */
export function buildLibraryBundle(params: {
  readonly repoRoot: string;
  readonly asOf: IsoDay;
  readonly principlesCatalog: V1PrinciplesCatalog | null;
  readonly lessonLibrary: V1LessonLibrary | null;
  readonly atlasFoundations: V1AtlasFoundations | null;
  readonly atlasPlayers: V1AtlasPlayerRegistry | null;
  readonly relationshipGuides: V1RelationshipGuides | null;
  readonly mastersIndex: V1MastersIndex | null;
  readonly holdingsSummary: V1MastersHoldingsSummary | null;
  readonly rawGlossary: unknown;
}): BuiltLibraryBundle {
  const nodeGuides = readOptionalJsonFile<V1NodeGuidesFile>(join(params.repoRoot, 'public-data', 'principles', 'node-guides.json'));
  const domainGuides = readOptionalJsonFile<V1DomainGuidesFile>(join(params.repoRoot, 'public-data', 'atlas', 'domain-guides.json'));
  const companyGraph = readOptionalJsonFile<Record<string, unknown>>(join(params.repoRoot, 'public-data', 'company-profiles', 'graph.json'));
  const capitalFlows = readOptionalJsonFile<Record<string, unknown>>(join(params.repoRoot, 'public-data', 'atlas', 'capital-flows.json'));
  const principles = buildPrinciples(
    params.principlesCatalog,
    params.lessonLibrary,
    nodeGuides,
    params.relationshipGuides,
    params.asOf,
  );
  const atlas = buildAtlas(domainGuides, params.atlasPlayers, params.relationshipGuides);
  const aiEcosystem = buildAiEcosystemAtlas({
    companyGraph,
    capitalFlows,
    relationshipGuides: params.relationshipGuides,
  });
  const institutionalOutlooks2027 = buildInstitutionalOutlooks2027();
  const { masters, shards } = buildMasters({
    repoRoot: params.repoRoot,
    mastersIndex: params.mastersIndex,
    holdingsSummary: params.holdingsSummary,
  });
  const glossary = buildGlossary(params.rawGlossary);

  const library = LibrarySnapshotSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    asOf: params.asOf,
    principles,
    atlas,
    masters,
    glossary,
    aiEcosystem,
    institutionalOutlooks2027,
  });

  return { library, masterShards: shards };
}

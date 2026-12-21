import type { AiEcosystemAtlas, AiSupplyPair } from '@aio/contracts';
import { finiteOrNull, isRecord, nonEmptyStringOrNull } from './fs-utils';
import type { V1RelationshipGuides } from './library-builder';

const VALUE_CHAIN_LAYERS: readonly {
  readonly layer: number;
  readonly title: string;
  readonly description: string;
}[] = [
  { layer: 7, title: '애플리케이션', description: '산업·업무 AI, 피지컬 AI, 방산·우주' },
  { layer: 6, title: '모델', description: '파운데이션 모델, 추론 서비스' },
  { layer: 5, title: '클라우드', description: '연산 임대, 플랫폼, 네오클라우드' },
  { layer: 4, title: '데이터센터·전력', description: '서버, 냉각, 전력망, 부동산' },
  { layer: 3, title: '네트워크', description: '스위치, 광통신, 인터커넥트' },
  { layer: 2, title: '반도체·메모리', description: 'GPU, 맞춤형 칩(ASIC), HBM, SSD' },
  { layer: 1, title: '장비·파운드리', description: '공정, 노광, 패키징, 소재' },
];

const PROFILE_LAYER_TO_ATLAS: Readonly<Record<string, number>> = {
  'software-applications': 7,
  devices: 7,
  'models-platforms': 6,
  'cloud-infrastructure': 5,
  'power-energy': 4,
  'cooling-electrical': 4,
  'data-center-real-estate': 4,
  networking: 3,
  'chips-compute': 2,
  memory: 2,
  'semicap-foundry': 1,
};

const CAPITAL_EDGE_KINDS_KO: Readonly<Record<string, string>> = {
  equity: '지분 투자',
  debt: '대출·채권',
  guarantee: '보증',
  purchase: '구매 약정',
  'cloud-commit': '클라우드 사용 약정',
  supply: '공급',
  lease: '임대',
};

const CAPEX_LAYERS = [
  { id: 'semis', label: '반도체', share: 50, parts: '가속기 25, 메모리 15, CPU·서버 10 (장비 약 8)' },
  { id: 'power', label: '전력', share: 20, parts: '계통 연결·자가발전 10, 전력 분배 6.5, 현장 배전 3.5' },
  { id: 'network', label: '네트워크', share: 15, parts: '광 트랜시버 5.5, 스위치 4.5, 네트워크 칩 3, 케이블 2' },
  { id: 'cooling', label: '냉각', share: 7.5, parts: '액체·공랭 냉각 설비' },
  { id: 'facility', label: '시설·건설', share: 7.5, parts: '데이터센터 건물·부지·건설' },
] as const;

const LEAD_TIMES = [
  { item: '가스터빈', minWeeks: 260, maxWeeks: 420, layer: 'power' },
  { item: '변압기', minWeeks: 104, maxWeeks: 260, layer: 'power' },
  { item: 'MW급 스위치기어', minWeeks: 52, maxWeeks: 104, layer: 'power' },
  { item: '니어라인 HDD', minWeeks: 50, maxWeeks: 104, layer: 'semis' },
  { item: 'CoWoS 패키징', minWeeks: 40, maxWeeks: 60, layer: 'semis' },
  { item: '800G 광 모듈', minWeeks: 40, maxWeeks: 60, layer: 'network' },
  { item: 'ABF 기판', minWeeks: 48, maxWeeks: 56, layer: 'semis' },
  { item: 'HBM', minWeeks: 40, maxWeeks: 52, layer: 'semis' },
  { item: 'DRAM', minWeeks: 20, maxWeeks: 40, layer: 'semis' },
  { item: 'GPU 시스템', minWeeks: 20, maxWeeks: 30, layer: 'semis', balanced: true },
  { item: 'NAND', minWeeks: 16, maxWeeks: 26, layer: 'semis' },
  { item: 'MLCC', minWeeks: 12, maxWeeks: 30, layer: 'semis' },
] as const;

const DC_STAGES = [
  { id: 'power', label: '전력', capexIds: ['power'], leadLayer: 'power', guideNodes: ['generation-grid', 'substation-distribution'] },
  { id: 'site', label: '데이터센터 부지·건설', capexIds: ['facility'], leadLayer: null, guideNodes: ['construction-electrical'] },
  { id: 'cooling-server', label: '냉각·서버·네트워크', capexIds: ['cooling', 'network'], leadLayer: 'network', guideNodes: ['thermal', 'optical-network'] },
  { id: 'chip', label: '칩', capexIds: ['semis'], leadLayer: 'semis', guideNodes: ['rack-system'] },
  { id: 'cloud', label: '클라우드', capexIds: [], leadLayer: null, guideNodes: ['demand-offtake'] },
] as const;

export function buildAiEcosystemAtlas(params: {
  readonly companyGraph: Record<string, unknown> | null;
  readonly capitalFlows: Record<string, unknown> | null;
  readonly relationshipGuides: V1RelationshipGuides | null;
}): AiEcosystemAtlas {
  const rawNodes = isRecord(params.companyGraph?.nodes) ? params.companyGraph.nodes : {};
  const rawEdges = Array.isArray(params.companyGraph?.edges) ? params.companyGraph.edges : [];

  const layerSymbols = new Map<number, string[]>();
  const layerOf = (id: string): number | null => {
    const node = isRecord(rawNodes[id]) ? rawNodes[id] : null;
    const rawLayer = nonEmptyStringOrNull(node?.layer);
    if (!rawLayer) return null;
    return PROFILE_LAYER_TO_ATLAS[rawLayer] ?? null;
  };

  for (const [id, rawNode] of Object.entries(rawNodes)) {
    if (!isRecord(rawNode)) continue;
    const layer = layerOf(id);
    if (!layer) continue;
    const list = layerSymbols.get(layer) ?? [];
    list.push(id);
    layerSymbols.set(layer, list);
  }

  const valueChainLayers = VALUE_CHAIN_LAYERS.map((l) => {
    const all = (layerSymbols.get(l.layer) ?? []).sort();
    const listed = all.filter((id) => !id.startsWith('@'));
    return {
      layer: l.layer,
      title: l.title,
      description: l.description,
      symbols: listed.slice(0, 18),
      nodeCount: all.length,
    };
  });

  const supplyPairs: AiSupplyPair[] = [];
  let supplyTotal = 0;
  for (const edge of rawEdges) {
    if (!isRecord(edge) || edge.kind !== 'supply') continue;
    supplyTotal += 1;
    const buyer = nonEmptyStringOrNull(edge.from);
    const supplier = nonEmptyStringOrNull(edge.to);
    if (!buyer || !supplier) continue;
    const supplierLayer = layerOf(supplier);
    const buyerLayer = layerOf(buyer);
    if (supplierLayer === null || buyerLayer === null) continue;
    const sNode = isRecord(rawNodes[supplier]) ? rawNodes[supplier] : null;
    const bNode = isRecord(rawNodes[buyer]) ? rawNodes[buyer] : null;
    const saidArr = Array.isArray(edge.said) ? edge.said : [];
    const firstSaid = isRecord(saidArr[0]) ? nonEmptyStringOrNull(saidArr[0].text) : null;
    supplyPairs.push({
      supplier,
      supplierName: nonEmptyStringOrNull(sNode?.name) ?? supplier.replace(/^@/, ''),
      supplierPrivate: supplier.startsWith('@') || sNode?.private === true,
      buyer,
      buyerName: nonEmptyStringOrNull(bNode?.name) ?? buyer.replace(/^@/, ''),
      buyerPrivate: buyer.startsWith('@') || bNode?.private === true,
      supplierLayer,
      buyerLayer,
      note: firstSaid ? firstSaid.slice(0, 140) : null,
    });
  }

  // Datacenter 5-stage links from relationship guide
  const dcGuide = params.relationshipGuides?.guides?.find((g) => g.id === 'ai-datacenter-gigawatt-to-token') ?? null;
  const stageOfGuideNode = new Map<string, string>();
  for (const st of DC_STAGES) {
    for (const gn of st.guideNodes) stageOfGuideNode.set(gn, st.id);
  }
  const edgeByStage = new Map<string, { label: string; criticality: string | null }>();
  for (const e of dcGuide?.edges ?? []) {
    const f = e.from ? stageOfGuideNode.get(e.from) : undefined;
    if (!f) continue;
    const label = nonEmptyStringOrNull(e.label);
    if (label && !edgeByStage.has(f)) {
      edgeByStage.set(f, { label, criticality: nonEmptyStringOrNull((e as Record<string, unknown>).criticality) });
    }
  }

  const capexById = new Map<string, (typeof CAPEX_LAYERS)[number]>(CAPEX_LAYERS.map((c) => [c.id, c]));
  const stages = DC_STAGES.map((st) => {
    const chosen = st.capexIds.map((id) => capexById.get(id)).filter((c): c is (typeof CAPEX_LAYERS)[number] => Boolean(c));
    const share = chosen.reduce((s, c) => s + c.share, 0);
    const parts = chosen.map((c) => `${c.label}: ${c.parts}`).join(' / ');
    const lt = st.leadLayer
      ? LEAD_TIMES.filter((row) => row.layer === st.leadLayer).map((row) => ({
          item: row.item,
          minWeeks: row.minWeeks,
          maxWeeks: row.maxWeeks,
        }))
      : [];
    const nextEdge = edgeByStage.get(st.id);
    return {
      id: st.id,
      label: st.label,
      capexShare: share,
      capexParts: parts,
      leadTimes: lt,
      nextLabel: nextEdge?.label ?? null,
      criticality: nextEdge?.criticality ?? null,
    };
  });

  // Capital circularity flows (43 dated verified edges)
  const capNodesRaw = Array.isArray(params.capitalFlows?.nodes) ? params.capitalFlows.nodes : [];
  const capEdgesRaw = Array.isArray(params.capitalFlows?.edges) ? params.capitalFlows.edges : [];
  const capNodes = capNodesRaw
    .map((n) => {
      if (!isRecord(n)) return null;
      const id = nonEmptyStringOrNull(n.id);
      const name = nonEmptyStringOrNull(n.name);
      if (!id || !name) return null;
      return {
        id,
        name,
        listed: n.listed === true,
        role: nonEmptyStringOrNull(n.role) ?? 'ecosystem',
      };
    })
    .filter((n): n is NonNullable<typeof n> => n !== null);

  const capEdges = capEdgesRaw
    .map((e, idx) => {
      if (!isRecord(e)) return null;
      const from = nonEmptyStringOrNull(e.from);
      const to = nonEmptyStringOrNull(e.to);
      const what = nonEmptyStringOrNull(e.what);
      const kind = nonEmptyStringOrNull(e.kind) ?? 'supply';
      if (!from || !to || !what) return null;
      const sources = Array.isArray(e.sources) ? e.sources : [];
      const firstSrc = isRecord(sources[0]) ? sources[0] : null;
      const url = nonEmptyStringOrNull(firstSrc?.url);
      return {
        id: nonEmptyStringOrNull(e.id) ?? `cap-${idx}`,
        from,
        to,
        kind,
        kindKo: CAPITAL_EDGE_KINDS_KO[kind] ?? kind,
        what,
        amount: finiteOrNull(e.amount),
        unit: nonEmptyStringOrNull(e.unit),
        announced: nonEmptyStringOrNull(e.announced),
        status: nonEmptyStringOrNull(e.status),
        sourceName: nonEmptyStringOrNull(firstSrc?.publisher) ?? nonEmptyStringOrNull(firstSrc?.title),
        ...(url && /^https?:\/\//i.test(url) ? { sourceUrl: url } : {}),
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  return {
    valueChainLayers,
    supplyPairs,
    supplyTotal,
    datacenter: {
      capexAsOf: '2026-08',
      capexSource: 'BNP Paribas 추정(2026-08), a16z State of Markets II 인용',
      leadTimesAsOf: '2026-09-14',
      leadTimesSource: 'TrendForce 리드타임(2026-09-14), a16z State of Markets II 인용',
      stages,
      capexLayers: CAPEX_LAYERS.map((c) => ({ ...c })),
      leadTimes: LEAD_TIMES.map((l) => ({ ...l })),
    },
    capitalFlows: {
      reviewedAt: nonEmptyStringOrNull(params.capitalFlows?.reviewedAt) ?? '2026-12-01',
      boundary:
        nonEmptyStringOrNull(params.capitalFlows?.boundary) ??
        '공시·회사 발표·주요 보도로 확인된 자금·약정 흐름만 기록하며, 투자 추천이나 수혜 판정이 아닙니다.',
      nodes: capNodes,
      edges: capEdges,
    },
  };
}

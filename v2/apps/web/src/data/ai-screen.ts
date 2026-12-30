import type { AiRequestContext, LibrarySnapshot, ScreenerStockRow } from '@aio/contracts';
import { resolveSectorQueryParam, resolveThemeQueryParam } from '@/lib/screener-url-filters';
import { DEFAULT_PRESETS } from '@/lib/screener-presets';

type Workspace = AiRequestContext['workspace'];
const screens: Record<Workspace, Record<string, [string, string]>> = {
  today: {
    summary: ['브리핑', '오늘 시장을 움직인 두 가지 원인과 다음 공식 일정은?'],
    news: ['뉴스', '최근 뉴스에서 여러 날 반복된 쟁점과 새롭게 바뀐 점은?'],
    calendar: ['주간 일정', '한국 시간 기준으로 남은 주요 일정과 결과별 파급 경로를 설명해 줘'],
  },
  market: {
    regime: ['시장 상태', '현재 시장 판정을 바꿀 수 있는 조건을 근거별로 설명해 줘'],
    sentiment: ['심리', '변동성과 시장 심리가 서로 다른 신호를 보내는지 확인해 줘'],
    breadth: ['시장 폭', '지수 흐름과 실제 상승 참여도가 일치하나?'],
    macro: ['매크로', '성장과 물가의 변화가 기업 이익에 미치는 영향은?'],
    fxbond: ['환율·채권', '금리와 달러가 주식의 할인율과 이익에 주는 영향을 구분해 줘'],
    themes: ['테마·섹터', '주도 섹터의 강세가 여러 종목으로 확산하고 있나?'],
    'ai-chain': ['AI 공급망', 'AI 지출이 어떤 공급망을 거쳐 매출로 이어지는지 설명해 줘'],
    korea: ['한국 테마', '한국 테마의 수요와 공급 측면에서 어떤 신호를 확인할까?'],
    indices: ['주요 지수', '주요 지수의 흐름과 변동성 차이를 설명해 줘'],
  },
  screener: { results: ['스크리너', '이 조건에서 놓치기 쉬운 위험과 추가로 확인할 지표는?'] },
  stock: {
    overview: ['기업 개요', '무엇을 팔고 누가 비용을 내는지, AI 수요와 연결되는 지점을 설명해 줘'],
    financials: ['재무·공시', '최근 4분기 매출과 이익률은 어떻게 변했고 공시에서 확인할 위험은?'],
    chart: ['기술적 분석', '종가와 이동평균, 상대 강도에서 일치하거나 엇갈린 신호를 짚어 줘'],
    thesis: ['논지·복기', '공개 자료만으로 기업의 성장 가설과 반증할 수 있는 지표를 정리해 줘'],
  },
  portfolio: {
    holdings: ['보유 현황', '섹터 집중과 환율 노출을 스스로 점검하는 방법은?'],
    journal: ['거래 기록', '매매 기록을 복기할 때 결과와 판단 과정을 어떻게 분리할까?'],
    theses: ['투자 논지', '투자 논지의 가정을 검증 가능한 질문으로 바꾸는 방법은?'],
  },
  library: {
    principles: ['투자 원칙', '현재 시장에 적용할 투자 원칙과 그 한계는?'],
    masters: ['기관 13F', '선택한 기관의 공시 시점과 13F 해석의 한계는?'],
    glossary: ['용어 사전', '이 용어의 뜻과 실제 분석에서 주의할 점을 알려 줘'],
    atlas: ['산업 지도', '산업 간에 수요와 비용이 전달되는 과정을 설명해 줘'],
    outlooks: ['기관 전망', '전망의 가정과 실제 관측값을 구분하는 방법은?'],
  },
};

// Never copy a URL, user-defined screen name, watchlist, note, or free-text filter into the prompt.
export function aiScreen(workspace: Workspace, search: string, rows: readonly ScreenerStockRow[], library?: LibrarySnapshot | null) {
  const p = new URLSearchParams(search);
  const tabs = screens[workspace];
  let key = p.get(workspace === 'today' ? 'view' : 'tab') ?? '';
  if (workspace === 'today' && p.get('focus') === 'calendar') key = 'calendar';
  if (workspace === 'market' && key === 'macro' && p.get('reading') === 'fxbond') key = 'fxbond';
  if (workspace === 'market' && key === 'themes' && ['ai-chain','korea'].includes(p.get('sub') ?? '')) key = p.get('sub')!;
  if (!Object.hasOwn(tabs, key)) key = Object.keys(tabs)[0]!;
  const [label, question] = tabs[key]!;
  const parts = [label];
  if (workspace === 'screener') {
    const market = p.get('market') === 'KR' ? 'KR' : 'US';
    const list = rows.filter(s => s.market === market && !s.referenceOnly);
    const sector = resolveSectorQueryParam(p.get('sector'), [...new Set(list.map(s => s.sector).filter(Boolean))] as string[]);
    const theme = resolveThemeQueryParam(p.get('theme'), [...new Set(list.flatMap(s => s.themes))]);
    const preset = DEFAULT_PRESETS.find(s => s.screenId === p.get('preset'));
    parts.push(market);
    if (sector !== 'ALL') parts.push(sector);
    if (theme !== 'ALL') parts.push(theme);
    if (preset) parts.push(preset.name);
  }
  if (workspace === 'market' && key === 'themes') parts.push(p.get('period') === '20d' ? '20거래일' : '5거래일');
  if (workspace === 'library' && library) {
    const manager = library.masters.find(m => m.id === p.get('manager'));
    if (key === 'masters' && manager) parts.push(manager.name, manager.firm, manager.latestFilingDate ?? '공시일 미확인');
    const term = library.glossary.find(t => t.term === p.get('q'));
    if (key === 'glossary' && term) parts.push(term.term, term.definition.slice(0, 260));
    const rule = library.principles.find(t => t.title === p.get('q'));
    if (key === 'principles' && rule) parts.push(rule.title, rule.summary.slice(0, 260));
  }
  return { label, question, description: parts.join(' · ') };
}

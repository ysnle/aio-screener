// Session overlays are separate from the prior close. No observation here feeds a score.
import { marketStructureEvents } from './schedule.js';
import { readableBrief } from './brief-figures.js';
import { shortDate as md } from '../content/date-labels.js';

const HOUR = 3600000;
const inWindow = (at, now, hours) => Date.parse(at) <= now && now - Date.parse(at) < hours * HOUR;
const source = (url) => /^https:\/\//i.test(url || '') ? url : '';
const topics = {
  macro: ['macro', 'inflation'], rates: ['rates', 'credit'], fx: ['fx'], assets: ['energy', 'metals'],
  signal: ['equity-us'], breadth: ['breadth', 'small-caps'], sentiment: ['volatility'],
  themes: ['ai-semis'], korea: ['korea'], charts: ['equity-us'], news: ['macro', 'equity-us']
};
const policy = {
  briefing: '금리 결정일과 실제 적용일이 다릅니다.',
  story: '엔화가 급등하면 엔화로 자금을 조달한 투자자의 매도 압력이 커질 수 있습니다.',
  macroTopics: '일본의 금리 변화가 미국과의 금리 차, 달러·엔 환율에 어떻게 반영되는지 봅니다.',
  macroReleases: '',
  koreaThemes: '엔화가 원화보다 강해지면 일본 업체와 경쟁하는 수출 기업에 유리할 수 있습니다.',
  macro: '일본의 단기 조달 비용이 오르면 해외 자산을 보유하는 비용도 커질 수 있습니다.',
  rates: '일본 단기금리가 오르면 미국과의 금리 차가 좁아질 수 있습니다.',
  fx: '달러·엔 하락은 엔화 강세입니다. 금리 차 축소가 환율에도 나타나는지 볼 수 있습니다.',
  korea: '원·달러와 달러·엔을 함께 보면 원화 약세와 엔화 강세를 구분할 수 있습니다.'
};
const expiry = {
  charts: '만기 수급이 거래량을 키울 수 있어 돌파가 다음 거래일까지 이어지는지가 중요합니다.',
  sentiment: '만기 헤지 청산이 옵션 거래량을 바꿀 수 있어 풋·콜 비율만으로 공포를 판단하기 어렵습니다.',
  breadth: '지수와 상승 종목 수가 엇갈리면 만기 수급이 대형주에 집중됐을 수 있습니다.',
  signal: '만기 수급에 따른 변동과 추세 변화는 다음 거래일의 시장 폭으로 구분할 수 있습니다.'
};
const views = {
  macroTopics: ['policy'], macroReleases: ['policy'], koreaThemes: ['policy'],
  home: ['policy', 'expiry', 'report'], briefing: ['policy', 'expiry', 'report'], news: ['policy', 'report'],
  releases: ['policy', 'report'], macro: ['policy'], fx: ['policy'], rates: ['policy'], korea: ['policy'],
  signal: ['expiry'], story: ['policy'], charts: ['expiry'], sentiment: ['expiry'], breadth: ['expiry'],
  themes: ['report'], ai: ['report'], stocks: ['report'], ticker: ['report'], fundamental: ['report'], outlook: ['report'], business: ['report']
};

function companyReport(briefs, calendar, now, symbol, semis) {
  const weights = new Map((Array.isArray(calendar?.earnings) ? calendar.earnings : []).map(r => [r.symbol + ':' + r.date, Number(r.indexWeight) || 0]));
  const weight = b => weights.get(b.symbol + ':' + b.eventDate) || 0;
  const candidates = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter(b =>
    b?.kind === 'earnings' && b.status === 'complete' && b.source?.kind === 'T1_OFFICIAL' && source(b.source.url) &&
    inWindow(b.publishedAt, now, symbol ? 96 : 36) && (symbol ? b.symbol === symbol : weight(b) >= 0.5) &&
    (!semis || /\bHBM\d*\b|반도체|AI 메모리|데이터센터/.test([b.headline, ...(Array.isArray(b.watch) ? b.watch : [])].join(' '))));
  const b = readableBrief(candidates.sort((a,b) => weight(b)-weight(a) || Date.parse(b.publishedAt)-Date.parse(a.publishedAt))[0]);
  if (!b) return null;
  const revenue = b.figures?.find(r => !r.withheld && r.metric === 'revenue' && r.value);
  const guide = b.guidance?.find(r => !r.withheld && r.value);
  const detail = b.details?.find(r => !r.withheld && r.text);
  // Reviewed IR supplement is tied to the exact filing. Never recover a rejected extraction from dropped[].
  const ir = b.source.accession === '0000723125-26-000042' && b.symbol === 'MU' && now >= Date.parse('2026-12-18T11:40Z');
  const outlook = ir ? '다음 분기 회사 매출 전망은 680억 달러(±15억)로, 중간값은 이번 분기보다 높습니다.'
    : guide ? '회사 전망 · ' + guide.label + ' ' + guide.value : '';
  return { kind:'report', symbol:b.symbol, title: '미국 ' + md(b.eventDate) + ' ' + (b.nameKo || b.symbol) + ' 실적',
    fact: ir ? '분기 매출 636.1억 달러 · 조정 EPS 39.93달러' : revenue ? '매출 ' + revenue.value : b.headline,
    outlook, business: detail ? detail.label + ' · ' + detail.text : '', watch: b.watch?.[semis && b.watch.length > 1 ? 1 : 0] || '',
    url: ir ? 'https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Results-for-the-First-Quarter-of-Fiscal-2027/' : b.source.url,
    until: Date.parse(b.publishedAt) + (symbol ? 96 : 36)*HOUR };
}

export function sessionContext(view, { nowMs, day, briefs, calendar, symbol = '', data } = {}) {
  if (!Number.isFinite(nowMs)) return [];
  const wanted = views[view] || [];
  const company = ['ticker','outlook','business','fundamental'].includes(view);
  if (company && !symbol) return [];
  const rows = [];
  const headlines = (Array.isArray(day?.facts) ? day.facts : []).filter(f => f?.kind === 'headline' && f.tier === 1 &&
    f.titleKo && source(f.src?.link) && inWindow(f.at,nowMs,24)).sort((a,b) => b.score-a.score || Date.parse(b.at)-Date.parse(a.at));
  if (wanted.includes('policy')) {
    const start = Date.parse('2026-12-18T11:40Z'), until = Date.parse('2026-12-21T15:00Z');
    if (nowMs >= start && nowMs < until) rows.push({kind:'policy', title:'12/18 일본은행(BOJ)', fact:'정책금리 1.5%로 인상 결정 · 12/21 적용',
      note:policy[view] ?? policy.macro, url:'https://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf', until});
    else {
      const intraday = (Array.isArray(data?.newsIntraday) ? data.newsIntraday : [])
        .filter(n => n?.tier === 1 && n.titleKo && source(n.link) && inWindow(n.publishedAt,nowMs,24))
        .map(n => ({title:n.title, titleKo:n.titleKo, at:n.publishedAt, date:new Date(Date.parse(n.publishedAt)+9*HOUR).toISOString().slice(0,10), src:n}));
      const item = [...headlines,...intraday].filter(f => /일본은행|일본 은행|BOJ|Bank of Japan/i.test(f.titleKo+' '+f.title) && /금리|통화정책/.test(f.titleKo))
        .sort((a,b) => Date.parse(b.at)-Date.parse(a.at))[0];
      if (item) rows.push(newsRow(item));
    }
  }
  if (wanted.includes('expiry')) {
    const event = marketStructureEvents({nowMs, days:1}).find(e => e.id.startsWith('us-expiry-') && e.atMs > nowMs);
    if (event) rows.push({kind:'expiry',title:'미국 ' + md(event.id.slice(-10)) + ' 옵션 만기(OPEX)',
      fact:'상품별로 최종 거래일과 오전·오후 결제 시점이 다릅니다.', note:expiry[view] || expiry.signal,
      url:event.id.startsWith('us-expiry-2026-') ? 'https://res-certification.cboe.com/resources/options/Cboe2026OPTIONSCalendar.pdf' : 'https://www.cboe.com/tradable_products/options_calendar/',until:event.atMs});
  }
  if (wanted.includes('report')) {
    const row = companyReport(briefs,calendar,nowMs,company ? symbol : '',view === 'ai' || view === 'themes');
    if (row) rows.push({...row, note: view === 'business' ? row.business : ['ai','themes','stocks'].includes(view) ? row.watch : row.outlook || row.watch});
  }
  if (!rows.length && (company || topics[view])) {
    const item = headlines.find(f => company ? f.subjects?.includes(symbol) : f.topics?.some(t => topics[view].includes(t)));
    if (item) rows.push(newsRow(item));
  }
  return rows;
}

function newsRow(f) {
  return {kind:'news', title:md(f.date)+' 보도 · '+f.src.source, fact:f.titleKo, url:f.src.link, until:Date.parse(f.at)+24*HOUR};
}

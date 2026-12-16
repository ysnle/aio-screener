// 2026-10-05 owner decision: 리서치 라이브러리 — one skeleton for the three research pages
// (개념·분석, 산업 지도, 대가 보유 종목): a header with the page name, one line on what the page
// answers and one search across every research surface; below it 목차 · 본문 · 연결 in three columns.
// The skeleton owns layout and search only; each page fills the three columns with its own content.
import { CONCEPT_CORE } from '../../domain/knowledge/concept-core.js';
import { loadKnowledgeIndex, searchKnowledgeIndex } from './knowledge-search.js';
import { bestFormScore, foldText, nameForms, queryForms, termRank, TERM_RANK_NAME, TERM_RANK_EXACT } from './search-query.js';
import { createStorageGateway } from '../../platform/storage.js';
import { createAppKnowledgeLearningState } from '../../data/knowledge/learning-state-store.js';
import { knowledgeRouteHref, knowledgeRouteParams, navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { SCENARIO_STATE } from '../../data/artifact-registry.js';
import { bindCombobox } from '../behaviors/listbox.js';

// Review (2e, beginner panel): two ways in before the 400-book shelf — the start of the column series (written as a
// sequence from money to the stock market) and the notes that match the next release the 오늘/거시 screens are waiting for.
const EVENT_TOPICS = Object.freeze([
  [/cpi|pce|ppi|물가/i, ['물가', '디스인플레이션', '금리']],
  [/fomc|연준|금리 결정/i, ['정책금리', '금리', '채권']],
  [/고용|nfp|jobs|실업/i, ['고용', '실업', '경기']],
  [/ism|gdp|소매|retail/i, ['경기', '성장', '매출']]
]);
export function readingPicks(entries, crossroads) {
  const docs = (entries || []).filter((entry) => entry?.route?.page && entry.title);
  const first = docs.filter((entry) => entry.surface === 'column').slice(0, 5);
  const event = crossroads?.nextEvent; // v59.51 (area H): the one next-release selector
  const topics = event ? (EVENT_TOPICS.find(([pattern]) => pattern.test(`${event.id} ${event.name}`))?.[1] || []) : [];
  const today = topics.length ? docs.filter((entry) => topics.some((word) => String(entry.title).includes(word))).slice(0, 4) : [];
  return { first, today, eventLabel: event?.name || null };
}

export const RESEARCH_PAGES = Object.freeze([
  { route: 'principles', title: '개념·분석', summary: '쟁점별 분석 노트, 개념 정의, 원리 레슨, 참여 원칙, 칼럼',
    head: '투자 판단에 쓰는 개념을 기초부터 심화까지 정리했고, 글마다 앱의 어느 화면 숫자에 쓰였는지 함께 보여 줍니다.' },
  { route: 'atlas', title: '산업 지도', summary: '산업 분야별 구조와 관계, 기업 역할, AI 기초',
    head: '업종마다 돈을 버는 방식과 경기에 흔들리는 지점을 정리했고, AI 산업은 칩부터 응용까지 7개 층으로 나눠 회사를 놓았습니다.' },
  { route: 'masters', title: '대가 보유 종목', summary: '운용 방식별 비교와 분기 보유 변화',
    head: '미국 13F 공시에서 운용사별 분기 말 보유 수량을 비교합니다. 공시까지 시차가 있어 현재 보유량과 매매 시점은 알 수 없습니다.' }
]);

const STYLE = `
.rl-shell{--rl-gap:22px;color:var(--color-text-primary)}
.rl-head{display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,420px);gap:18px;align-items:end;padding:4px 0 16px;border-bottom:0.5px solid var(--color-border-muted);margin-bottom:18px}
.rl-kicker{font-size:12px;letter-spacing:.08em;color:var(--color-text-secondary);margin:0 0 6px}
.rl-title{font-family:var(--font-display);font-size:28px;font-weight:600;line-height:1.25;margin:0}
.rl-sub{font-size:12px;color:var(--color-text-secondary);margin:6px 0 0}
.rl-pages{display:flex;gap:16px;margin:10px 0 0}
.rl-page-link{border:0;background:none;padding:0 0 3px;font-size:12px;color:var(--color-text-secondary);cursor:pointer;border-bottom:0.5px solid transparent}
.rl-page-link.is-current{color:var(--color-text-primary);font-weight:700;border-bottom-color:var(--color-accent)}
.rl-search{position:relative}
.rl-search input{width:100%;box-sizing:border-box;padding:9px 12px;border:0.5px solid var(--color-border-muted);border-radius:4px;background:var(--surface-1);font-size:12px;color:var(--color-text-primary)}
.rl-search input:focus{outline:2px solid var(--color-accent);outline-offset:1px}
.rl-results{position:absolute;z-index:30;left:0;right:0;top:calc(100% + 4px);background:var(--color-background-card, #faf9f2);border:0.5px solid var(--color-border-muted);border-radius:4px;box-shadow:0 8px 24px var(--black-a2);max-height:420px;overflow:auto}
.rl-results[hidden]{display:none}
.rl-result{display:block;width:100%;text-align:left;border:0;border-bottom:0.5px solid var(--color-border-muted);background:none;padding:8px 12px;cursor:pointer}
.rl-result:hover,.rl-result:focus{background:var(--surface-2)}
.rl-result-title{font-size:12px;font-weight:600;color:var(--color-text-primary)}
.rl-result-meta{font-size:12px;color:var(--color-text-secondary);margin-top:1px}
.rl-result-summary{padding:6px 12px;border-bottom:0.5px solid var(--color-border-muted);margin:0}
.rl-result-text{font-size:12px;color:var(--color-text-secondary);margin-top:2px;line-height:1.45}
.rl-grid{display:grid;grid-template-columns:minmax(200px,236px) minmax(0,1fr) minmax(240px,300px);gap:var(--rl-gap);align-items:start}
.rl-nav{position:sticky;top:12px;max-height:calc(100vh - 140px);overflow:auto;padding-right:6px}
.rl-aside{position:sticky;top:12px;max-height:calc(100vh - 140px);overflow:auto}
.rl-main{min-width:0}
.rl-nav-group{margin:0 0 16px}
.rl-nav-title{font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--color-text-secondary);margin:0 0 4px;display:flex;justify-content:space-between}
.rl-nav-title span{font-weight:400;color:var(--color-text-secondary)}
.rl-nav-item{display:block;width:100%;text-align:left;border:0;background:none;padding:5px 8px;font-size:12px;line-height:1.4;color:var(--color-text-secondary);cursor:pointer}
.rl-nav-item:hover{background:var(--surface-2)}
.rl-nav-switch{display:flex;flex-direction:column;gap:2px;margin:0 0 14px;padding:0 0 10px;border-bottom:0.5px solid var(--color-border-muted)}
.rl-nav-group:empty{display:none}
.rl-nav-group-head{font-weight:700;color:var(--color-text-primary);font-size:12px;padding:7px 8px;border-left:0}
.rl-nav-group-head[aria-expanded="true"]{background:var(--color-accent-muted)}
.rl-pager{display:flex;justify-content:space-between;gap:12px;margin:22px 0 0;padding-top:12px;border-top:0.5px solid var(--color-border-muted)}
.rl-pager .rl-nav-item{width:auto;border:0}
.rl-nav-item.is-active,.rl-nav-item[aria-pressed="true"],.rl-nav-item[aria-current="true"]{border-left-color:var(--color-accent);color:var(--color-text-primary);font-weight:700;background:var(--color-accent-muted)}
.rl-nav-sub{padding-left:12px}
.rl-nav-meta{display:block;font-size:12px;font-weight:400;color:var(--color-text-secondary);line-height:1.35;margin-top:1px}
.rl-doc-kicker{font-size:12px;color:var(--color-text-secondary);margin:0 0 4px;letter-spacing:.02em}
.rl-doc-title{font-family:var(--font-display);font-size:18px;font-weight:600;margin:0 0 10px;line-height:1.35}
.rl-doc-lead{font-size:14px;line-height:1.65;margin:0 0 14px;padding:10px 12px;background:var(--surface-1)}
.rl-h{font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--color-text-secondary);margin:18px 0 6px}
.rl-copy{font-size:12px;line-height:1.65;color:var(--color-text-secondary);margin:0 0 8px}
.rl-aside-block{border-top:0.5px solid var(--color-border-muted);padding:10px 0 6px}
.rl-aside-block:first-child{border-top:0;padding-top:0}
.rl-aside-title{font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--color-text-secondary);margin:0 0 6px}
.rl-link{display:block;width:100%;text-align:left;border:0;background:none;padding:3px 0;font-size:12px;color:var(--color-text-primary);cursor:pointer;text-decoration:underline;text-underline-offset:2px;line-height:1.45}
.rl-note{font-size:12px;color:var(--color-text-secondary);line-height:1.5;margin:6px 0 0}
.rl-chip{display:inline-block;font-size:12px;padding:2px 7px;margin:0 4px 4px 0;border:0.5px solid var(--color-border-muted);border-radius:4px;color:var(--color-text-secondary)}
.rl-chip.is-on{border-color:var(--color-accent);color:var(--color-text-primary);font-weight:700}
.rl-main .af-root .af-shell{grid-template-columns:minmax(0,1fr)}
.rl-main .af-root .af-nav,.rl-main .af-root .af-side{display:none}
.rl-shelf{margin:0 0 22px;padding:0 0 16px;border-bottom:0.5px solid var(--color-border-muted)}
.rl-shelf>summary{list-style:none;cursor:pointer;display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 14px;padding:2px 0 14px}
.rl-shelf>summary::-webkit-details-marker{display:none}
.rl-shelf-name{font-family:var(--font-display);font-size:18px;font-weight:600;letter-spacing:-.01em;color:var(--color-text-primary)}
.rl-shelf-stats{font-size:12px;color:var(--color-text-secondary);font-variant-numeric:tabular-nums}
.rl-shelf-stats b{font-weight:700;color:var(--color-text-primary)}
.rl-shelf-toggle{margin-left:auto;font-size:12px;color:var(--color-text-secondary);border-bottom:0.5px solid var(--color-border-muted)}
.rl-picks{display:grid;gap:8px;margin:0 0 14px;padding:0 0 12px;border-bottom:0.5px solid var(--color-border)}.rl-picks-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}.rl-picks-label{font-size:12px;font-weight:700;color:var(--color-text-secondary);margin-right:4px}.rl-picks-item{font:inherit;font-size:12px;min-height:28px;padding:3px 10px;border:0.5px solid var(--color-border);border-radius:4px;background:var(--color-background-card);color:var(--color-text-primary);cursor:pointer;text-align:left}.rl-picks-item:hover{border-color:var(--color-text-primary)}
.rl-shelf-tools{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px 18px;margin:0 0 6px}
.rl-shelf-chips{display:flex;flex-wrap:wrap;gap:6px}
.rl-shelf-legend{margin:0 0 2px;font-size:12px;color:var(--color-text-secondary)}
.rl-shelf-legend[hidden]{display:none}
.rl-shelf-chip{display:inline-flex;align-items:center;gap:7px;border:0.5px solid var(--color-border-muted);border-radius:999px;background:var(--color-background-card,#faf9f2);padding:5px 12px 5px 10px;font:inherit;font-size:12px;color:var(--color-text-secondary);cursor:pointer;min-height:30px;transition:border-color .15s ease,background-color .15s ease}
.rl-shelf-chip i{width:9px;height:9px;border-radius:4px;background:var(--chip-tone,var(--color-text-secondary));flex:none}
.rl-shelf-chip span{font-size:12px;color:var(--color-text-secondary);font-variant-numeric:tabular-nums}
.rl-shelf-chip:hover{border-color:var(--color-text-secondary)}
.rl-shelf-chip[aria-pressed="true"]{background:var(--color-text-primary);border-color:var(--color-text-primary);color:var(--color-background-card,#faf9f2);font-weight:700}
.rl-shelf-chip[aria-pressed="true"] span{color:inherit;opacity:.72}
.rl-shelf-sort{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:8px;background:var(--surface-2);border:0.5px solid var(--color-border-muted)}
.rl-shelf-sort-label{font-size:12px;color:var(--color-text-secondary);padding:0 6px 0 5px}
.rl-shelf-seg{border:0;background:none;border-radius:8px;padding:4px 10px;font:inherit;font-size:12px;color:var(--color-text-secondary);cursor:pointer;min-height:26px}
.rl-shelf-seg[aria-pressed="true"]{background:var(--color-background-card,#faf9f2);color:var(--color-text-primary);font-weight:700;box-shadow:0 1px 2px var(--black-a2)}
.rl-shelf-chip:focus-visible,.rl-shelf-seg:focus-visible,.rl-spine:focus-visible,.rl-shelf-btn:focus-visible,.rl-shelf-more:focus-visible,.rl-book-close:focus-visible{outline:2px solid var(--color-accent);outline-offset:2px}
.rl-shelf-stage{position:relative}
.rl-shelf-tier{display:flex;align-items:flex-end;gap:2px;padding:22px 12px 0;min-height:236px}
.rl-shelf-plank{height:13px;margin:0 0 20px;border-radius:4px 4px 4px 4px;background:linear-gradient(180deg,var(--rl-plank-top,#d8d0bf) 0,var(--rl-plank,#cbb99f) 70%,var(--rl-plank-edge,#b9a88d) 100%);box-shadow:0 7px 12px -7px var(--black-a6)}
body.dark-theme .rl-shelf-plank{--rl-plank-top:#444039;--rl-plank:#38352e;--rl-plank-edge:#2d2b26}
.rl-shelf-gap{flex:0 0 16px}
.rl-spine{position:relative;flex:0 0 auto;border:0;padding:0;margin:0;border-radius:4px 4px 4px 4px;color:var(--ink,#f2f0e7);font:inherit;cursor:pointer;background-color:var(--tone);background-image:linear-gradient(90deg,rgba(255,255,255,.16) 0,rgba(255,255,255,.05) 11%,rgba(0,0,0,0) 38%,rgba(0,0,0,.07) 76%,rgba(0,0,0,.28) 100%);box-shadow:1px 0 0 var(--black-a3);transition:transform .2s cubic-bezier(.2,.7,.3,1),box-shadow .2s ease}
.rl-spine::before,.rl-spine::after{content:"";position:absolute;left:5px;right:5px;height:4px;border-top:0.5px solid currentColor;border-bottom:0.5px solid currentColor;opacity:.38}
.rl-spine::before{top:10px}
.rl-spine::after{bottom:10px}
.rl-spine-title{position:absolute;top:24px;bottom:24px;left:0;right:0;display:flex;justify-content:center}
.rl-spine-title span{writing-mode:vertical-rl;font-family:var(--font-display);font-size:12px;font-weight:600;line-height:1.38;letter-spacing:.02em;max-height:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rl-spine-ribbon{position:absolute;top:-2px;right:5px;width:7px;height:22px;background:var(--gold-5);clip-path:polygon(0 0,100% 0,100% 100%,50% 76%,0 100%)}
.rl-spine:hover,.rl-spine:focus-visible{transform:translateY(-10px);box-shadow:0 12px 14px -9px var(--black-a7)}
.rl-spine[aria-current="true"]{transform:translateY(-16px);box-shadow:0 14px 18px -9px var(--black-a7)}
.rl-shelf-more{display:block;margin:-6px auto 4px;border:0.5px solid var(--color-border-muted);border-radius:999px;background:var(--color-background-card,#faf9f2);padding:6px 16px;font:inherit;font-size:12px;color:var(--color-text-secondary);cursor:pointer;min-height:32px}
.rl-shelf-tip{position:absolute;z-index:5;pointer-events:none;max-width:280px;padding:8px 11px;border-radius:8px;background:var(--gold-12);color:var(--gold-2);font-size:12px;line-height:1.45;box-shadow:0 10px 24px var(--black-a4)}
.rl-shelf-tip small{display:block;margin-top:3px;font-size:12px;color:var(--gold-11)}
.rl-shelf-tip[hidden]{display:none}
body.dark-theme .rl-shelf-tip{background:var(--gold-3);color:var(--green-11)}
body.dark-theme .rl-shelf-tip small{color:var(--amber-11)}
.rl-book{display:grid;grid-template-columns:210px minmax(0,1fr);margin:6px 0 4px;border:0.5px solid var(--color-border-muted);border-radius:8px;background:var(--color-background-card,#faf9f2);overflow:hidden;box-shadow:0 14px 34px -20px var(--black-a6)}
.rl-book[hidden]{display:none}
.rl-book-cover{display:flex;flex-direction:column;justify-content:space-between;gap:16px;padding:20px 18px 16px;color:var(--gold-3);background-color:var(--tone);background-image:radial-gradient(rgba(242,240,231,0.12) 1px,transparent 1.5px),linear-gradient(90deg,rgba(0,0,0,.24),rgba(0,0,0,0) 9%);background-size:10px 10px,100% 100%}
.rl-book-plate{border:0.5px solid var(--gold-a1);border-radius:4px;padding:16px 12px 14px;text-align:center;background:var(--black-a3)}
.rl-book-plate small{display:block;font-size:12px;letter-spacing:.16em;opacity:.88}
.rl-book-plate i{display:block;width:34px;height:1px;margin:10px auto;background:var(--gold-a1)}
.rl-book-plate strong{display:block;font-family:var(--font-display);font-size:14px;font-weight:600;line-height:1.45}
.rl-book-cover-foot{font-size:12px;line-height:1.4;opacity:.9}
.rl-book-body{position:relative;display:flex;flex-direction:column;gap:10px;min-width:0;padding:18px 22px 18px 20px}
.rl-book-tags{display:flex;flex-wrap:wrap;gap:6px;padding-right:34px}
.rl-book-tag{font-size:12px;padding:2px 9px;border-radius:999px;background:var(--surface-2);border:0.5px solid var(--color-border-muted);color:var(--color-text-secondary)}
.rl-book-body h3{font-family:var(--font-display);font-size:18px;font-weight:600;line-height:1.42;margin:0;color:var(--color-text-primary)}
.rl-book-body p{margin:0;font-size:14px;line-height:1.72;color:var(--color-text-secondary)}
.rl-book-status{font-size:12px;color:var(--color-text-secondary)}
.rl-book-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:6px}
.rl-book-close{position:absolute;top:10px;right:10px;width:32px;height:32px;border:0;border-radius:8px;background:none;color:var(--color-text-secondary);font:inherit;font-size:18px;line-height:1;cursor:pointer}
.rl-book-close:hover{background:var(--surface-2);color:var(--color-text-primary)}
.rl-shelf-btn{border:0.5px solid var(--color-border-muted);border-radius:8px;background:var(--color-background-card,#faf9f2);padding:8px 16px;font:inherit;font-size:12px;color:var(--color-text-primary);cursor:pointer;white-space:nowrap;min-height:36px}
.rl-shelf-btn:hover{border-color:var(--color-text-secondary)}
.rl-shelf-btn.is-primary{background:var(--color-text-primary);border-color:var(--color-text-primary);color:var(--color-background-card,#faf9f2);font-weight:700}
.rl-ask-selection{position:fixed;z-index:60;border:0.5px solid var(--color-text-primary);border-radius:8px;background:var(--color-text-primary);color:var(--color-background-card,#faf9f2);padding:7px 12px;font:inherit;font-size:12px;font-weight:700;box-shadow:0 8px 20px var(--black-a4);cursor:pointer;min-height:32px}
.rl-ask-selection[hidden]{display:none}
@media (max-width: 743px){.rl-shelf-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -12px;padding:0 12px 4px}.rl-shelf-chips::-webkit-scrollbar{display:none}.rl-shelf-chips.has-more-right{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent)}.rl-shelf-chips.has-more-left.has-more-right{-webkit-mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent)}.rl-shelf-chips.has-more-left:not(.has-more-right){-webkit-mask-image:linear-gradient(to right,transparent,#000 32px);mask-image:linear-gradient(to right,transparent,#000 32px)}.rl-shelf-chip{flex:none}.rl-book{grid-template-columns:minmax(0,1fr)}.rl-book-cover{flex-direction:row;align-items:center;padding:14px}.rl-book-plate{flex:1}.rl-book-cover-foot{display:none}.rl-shelf-tier{min-height:216px;padding:20px 6px 0}.rl-shelf-name{font-size:18px}}
@media (prefers-reduced-motion: reduce){.rl-spine,.rl-shelf-chip{transition:none}.rl-spine:hover,.rl-spine:focus-visible,.rl-spine[aria-current="true"]{transform:none}}
@media (max-width: 1366px){.rl-grid{grid-template-columns:minmax(180px,200px) minmax(0,1fr) minmax(220px,240px)}}
`;

export function ensureResearchStyle(doc) {
  if (!doc?.head || doc.getElementById('aio-research-shell-style')) return;
  const style = doc.createElement('style');
  style.id = 'aio-research-shell-style';
  style.textContent = STYLE;
  doc.head.appendChild(style);
}

export function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const loadIndex = (root) => loadKnowledgeIndex(root);

const normalize = (text) => String(text || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
// Codex browser audit H52: concepts were listed first regardless of fit, so the note whose title is
// "…ROIC" sat below four loosely related concepts in a scrolled box. Concepts are scored on the same
// scale as the index (exact name 100 · title 60 · synonym/covered term 50 · related 15) and merged.
// The query is read by the shared search-query.js forms, like the command search and the glossary.
function conceptMatches(query, limit = 6) {
  const forms = queryForms(query);
  if (!forms.length) return [];
  const scored = [];
  for (const concept of CONCEPT_CORE) {
    const titles = nameForms(concept.term);
    const names = [...concept.aliases, ...(concept.covers || [])].flatMap(nameForms);
    const related = [...(concept.related || []), ...(concept.contrast || [])].map(foldText);
    const score = bestFormScore(forms, (q) => {
      if (titles.includes(q) || names.includes(q)) return 100;
      if (titles[0].includes(q)) return 60;
      if (names.some((name) => name.includes(q))) return 50;
      return related.some((name) => name.includes(q)) ? 15 : 0;
    });
    if (score) scored.push({ concept, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({ concept, score }) => ({ id: `concept:${concept.id}`, surface: 'concept', surfaceLabel: '개념', group: concept.cat, title: concept.term, text: concept.def.slice(0, 120), score, route: { page: 'principles', params: { mode: 'concept', node: concept.id } } }));
}
// first-users run-2 R2-20: a word the screens use (분배일) may live only in 용어 사전; it is found here too and opens there.
function glossaryMatches(root, query, known, limit = 4) {
  const forms = queryForms(query);
  if (!forms.length) return [];
  // Names and aliases only (a rank of 20 or more); the definition text is the index's job here.
  return (Array.isArray(root?.GLOSSARY) ? root.GLOSSARY : [])
    .filter((entry) => entry?.term && !known.has(normalize(entry.term)))
    .map((entry) => ({ entry, rank: termRank(entry, forms, { definitionMinLength: Infinity }) }))
    .filter((row) => row.rank >= TERM_RANK_NAME)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ entry, rank }) => ({ id: `glossary:${entry.term}`, surface: 'glossary', surfaceLabel: '용어 사전', group: entry.cat || null, title: entry.term, text: String(entry.def || '').slice(0, 120), score: rank >= TERM_RANK_EXACT ? 90 : 45, glossaryTerm: entry.term }));
}
const SURFACE_ORDER = ['frame', 'column', 'concept', 'glossary', 'principles-lesson', 'principles-node', 'atlas-node', 'atlas-foundation', 'manager'];

export function routeHref(root, route) {
  return knowledgeRouteHref({ root, page: route?.page, params: route?.params || {} });
}

// Navigate to a research surface. The current page handles its own params without a reload.
export function openResearchRoute(root, route, { currentPage, onLocal } = {}) {
  if (!route?.page) return;
  if (route.page === currentPage && typeof onLocal === 'function') { onLocal(route.params || {}); return; }
  // pushState + showPage lost the selection (showPage strips the knowledge keys); the pending route URL keeps it.
  if (typeof root.showPage === 'function') navigateKnowledgeRoute({ root, page: route.page, params: route.params || {} });
  else root.location.assign(routeHref(root, route));
}

// Whether the URL names a chosen document (browsing vs reading); the graph view is browsing.
export function researchDocumentOpen(root) {
  const locationQuery = `?${knowledgeRouteParams(root?.location)}`;
  return /[?&](?:node|chapter|lesson|domain|manager)=/.test(locationQuery) && !/[?&]mode=graph(?:&|$)/.test(locationQuery);
}

// `libraryTools` (default on): the whole-library search and the "이 화면 관련 글" chips in the head. 대가 보유 종목 turns
// them off: its head is the manager list's, and the library-wide tools belong on 개념·분석.
export function createResearchShell(doc, { root = globalThis, route, lead = null, onLocal = null, libraryTools = true } = {}) {
  ensureResearchStyle(doc);
  const page = RESEARCH_PAGES.find((item) => item.route === route) || RESEARCH_PAGES[0];
  const shell = el(doc, 'section', 'rl-shell');
  shell.dataset.researchPage = route;
  const head = el(doc, 'header', 'rl-head');
  const titleBox = el(doc, 'div');
  const pages = el(doc, 'nav', 'rl-pages');
  pages.setAttribute('aria-label', '리서치 라이브러리 페이지');
  for (const item of RESEARCH_PAGES) {
    const link = el(doc, 'button', `rl-page-link${item.route === route ? ' is-current' : ''}`, item.title);
    link.type = 'button';
    link.setAttribute('aria-current', item.route === route ? 'page' : 'false');
    link.addEventListener('click', () => { if (item.route !== route) openResearchRoute(root, { page: item.route, params: {} }); });
    pages.appendChild(link);
  }
  // The hub tab bar above already switches pages and the breadcrumb names the hub; the shell header
  // carries only the page title, what it answers and the search.
  void pages;
  // The page list is the title's hover; under the title, one plain sentence of what the page is for (a caller's own lead
  // line replaces it).
  const heading = el(doc, 'h1', 'rl-title', page.title);
  heading.title = page.summary;
  const sub = lead || page.head;
  titleBox.append(heading, ...(sub ? [el(doc, 'p', 'rl-sub rl-head-read', sub)] : []));
  const search = el(doc, 'div', 'rl-search');
  const input = el(doc, 'input');
  input.type = 'search';
  input.placeholder = '용어·개념 검색';
  input.setAttribute('aria-label', '리서치 라이브러리 통합 검색');
  const results = el(doc, 'div', 'rl-results');
  results.hidden = true;
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', '검색 결과');
  const closeResults = () => { results.hidden = true; combobox.sync(); };
  const combobox = bindCombobox({ input, list: results, onClose: closeResults });
  const run = async () => {
    const query = input.value.trim();
    if (query.length < 2) { results.replaceChildren(); closeResults(); return; }
    // The 용어 사전 rows need js/aio-glossary.js, which loads on intent (src/app/classic-loader.js).
    // A failed index load is said in the list (the concepts and glossary rows still answer); the next query fetches again.
    const [index] = await Promise.all([loadIndex(root).catch(() => null), Promise.resolve().then(() => root.AIO?.loadGlossaryFull?.()).catch(() => {})]);
    if (input.value.trim() !== query) return;
    const concepts = conceptMatches(query);
    const pool = [...concepts, ...glossaryMatches(root, query, new Set(concepts.map((item) => normalize(item.title)))), ...(index ? searchKnowledgeIndex(index, query, 40) : [])];
    const rank = (item) => { const at = SURFACE_ORDER.indexOf(item.surface); return at < 0 ? SURFACE_ORDER.length : at; };
    const items = pool.sort((a, b) => (b.score || 0) - (a.score || 0) || rank(a) - rank(b)).slice(0, 12);
    results.replaceChildren();
    // The summary line is not an option: it is presentational inside the list and read out once instead.
    const missing = index ? '' : '리서치 색인을 받지 못했습니다. 다시 입력하면 다시 받습니다.';
    const summary = el(doc, 'div', items.length ? 'rl-result-meta rl-result-summary' : 'rl-result', missing || '일치하는 항목이 없습니다.');
    summary.setAttribute('role', 'presentation');
    if (items.length) {
      const counts = new Map();
      pool.forEach((item) => counts.set(item.surfaceLabel, (counts.get(item.surfaceLabel) || 0) + 1));
      summary.textContent = `찾은 범위, ${[...counts].map(([label, n]) => `${label} ${n}`).join(', ')}${pool.length > items.length ? ` — 상위 ${items.length}개 표시` : ''}${missing ? `. ${missing}` : ''}`;
    }
    results.appendChild(summary);
    root._aioAnnounce?.(items.length ? `검색 결과 ${items.length}건` : summary.textContent);
    for (const item of items) {
      const row = el(doc, 'button', 'rl-result');
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.dataset.researchResult = item.id;
      row.append(el(doc, 'div', 'rl-result-title', item.title), el(doc, 'div', 'rl-result-meta', [item.surfaceLabel, item.group].filter(Boolean).join(', ')), el(doc, 'div', 'rl-result-text', item.text));
      row.addEventListener('click', () => {
        closeResults(); input.value = '';
        if (item.glossaryTerm) {
          root.openGlossary?.(item.glossaryTerm); // The glossary opens on the term (its search box left for the command search)
          return;
        }
        openResearchRoute(root, item.route, { currentPage: route, onLocal });
      });
      results.appendChild(row);
    }
    results.hidden = false;
    combobox.sync();
  };
  let timer = null;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  // The list closes only when focus leaves the whole search box. Tab from the input
  // into a result button kept the old 180ms blur timer, which hid the list and dropped focus to BODY.
  search.addEventListener('focusout', (event) => {
    if (event.relatedTarget && search.contains(event.relatedTarget)) return;
    setTimeout(() => { if (!search.contains(doc.activeElement)) closeResults(); }, 180);
  });
  search.append(input, results);
  head.append(titleBox, ...(libraryTools ? [search] : []));
  const grid = el(doc, 'div', 'rl-grid');
  const nav = el(doc, 'nav', 'rl-nav');
  nav.setAttribute('aria-label', `${page.title} 목차`);
  const main = el(doc, 'div', 'rl-main');
  main.tabIndex = -1;
  main.setAttribute('role', 'region');
  main.setAttribute('aria-label', '선택한 문서');
  const aside = el(doc, 'aside', 'rl-aside');
  aside.setAttribute('aria-label', '연결');
  grid.append(nav, main, aside);
  // P1642 (owner reference 2026-10-12, a "read later" list turned into a library) and P1674 (owner
  // 2026-10-13, the same library on video): every document is a spine on a shelf — the title runs down
  // the spine, the tint is its topic group, a light band marks what this browser has opened. Chips pick
  // the collection, a spine opens a card with the excerpt, and the card opens the document or asks AI.
  const shelf = el(doc, 'details', 'rl-shelf');
  const prefs = createStorageGateway({ prefix: 'aio' });
  // X17: browsing and reading are different moments. With no document chosen the shelf is the
  // way in (remembered open/closed); once a document is open the text comes first and the shelf folds to its
  // one-line summary — on a phone it otherwise pushed the chosen document several screens down.
  // The graph view (mode=graph&node=…) is browsing, not reading — it keeps the shelf.
  // 2026-10-14 audit: on a phone the shelf starts folded unless the reader opened it before. A bare mode=frames is not
  // a chosen document (mount rewrites a fresh #principles to it), so the shelf stays the way in there.
  // v58.75 (persona review): the open shelf sat above the 원칙 · 대가 · 아틀라스 text on desktop by default, so each screen
  // opened on the whole library. The shelf now starts folded everywhere (one line), and three documents of this screen
  // sit above it — the open document's own topic group when one is open, else the first of this screen's collection.
  shelf.open = false;
  const shelfTitle = el(doc, 'summary', null, '서가, 컬렉션 불러오는 중');
  const shelfBody = el(doc, 'div', 'rl-shelf-body');
  shelf.append(shelfTitle, shelfBody);
  const related = el(doc, 'div', 'rl-picks rl-related');
  related.hidden = true;
  if (route === 'principles' || libraryTools) loadIndex(root).then((index) => {
    const entries = index?.entries || [];
    if (route === 'principles') renderShelf(doc, root, { shelfTitle, shelfBody, prefs, entries, currentPage: route, onLocal });
    const items = libraryTools ? relatedEntries(entries, route, knowledgeRouteParams(root?.location).toString()) : [];
    if (!items.length) return;
    const row = el(doc, 'div', 'rl-picks-row');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', '이 화면 관련 글'); // the chips name themselves; the group name is for screen readers
    row.append(...items.map((entry) => {
      const go = el(doc, 'button', 'rl-picks-item', entry.title);
      go.type = 'button';
      go.addEventListener('click', () => openResearchRoute(root, entry.route, { currentPage: route, onLocal }));
      return go;
    }));
    related.replaceChildren(row);
    related.hidden = false;
  }, () => { if (route === 'principles') shelfTitle.textContent = '서가, 목록을 받지 못했습니다'; });
  // The whole-library shelf is one place, 개념·분석; 산업 지도 and 대가 보유 종목 open on their own
  // content (the hub tabs and the search still reach every document).
  shell.append(head, related, ...(route === 'principles' ? [shelf] : []), grid);
  attachSelectionAsk(doc, root, main, route);
  revealActiveNav(nav); // runs after this task, once the view has filled the TOC
  return { shell, nav, main, aside, input };
}

// The one top AI panel answers every question: fill its input and leave sending to the
// reader, so nothing here spends the shared AI budget by itself.
export function askLibraryAi(root, prompt, context = 'principles') {
  const doc = root?.document;
  if (!doc || !prompt) return false;
  try { if (typeof root.updateAIPanelContext === 'function') root.updateAIPanelContext(context); } catch (_) { /* context label is optional */ }
  const panel = doc.getElementById('ai-panel');
  if (panel && !panel.classList.contains('open') && typeof root.toggleAIPanel === 'function') root.toggleAIPanel();
  const fill = () => {
    const input = doc.getElementById('ai-panel-inp');
    if (!input) return;
    input.value = prompt;
    input.dispatchEvent(new root.Event('input', { bubbles: true }));
    input.focus();
  };
  if (typeof root.setTimeout === 'function') root.setTimeout(fill, 120); else fill();
  return true;
}

// Gloss-style reading: select a passage in the open document and ask about it.
function attachSelectionAsk(doc, root, main, route) {
  const view = doc.defaultView || root;
  const button = el(doc, 'button', 'rl-ask-selection', '선택한 문장 AI에게 묻기');
  button.type = 'button';
  button.hidden = true;
  let passage = '';
  const hide = () => {
    button.hidden = true; passage = '';
    // A re-rendered page builds a new shell; the old one drops its listener and button.
    if (!main.isConnected) { view.removeEventListener?.('scroll', hide); button.remove(); }
  };
  const place = () => {
    const selection = view.getSelection?.();
    const text = String(selection?.toString() || '').replace(/\s+/g, ' ').trim();
    if (!selection || selection.rangeCount === 0 || text.length < 6 || text.length > 600 || !main.contains(selection.anchorNode)) { hide(); return; }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) { hide(); return; }
    passage = text;
    if (!button.isConnected) { doc.querySelectorAll('.rl-ask-selection').forEach((node) => node.remove()); doc.body.appendChild(button); }
    button.hidden = false;
    const width = button.offsetWidth || 180;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), (view.innerWidth || 800) - width - 8);
    const below = rect.bottom + 8 + 36 < (view.innerHeight || 600);
    button.style.left = `${Math.round(left)}px`;
    button.style.top = `${Math.round(below ? rect.bottom + 8 : Math.max(8, rect.top - 44))}px`;
  };
  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(place, 160); };
  main.addEventListener('mouseup', schedule);
  main.addEventListener('keyup', schedule);
  main.addEventListener('touchend', schedule);
  view.addEventListener?.('scroll', hide, { passive: true });
  button.addEventListener('mousedown', (event) => event.preventDefault()); // keep the selection while clicking
  button.addEventListener('click', () => {
    const title = main.querySelector('.rl-doc-title, h1, h2, h3')?.textContent?.trim() || '이 글';
    const quoted = passage.length > 400 ? `${passage.slice(0, 400)}…` : passage;
    askLibraryAi(root, `「${title}」에서 이 문장을 쉬운 말로 풀어 설명하고, 이 주장이 성립하지 않을 조건도 알려줘. 문장: "${quoted}"`, route);
    view.getSelection?.()?.removeAllRanges?.();
    hide();
  });
}

// The TOC is its own scroll box; after a render, bring the selected entry into it so the
// reader sees where the open document sits (a lesson deep in a 52-item list stayed off-screen).
export function revealActiveNav(nav) {
  const view = nav?.ownerDocument?.defaultView;
  const reveal = () => {
    const active = nav?.querySelector?.('.rl-nav-item[aria-pressed="true"], .rl-nav-item.is-active');
    if (!active || !(nav.scrollHeight > nav.clientHeight)) return;
    const top = active.offsetTop; // .rl-nav is sticky, so it is the offset parent
    if (top < nav.scrollTop || top + active.offsetHeight > nav.scrollTop + nav.clientHeight) nav.scrollTop = Math.max(0, top - nav.clientHeight / 3);
  };
  // A timer, not requestAnimationFrame: it also runs in a background tab, after the view has attached the shell.
  if (typeof view?.setTimeout === 'function') view.setTimeout(reveal, 0); else reveal();
}

export function asideBlock(doc, title) {
  const block = el(doc, 'div', 'rl-aside-block');
  block.appendChild(el(doc, 'p', 'rl-aside-title', title));
  return block;
}

// One hue family per collection; topic groups step through its bindings (deep, mid, pale, deep with a
// shifted hue) so a collection reads as one set with visible topics. Deep bindings carry a light title
// (lightness at most 34%), pale ones a dark title (lightness at least 80%); both stay above 4.5:1.
const COLLECTION_HUES = Object.freeze({
  frame: [252, 30], column: [352, 34], 'principles-lesson': [150, 26], 'principles-node': [210, 30],
  'atlas-node': [30, 34], 'atlas-foundation': [182, 32], manager: [36, 10]
});
const hashOf = (text) => { let h = 0; for (const ch of String(text || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
function toneFor(entry, groupIndex = 0, { deep = false } = {}) {
  const [hue, sat] = COLLECTION_HUES[entry.surface] || [28, 18];
  const jitter = (hashOf(entry.id) % 3) - 1;
  const variant = deep ? groupIndex % 2 * 3 : groupIndex % 4;
  if (variant === 2) return { bg: `hsl(${hue + jitter * 3} ${Math.min(48, sat + 14)}% ${84 + jitter}%)`, ink: '#24231f' };
  const shift = variant === 3 ? 14 : 0;
  const light = variant === 1 ? 31 : 25;
  return { bg: `hsl(${hue + shift + jitter * 4} ${sat}% ${light + jitter * 2}%)`, ink: '#f2f0e7' };
}
const collectionTone = (surface) => { const [hue, sat] = COLLECTION_HUES[surface] || [28, 18]; return `hsl(${hue} ${sat}% 34%)`; };

// The shelf can tell only that a document was opened here, so every mark says 열어 봄, never 읽음.
export const OPENED_WORDS = Object.freeze({ count: '편 열어 봄', mark: '열어 봄', opened: '이 브라우저에서 열어 본 글', unopened: '아직 열지 않은 글', sort: '안 열어 본 글' });
export const SHELF_SORTS = Object.freeze([['topic', '주제'], ['title', '제목'], ['unread', OPENED_WORDS.sort]]);
const SHELF_ROWS = 3;
// Documents opened here, not read: opening a document is all the shelf can see. One store holds it: the learning state
// (aio-knowledge-learning-v1) the pages write when a document opens, under the page's own id. The shelf writes the same
// ids, and the list it kept apart before (prefs 'research_read', index ids) joins that store once and is removed.
const OPENED_KEY = 'research_read';
const VIEWED_ID = Object.freeze({
  frame: (id) => `principles-frame:${id}`,
  'principles-lesson': (id) => `principles:${id}`,
  'principles-node': (id) => `principles-node:${id}`,
  'atlas-node': (id) => `atlas-node:${id}`,
  'atlas-foundation': (id) => `atlas-foundations:${id}`
});
/** The learning-state id the page itself records for an index entry (the index id for a surface with no page id). */
export function viewedIdOf(entry) {
  const map = VIEWED_ID[entry?.surface];
  return map ? map(String(entry.id).split(':').slice(1).join(':')) : String(entry?.id || '');
}
let shelfCollection = null; // a collection the reader picked this session; otherwise the open document's

/** The one opened-document store, with the shelf's older separate list moved into it. */
export function openedStore(root, prefs, docs = []) {
  let learning = null;
  try { learning = createAppKnowledgeLearningState(root); } catch (_) { learning = null; }
  let progress = learning?.snapshot().progress || {};
  try {
    const old = prefs?.get?.(OPENED_KEY);
    const list = old ? JSON.parse(old) : null;
    if (learning && Array.isArray(list)) {
      const byIndexId = new Map(docs.map((entry) => [entry.id, viewedIdOf(entry)]));
      const moved = learning.markViewedMany(list.filter((id) => typeof id === 'string').map((id) => byIndexId.get(id) || id));
      progress = moved.progress;
      if (moved.persistence === 'saved' || !list.length) prefs.remove?.(OPENED_KEY);
    }
  } catch (_) { /* an unreadable old list is dropped with the rest of its key next time */ }
  return {
    isOpened: (entry) => Boolean(progress[viewedIdOf(entry)]?.viewed),
    mark: (entry) => { if (learning) progress = learning.markViewed(viewedIdOf(entry)).progress; }
  };
}
// The document the page has open, from the same URL params the search index routes to.
// Three documents of this screen: the open document's topic group (itself excluded), else the screen's first entries.
export function relatedEntries(entries, page, search, limit = 3) {
  const docs = (entries || []).filter((entry) => entry?.route?.page === page && entry.title);
  const open = openEntry(docs, page, search);
  const pool = open ? docs.filter((entry) => entry.id !== open.id && entry.surface === open.surface && entry.group === open.group) : [];
  return (pool.length ? pool : docs.filter((entry) => entry.id !== open?.id)).slice(0, limit);
}

function openEntry(entries, page, search) {
  const params = new URLSearchParams(search || '');
  return entries
    .filter((entry) => entry.route?.page === page && Object.keys(entry.route.params || {}).length
      && Object.entries(entry.route.params).every(([key, value]) => params.get(key) === String(value)))
    .sort((a, b) => Object.keys(b.route.params).length - Object.keys(a.route.params).length)[0] || null;
}
// The spine shows the main title (before " — ") in one column, cut from the end with "…" so its start stays readable;
// the full title is the spine's accessible name and its hover/focus tip. v57.79 (UI review): a two-column title broke
// mid-phrase and the second column read as a stray fragment ("의 구분", "전이", "감소"). Size follows that text and a
// stable per-document variation, and encodes nothing else.
function spineShape(entry) {
  const chars = [...String(entry.title).split(' — ')[0].trim()];
  const perColumn = Math.min(15, Math.max(8, chars.length));
  const shown = chars.length > perColumn ? `${chars.slice(0, perColumn - 1).join('').trimEnd()}…` : chars.join('');
  const h = hashOf(entry.id);
  return { shown, width: 40 + (h % 4) * 4, height: Math.round(48 + perColumn * 12.5 + (h % 5) * 3) };
}

function renderShelf(doc, root, { shelfTitle, shelfBody, prefs, entries, currentPage, onLocal }) {
  const docs = entries.filter((entry) => entry?.route?.page && entry.title);
  if (!docs.length) { shelfTitle.textContent = '서가'; return; }
  const view = doc.defaultView || root;
  const open = openEntry(docs, currentPage, knowledgeRouteParams(root?.location).toString());
  const opened = openedStore(root, prefs, docs);
  if (open) opened.mark(open);
  const isOpened = opened.isOpened;
  const rank = (surface) => { const at = SURFACE_ORDER.indexOf(surface); return at < 0 ? SURFACE_ORDER.length : at; };
  const bySurface = new Map();
  for (const entry of docs) {
    if (!bySurface.has(entry.surface)) bySurface.set(entry.surface, { surface: entry.surface, label: entry.surfaceLabel || entry.surface, items: [], groups: [] });
    const collection = bySurface.get(entry.surface);
    collection.items.push(entry);
    if (entry.group && !collection.groups.includes(entry.group)) collection.groups.push(entry.group);
  }
  const collections = [...bySurface.values()].sort((a, b) => rank(a.surface) - rank(b.surface));
  const groupCount = new Set(docs.map((entry) => `${entry.surface}/${entry.group}`)).size;
  const toneOf = (entry, options) => toneFor(entry, Math.max(0, bySurface.get(entry.surface).groups.indexOf(entry.group)), options);
  const pageDefault = collections.find((collection) => collection.items[0].route.page === currentPage);
  let active = shelfCollection === 'all' || collections.some((collection) => collection.surface === shelfCollection)
    ? shelfCollection : (open?.surface || pageDefault?.surface || collections[0].surface);
  const savedSort = prefs.get('research_shelf_sort');
  let sort = SHELF_SORTS.some(([key]) => key === savedSort) ? savedSort : 'topic';
  let selected = open;
  let expanded = false;

  const tools = el(doc, 'div', 'rl-shelf-tools');
  const chips = el(doc, 'div', 'rl-shelf-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', '컬렉션');
  const sorts = el(doc, 'div', 'rl-shelf-sort');
  sorts.setAttribute('role', 'group');
  sorts.setAttribute('aria-label', '정렬');
  // 2026-10-14 audit: the spine shade is the topic group inside a collection; say so once next to the chips.
  // Shades repeat across distant groups, so the line names neighbouring spines and shows only in topic order.
  const legend = el(doc, 'p', 'rl-shelf-legend', '같은 색 묶음 = 같은 주제');
  tools.append(chips, sorts);
  const stage = el(doc, 'div', 'rl-shelf-stage');
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', '책장 — 화살표 키로 이동, Enter로 책 펼치기');
  const tip = el(doc, 'div', 'rl-shelf-tip');
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  const book = el(doc, 'section', 'rl-book');
  book.hidden = true;
  book.setAttribute('aria-live', 'polite');
  const picks = el(doc, 'div', 'rl-picks');
  const drawPicks = () => {
    // The scenario-state artifact carries the producer's crossroads.nextEvent (the same selector the screens read); the
    // library does not load the market interpretation pipeline for one label.
    const chosen = readingPicks(docs, root?.[SCENARIO_STATE.key]?.crossroads);
    const rows = [['처음이라면', chosen.first], [chosen.eventLabel ? `다음 발표(${chosen.eventLabel.replace(/\s*\(.*\)\s*$/, '')})와 이어지는 글` : null, chosen.today]].filter(([label, items]) => label && items.length);
    picks.replaceChildren(...rows.map(([label, items]) => {
      const row = el(doc, 'div', 'rl-picks-row');
      row.append(el(doc, 'span', 'rl-picks-label', label), ...items.map((entry) => {
        const go = el(doc, 'button', 'rl-picks-item', entry.title);
        go.type = 'button';
        go.addEventListener('click', () => openResearchRoute(root, entry.route, { currentPage, onLocal }));
        return go;
      }));
      return row;
    }));
    picks.hidden = !rows.length;
  };
  drawPicks();
  refreshSharedArtifact(root, SCENARIO_STATE).then(({ changed }) => { if (changed) drawPicks(); }).catch(() => {});
  shelfBody.replaceChildren(picks, tools, legend, stage, book);

  const stat = (value, unit) => { const span = el(doc, 'span'); span.append(el(doc, 'b', null, String(value)), doc.createTextNode(unit)); return span; };
  const updateTitle = () => {
    const done = docs.filter(isOpened).length;
    const stats = el(doc, 'span', 'rl-shelf-stats');
    const parts = [stat(docs.length, '편'), stat(collections.length, '개 컬렉션'), stat(groupCount, '개 주제')];
    if (done) parts.push(stat(done, OPENED_WORDS.count));
    parts.forEach((part, index) => { if (index) stats.appendChild(doc.createTextNode(', ')); stats.appendChild(part); });
    const toggle = el(doc, 'span', 'rl-shelf-toggle', shelfBody.parentElement?.open === false ? '펼치기' : '접기');
    shelfTitle.replaceChildren(el(doc, 'span', 'rl-shelf-name', '서가'), stats, toggle);
  };
  shelfBody.parentElement?.addEventListener('toggle', () => { updateTitle(); if (shelfBody.parentElement.open) drawShelf(); });

  const drawTools = () => {
    chips.replaceChildren(...[{ surface: 'all', label: '전체', items: docs }, ...collections].map((collection) => {
      const button = el(doc, 'button', 'rl-shelf-chip');
      button.type = 'button';
      if (collection.surface !== 'all') { const swatch = el(doc, 'i'); swatch.style.setProperty('--chip-tone', collectionTone(collection.surface)); button.appendChild(swatch); }
      button.append(doc.createTextNode(collection.label), el(doc, 'span', null, String(collection.items.length)));
      button.setAttribute('aria-pressed', collection.surface === active ? 'true' : 'false');
      button.addEventListener('click', () => { active = collection.surface; shelfCollection = active; expanded = false; drawTools(); drawShelf(); });
      return button;
    }));
    const label = el(doc, 'span', 'rl-shelf-sort-label', '정렬');
    label.setAttribute('aria-hidden', 'true');
    sorts.replaceChildren(label, ...SHELF_SORTS.map(([key, text]) => {
      const button = el(doc, 'button', 'rl-shelf-seg', text);
      button.type = 'button';
      button.setAttribute('aria-pressed', key === sort ? 'true' : 'false');
      button.addEventListener('click', () => { sort = key; prefs.set('research_shelf_sort', key); drawTools(); drawShelf(); });
      return button;
    }));
  };
  const visible = () => {
    const list = [...(active === 'all' ? docs : bySurface.get(active)?.items || [])];
    if (sort === 'title') return list.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
    if (sort === 'unread') return list.sort((a, b) => Number(isOpened(a)) - Number(isOpened(b)));
    // Topic order keeps each collection's authored order inside a group (Array.sort is stable).
    return list.sort((a, b) => rank(a.surface) - rank(b.surface) || String(a.group || '').localeCompare(String(b.group || ''), 'ko'));
  };
  const spines = () => [...stage.querySelectorAll('.rl-spine')];
  const showTip = (spine, entry) => {
    tip.replaceChildren(doc.createTextNode(entry.title), el(doc, 'small', null, [entry.surfaceLabel, entry.group ? `주제 ${entry.group}` : null, isOpened(entry) ? OPENED_WORDS.mark : null].filter(Boolean).join(', ')));
    tip.hidden = false;
    const s = spine.getBoundingClientRect();
    const box = stage.getBoundingClientRect();
    const width = tip.offsetWidth;
    tip.style.left = `${Math.round(Math.min(Math.max(0, s.left - box.left + s.width / 2 - width / 2), box.width - width))}px`;
    tip.style.top = `${Math.round(s.top - box.top - tip.offsetHeight - 8)}px`;
  };
  const hideTip = () => { tip.hidden = true; };
  const openBook = (entry) => {
    selected = entry;
    for (const spine of spines()) spine.setAttribute('aria-current', spine.dataset.entry === entry.id ? 'true' : 'false');
    const tone = toneOf(entry, { deep: true }).bg; // the cover always takes a deep binding under its light lettering
    const cover = el(doc, 'div', 'rl-book-cover');
    cover.style.setProperty('--tone', tone);
    const plate = el(doc, 'div', 'rl-book-plate');
    plate.append(el(doc, 'small', null, '리서치 라이브러리'), el(doc, 'i'), el(doc, 'strong', null, entry.surfaceLabel || '문서'));
    cover.append(plate, el(doc, 'span', 'rl-book-cover-foot', entry.group || ''));
    const body = el(doc, 'div', 'rl-book-body');
    const tags = el(doc, 'div', 'rl-book-tags');
    [entry.surfaceLabel, entry.group].filter(Boolean).forEach((tag) => tags.appendChild(el(doc, 'span', 'rl-book-tag', tag)));
    const close = el(doc, 'button', 'rl-book-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '책 닫기');
    close.addEventListener('click', () => {
      book.hidden = true;
      const spine = spines().find((node) => node.dataset.entry === entry.id);
      spine?.focus();
    });
    const actions = el(doc, 'div', 'rl-book-actions');
    const openButton = el(doc, 'button', 'rl-shelf-btn is-primary', '읽기');
    openButton.type = 'button';
    openButton.addEventListener('click', () => {
      opened.mark(entry);
      openResearchRoute(root, entry.route, { currentPage, onLocal });
    });
    const askButton = el(doc, 'button', 'rl-shelf-btn', 'AI에게 이 글 묻기');
    askButton.type = 'button';
    askButton.addEventListener('click', () => askLibraryAi(root,
      `「${entry.title}」(${entry.surfaceLabel || '리서치 라이브러리'})의 핵심 논리를 3~5줄로 정리하고, 이 관점이 틀릴 수 있는 조건과 함께 확인할 지표를 알려줘.`, currentPage));
    actions.append(openButton, askButton);
    body.append(tags, close, el(doc, 'h3', null, entry.title), el(doc, 'p', null, entry.text || ''),
      el(doc, 'span', 'rl-book-status', isOpened(entry) ? OPENED_WORDS.opened : OPENED_WORDS.unopened), actions);
    book.replaceChildren(cover, body);
    book.hidden = false;
    const rect = book.getBoundingClientRect();
    if (rect.bottom > (view.innerHeight || 0) && typeof book.scrollIntoView === 'function') book.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const makeSpine = (entry) => {
    const shape = spineShape(entry);
    const spine = el(doc, 'button', 'rl-spine');
    spine.type = 'button';
    spine.dataset.entry = entry.id;
    const tone = toneOf(entry);
    spine.style.setProperty('--tone', tone.bg);
    spine.style.setProperty('--ink', tone.ink);
    spine.style.width = `${shape.width}px`;
    spine.style.height = `${shape.height}px`;
    const title = el(doc, 'span', 'rl-spine-title');
    title.appendChild(el(doc, 'span', null, shape.shown));
    spine.appendChild(title);
    if (isOpened(entry)) { spine.classList.add('is-opened'); spine.appendChild(el(doc, 'span', 'rl-spine-ribbon')); }
    spine.setAttribute('aria-label', `${entry.title} — ${[entry.surfaceLabel, entry.group ? `주제 ${entry.group}` : null].filter(Boolean).join(', ')}${isOpened(entry) ? `, ${OPENED_WORDS.mark}` : ''}`);
    spine.setAttribute('aria-current', selected?.id === entry.id ? 'true' : 'false');
    spine.tabIndex = -1;
    spine.addEventListener('click', () => openBook(entry));
    spine.addEventListener('pointerenter', () => showTip(spine, entry));
    spine.addEventListener('pointerleave', hideTip);
    spine.addEventListener('focus', () => showTip(spine, entry));
    spine.addEventListener('blur', hideTip);
    return { node: spine, width: shape.width };
  };
  // Pack the spines into shelf tiers that fit the stage width; the first three tiers show until the
  // reader asks for the rest.
  let packedWidth = 0;
  const drawShelf = () => {
    hideTip();
    const list = visible();
    legend.hidden = sort !== 'topic';
    const width = Math.max(260, (stage.clientWidth || 880) - 24);
    packedWidth = stage.clientWidth;
    const tiers = [[]];
    let used = 0;
    let lastGroup = null;
    for (const entry of list) {
      const spine = makeSpine(entry);
      const gap = sort === 'topic' && lastGroup !== null && entry.group !== lastGroup ? 16 : 0;
      if (used + gap + spine.width > width && tiers.at(-1).length) { tiers.push([]); used = 0; }
      else if (gap) { const spacer = el(doc, 'span', 'rl-shelf-gap'); spacer.setAttribute('aria-hidden', 'true'); tiers.at(-1).push(spacer); used += gap; }
      tiers.at(-1).push(spine.node);
      used += spine.width + 2;
      lastGroup = entry.group;
    }
    const selectedTier = tiers.findIndex((tier) => tier.some((node) => node.dataset?.entry === selected?.id));
    const limit = expanded ? tiers.length : Math.max(SHELF_ROWS, selectedTier + 1);
    const nodes = [];
    tiers.slice(0, limit).forEach((tier) => {
      const row = el(doc, 'div', 'rl-shelf-tier');
      row.append(...tier);
      const plank = el(doc, 'div', 'rl-shelf-plank');
      plank.setAttribute('aria-hidden', 'true');
      nodes.push(row, plank);
    });
    if (tiers.length > limit) {
      const hiddenCount = tiers.slice(limit).reduce((sum, tier) => sum + tier.filter((node) => node.dataset?.entry).length, 0);
      const more = el(doc, 'button', 'rl-shelf-more', `${hiddenCount}편 더 보기`);
      more.type = 'button';
      // The redraw replaces this button, so focus moves to the first spine it showed (the shelf's one tab stop).
      more.addEventListener('click', () => {
        const before = spines().length;
        expanded = true; drawShelf();
        const all = spines();
        if (!all[before]) return;
        all.forEach((spine) => { spine.tabIndex = -1; });
        all[before].tabIndex = 0;
        all[before].focus();
      });
      nodes.push(more);
    }
    stage.replaceChildren(...nodes, tip);
    const all = spines();
    const current = all.find((spine) => spine.dataset.entry === selected?.id) || all[0];
    if (current) current.tabIndex = 0;
    if (selected && !list.includes(selected)) book.hidden = true;
    updateTitle();
  };
  stage.addEventListener('keydown', (event) => {
    const all = spines();
    const at = all.indexOf(doc.activeElement);
    if (at < 0) return;
    if (event.key === 'Escape') { book.hidden = true; return; }
    const next = event.key === 'ArrowRight' ? at + 1 : event.key === 'ArrowLeft' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : null;
    if (next == null || !all[next]) return;
    event.preventDefault();
    all[at].tabIndex = -1;
    all[next].tabIndex = 0;
    all[next].focus();
  });
  if (typeof view.ResizeObserver === 'function') {
    let timer = null;
    const observer = new view.ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!stage.isConnected) { observer.disconnect(); return; }
        if (Math.abs(stage.clientWidth - packedWidth) > 40) drawShelf();
      }, 150);
    });
    observer.observe(stage);
  }
  drawTools();
  drawShelf();
}

// One rule for what kind of event a headline reports: a deal (partnership, contract, customer win, acquisition), a
// guidance or results print, a regulatory or legal step, or an opinion (a view, a buy case, a question or explainer)
// that reports no event. The server news score (scripts/lib/news-selection.mjs), the important-news pick
// (briefing/news-picks.js) and the day ledger's cause model (market/day/day-cause.js) read this one rule.
// 12/1: "Cerebras Stock Jumps 25%. A Shock Nvidia Deal Turns Threat into Ally." reached no face while "Why You Should
// Start Buying Microsoft Stock Now" was printed among the cause verdicts.
import { isExplainerHeadline } from './headline-form.js';
import { isMonthlySalesHeadline } from './monthly-sales.js';

const PROMO = [/\bstocks? to buy\b/i, /\breasons? to (?:buy|sell)\b/i, /\bto buy hand over fist\b/i, /\bundervalued\b[^.]*\bstocks\b/i, /(?<![가-힣])사라고/, /(?<![가-힣])매수 추천/];
/** A stock-pick or reason-to-buy title: promotion, not news. */
export const isPromotionalTitle = (title) => PROMO.some((pattern) => pattern.test(String(title || '')));

// An interview or a person's remark, not an announcement: a view verb, or "says" after a person's role ("Russia says"
// and "minister says" are a government's statement and stay reports).
export const OPINION_EN = /\b(?:thinks?|believes?|interview|podcast|op-ed)\b|\b(?:ceo|chief executive|founder|chairman|analyst|strategist|investor|billionaire)\b[^,;:]{0,40}\b(?:says?|said)\b/i;
export const OPINION_KO = /(?<![가-힣])인터뷰(?:에서|서)?(?![가-힣])|(?:라고|다고)\s?말했다(?![가-힣])/;
// A stance or a buy case: a firm turning bullish, a columnist's position, "you should".
const VIEW_EN = /\b(?:here[’']s (?:one way|how) to (?:play|trade|profit from)\b|turns? (?:bullish|bearish)|(?:is|are|stays?|remains?|gets?) (?:bullish|bearish)|here['’]s where i stand|i(?:['’]m| am) (?:buying|selling|bullish|bearish)|you should|should you|my (?:top|favou?rite) (?:stock|pick)|top picks?|best (?:stocks?|buys?)|commentary:)/i;
const VIEW_KO = /(?:매수|매도)해야\s?(?:하는|할)|해야 하는 이유|(?<![가-힣])논평(?![가-힣])|강세\s?베팅|약세\s?베팅/;

// "SpaceX, CoreWeave tap structured deals as AI financing shifts beyond bonds" is money raised or
// returned, not a partnership. Financing, debt, a bond or note sale, a loan or credit line, an offering, a buyback, a
// dividend or a stake sale is read before a deal ("… financing deal" is financing).
const CAPITAL_EN = /\b(?:financ(?:ing|es|ed)|refinanc\w*|funding round|raises? \$[\d.,]+\s*(?:billion|million|bn|m)\b|raises? (?:debt|capital|cash|funds)|debt (?:sale|offering|deal|raise|financing|issuance)|(?:sells?|issues?|prices?|priced) (?:\$[\d.,]+\s*(?:billion|million|bn) (?:of |in )?)?(?:bonds?|notes|debt|shares|stock)|bond (?:sale|deal|offering|issue|market debut)|(?:notes?|share|stock|secondary|public|equity|convertible) offering|initial public offering|(?<!post-)\bipo\b(?!\s(?:highs?|prices?|levels?|slump))|convertible (?:notes?|bonds?)|(?:term )?loans?|credit (?:facility|line|agreement)|borrow(?:s|ed|ing)?|buybacks?|share repurchases?|repurchase program|dividends?|stake sale|(?:sells?|sold|offloads?|trims?|dumps?) (?:its |a |part of its )?(?:entire |remaining |whole )?(?:[\d.]+% )?stake)\b/i;
const CAPITAL_KO = /(?:자금\s?조달|회사채|유상\s?증자|자사주\s?(?:매입|소각)|전환사채|채권\s?발행|대출|차입|신용\s?한도|크레딧\s?라인|배당|지분\s?매각|블록딜|기업\s?공개|상장\s?추진)/;
const DEAL_EN = /\b(?:deals?|partnerships?|partners? with|teams? up|tie-?up|collaborat\w*|alliance|agreements?|contracts?|joint venture|licens(?:e|ing) (?:deal|pact)|pact|stake in|invests? (?:in|\$)|investment in|picks? [A-Z][\w.&-]* (?:chips?|gpus?|servers?)|taps? [A-Z][\w.&-]*(?: [A-Z][\w.&-]*)? (?:to|for)|selects?|to use|orders?|acquir(?:e|es|ed|ing)|acquisition|merger|takeover|buyout)\b/i;
// "스페이스X, 블룸에너지 연료전지 도입 계획" is the customer's choice, the Korean of "SpaceX to use Bloom fuel cells".
const DEAL_KO = /(?:협력|제휴|파트너십|계약|수주|인수|합병|지분\s?투자|공급\s?(?:계약|합의)|동맹|(?:도입|채택)\s?(?:할\s?)?계획)/;
const GUIDANCE_EN = /\b(?:guidance|forecasts? (?:quarterly|annual|full-year|revenue|sales|profit)|(?:raises|lifts|cuts|lowers|boosts|trims|reaffirms) (?:its )?(?:full-year |annual |quarterly )?(?:forecast|outlook|guidance|targets?)|outlook (?:cut|raised|lifted|lowered)|reports? (?:higher|lower|record|strong|weak)\b[^,;]{0,40}\b(?:revenue|sales|profit|earnings)|(?:quarterly|third-quarter|fourth-quarter|first-quarter|second-quarter) (?:results|revenue|profit|earnings)|(?:beats?|misses?|tops?) (?:estimates|expectations)|preannounc\w*|(?:weak|strong|soft|disappointing|upbeat|downbeat|tepid|bleak|solid|record) (?:earnings|results|quarter|revenue|sales|profit|guidance|forecast|outlook)|(?:revenue|sales|profit|earnings|full-year|annual|quarterly) (?:forecast|outlook)|earnings (?:miss|beat))\b/i;
// "Salesforce stock sinks 10% on weak earnings and revenue forecast" and "RBC Earnings Miss …" are the print
// too (a print's adjective or the forecast noun after its measure).
// "실적 발표 앞두고 … 목표주가 하향" is an analyst's call before the print, not the print.
const GUIDANCE_KO = /(?:가이던스|실적\s?(?:예상\s?(?:상회|하회)|호조|부진|서프라이즈)|매출\s?전망|전망\s?(?:상향|하향))/;
// A testimony is the hearing's step ("Read Jensen Huang's Full Statement to Congress on Nvidia and Alice Huang").
const REGULATORY_EN = /\b(?:fda|approv(?:al|es|ed)|antitrust|probes?|investigat(?:es|ed|ion|ing)|lawsuits?|sues?|sued|ruling|court|fined?|ban(?:s|ned)?|export (?:curbs?|controls?|ban|rules?)|sanctions?|subpoena\w*|regulators?|doj|ftc|sec charges|senate|hearing|testif(?:y|ies|ied|ying)|testimony|statement to (?:congress|lawmakers|senators))\b/i;
// A worry about a rule is not a step ("중국 규제 우려 속 오픈 웨이트 AI 모델 출시" is a launch).
const REGULATORY_KO = /(?:승인|규제|소송|제재|조사|수출\s?통제|벌금|과징금|청문회|소환)(?!\s?(?:우려|리스크|위험|가능성|불확실))/;
// A newsletter roundup ("Amazon showcases its AI prowess. Plus, why Cardinal Health is having its worst day") strings
// several stories together and reports no one event.
const ROUNDUP_EN = /(?:^|[.!?:]\s+)plus,\s/i;
// A product or roadmap announcement is a dated company event too — "Nvidia debuts
// supercomputer for space data centers" and "Nvidia develops GPU system for space … with SpaceX" were read as plain reports
// and lost their seats to Nvidia's stock-move stories. Read after a deal (a launch with a named partner is the deal).
// A model or chip release, an open-sourced model, a rename, orders opening
// and a delayed model are launches and roadmap steps too ("Amazon releases its first open-weight model, Ergo", "SpaceX
// Rebrands Cursor As Grok Build", "Anthropic delays next model's pretraining to January").
// A stock's debut is no launch ("Anthropic shakes off post-IPO slump to surpass debut opening price").
const PRODUCT_EN = /\b(?:unveil(?:s|ed|ing)?|(?<!(?:since|trading|market|stock|ipo|its|public) )debut(?:s|ed)?(?! (?:opening |trading )?(?:prices?|levels?|highs?))|launch(?:es|ed)?|introduc(?:es|ed)|rolls? out|rolled out|develops?|developed|showcas(?:es|ed)|announcements|roadmap|releas(?:es|ed)\b[^,;:]{0,40}\b(?:models?|chips?|devices?|versions?|tools?|apps?)|open-sourc(?:es|ed)|rebrands?|renam(?:es|ed)|previews?|opens? (?:u\.s\. )?(?:pre-?)?orders|goes on sale|will (?:cost|sell for|retail for) \$|(?:delays?|postpones?)\b[^,;:]{0,40}\b(?:models?|launch|release|pre-?training|training))\b/i;
// A channel line ends on the noun ("… 에르고(Ergo)와 … 트레이니엄3 SR을 공개.").
const PRODUCT_KO = /(?:(?<!비)공개(?:했|한다|하며|해)|(?:을|를)\s?공개(?![가-힣])|출시|선보|로드맵|신제품|공동\s?개발|건\s?발표|사명\s?변경|명칭\s?변경|이름을?\s?바꿔|예약\s?판매|(?:모델|출시|사전\s?학습)[^,.]{0,20}연기)/;
// A company's or its leader's stated position on policy — an essay, an open or joint letter, a call on government or
// rivals — is a dated event of that company ("Anthropic Delays New Model, Urges Rules to Slow AI Development", "OpenAI
// asks rival labs to cap superintelligence"); read after a launch, so a launch that also urges something stays a launch.
const STATEMENT_EN = /\b(?:essay|open letter|joint statement|manifesto|blog post|calls? (?:for|on|to)|urg(?:es|ed|ing)|implores?|pledg(?:es|ed)|propos(?:es|ed) (?:limits?|rules?|caps?|standards?|a ban)|outlines? (?:a )?(?:plan|proposal|framework|rules)|asks? (?:rival|other|ai)\b)/i;
const STATEMENT_KO = /(?:기고문|기고|공개\s?서한|공동\s?성명|성명(?:을)?\s?발표|촉구|입장\s?발표)/;
// A company's own research finding or paper ("Anthropic's AI Finds Crack in Quantum-Proof Encryption Standards"): dated, and
// it moved the quantum and crypto names on 12/2-12/3.
const RESEARCH_EN = /\b(?:(?:research|paper|study)\b[^,;:]{0,40}\b(?:finds?|shows?|suggests?|reveals?)|finds? (?:a )?(?:crack|flaw|weakness|vulnerabilit\w*|bug)|discover(?:s|ed)? (?:a )?(?:theoretical |new )?(?:way|method|flaw|weakness|vulnerabilit\w*)|publish(?:es|ed) (?:a )?(?:paper|research|study))\b/i;
const RESEARCH_KO = /(?:논문|연구\s?결과|연구진?[^,.]{0,12}(?:발견|공개|밝혀))/;

/** A stance or a buy case (not a question or a check-in, which the news ranking keeps as the reading's context). */
export const isViewHeadline = ({ title = '', titleKo = '' } = {}) => isPromotionalTitle(title) || isPromotionalTitle(titleKo) || VIEW_EN.test(String(title || '')) || VIEW_KO.test(String(titleKo || ''));

/** The event kinds in the order a title is read: an opinion reports no event whatever else it names. */
export const HEADLINE_EVENT_KINDS = Object.freeze(['opinion', 'regulatory', 'guidance', 'capital', 'deal', 'product', 'statement', 'research']);

/**
 * What a headline reports: 'opinion' (a view, a buy case, a question, an explainer or a promotion; no event of its
 * own), 'regulatory', 'guidance', 'capital', 'deal', 'product', 'statement' (a stated policy position), 'research' (a
 * company's own finding or paper), or null (a plain report: a move, a market story, a remark).
 * @param {{title?: string, titleKo?: string}} headline
 */
export function headlineEventKind({ title = '', titleKo = '' } = {}) {
  const en = String(title || ''), ko = String(titleKo || '');
  if (isExplainerHeadline({ title: en, titleKo: ko }) || isViewHeadline({ title: en, titleKo: ko }) || ROUNDUP_EN.test(en)) return 'opinion';
  if (REGULATORY_EN.test(en) || REGULATORY_KO.test(ko)) return 'regulatory';
  if (!isMonthlySalesHeadline(`${en} ${ko}`) && (GUIDANCE_EN.test(en) || GUIDANCE_KO.test(ko))) return 'guidance';
  if (CAPITAL_EN.test(en) || CAPITAL_KO.test(ko)) return 'capital';
  if (DEAL_EN.test(en) || DEAL_KO.test(ko)) return 'deal';
  if (PRODUCT_EN.test(en) || PRODUCT_KO.test(ko)) return 'product';
  if (STATEMENT_EN.test(en) || STATEMENT_KO.test(ko)) return 'statement';
  if (RESEARCH_EN.test(en) || RESEARCH_KO.test(ko)) return 'research';
  return null;
}

/** A kind that is a dated company event (it happened on a day and names who did it): every kind but an opinion. */
export const isCompanyEventKind = (kind) => HEADLINE_EVENT_KINDS.includes(kind) && kind !== 'opinion';

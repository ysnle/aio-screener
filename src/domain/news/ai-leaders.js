// The AI·반도체·데이터센터 대표 기업 set (owner 2026-12-03). A 12/1 roundup of eleven events of the model labs and
// hyperscalers (Meta's Muse Charm orders, Huang's closed-door testimony, DeepMind's CellGemma, the Altman–Brockman
// essay, Anthropic's pretraining delay, Anthropic's encryption paper, Nvidia's Kyber Galaxy with SpaceX, Amazon's Ergo
// model and Trainium3 SR chip, Cursor renamed Grok Build, Apple's Siri news deals, OpenRouter usage) reached one news
// row: no feed asked for the labs by name, no scoring rule knew a model or a device launch, and the AI lane's twenty seats
// went to market reports. These companies' own launches, model and chip releases, policy statements and partnerships
// are market news whether or not they are listed. One table read by the news feeds, scoring and event seats
// (scripts/lib/news-selection.mjs), the channel extractor (scripts/lib/telegram-signals.mjs) and the day ledger's
// company events (market/day/company-events.js).
// A listed member carries its registry symbol (entity/company-aliases.js); an unlisted lab carries its company-graph
// node (PRIVATE_NODES) and no symbol: no ticker is guessed. Order matters: the first member a headline names is its subject.

// Siri in its own spelling only: an option listing "SIRI Dec 2026 33.000 put" is Sirius XM.
const APPLE_RE = /\b[Aa]pple\b|\bAPPLE\b|\bSiri\b|\b[Tt]im [Cc]ook\b|애플/;

/** { id, sym (listed symbol or null), node (company-graph node of an unlisted lab or null), ko, query (feed words), re } */
export const AI_LEADERS = Object.freeze([
  { id: 'nvidia', sym: 'NVDA', node: null, ko: '엔비디아', query: null, re: /\bnvidia\b|\bjensen huang\b|엔비디아|젠슨\s?황/i },
  { id: 'openai', sym: null, node: '@OpenAI', ko: '오픈AI', query: 'OpenAI OR ChatGPT OR "Sam Altman"', re: /\bopen\s?ai\b|\bchatgpt\b|\baltman\b|\bbrockman\b|오픈\s?AI|올트먼|알트먼|알트만|브록만/i },
  { id: 'anthropic', sym: null, node: '@Anthropic', ko: '앤트로픽', query: 'Anthropic OR "Claude AI" OR Amodei', re: /\banthropic\b|\bamodei\b|\bclaude\b|앤트로픽|앤스로픽|아모데이/i },
  { id: 'google', sym: 'GOOGL', node: null, ko: '구글', query: 'DeepMind OR Gemini OR "Google AI"', re: /\bgoogle\b|\balphabet\b|\bdeepmind\b|\bgemini\b|구글|알파벳|딥마인드|제미나이/i },
  { id: 'meta', sym: 'META', node: null, ko: '메타', query: '"Meta AI" OR Zuckerberg', re: /\bmeta\b(?![- ]analys)|\bzuckerberg\b|메타(?!버스|데이터)|저커버그/i },
  { id: 'amazon', sym: 'AMZN', node: null, ko: '아마존', query: 'AWS OR Trainium OR "Amazon AI"', re: /\bamazon\b|\baws\b|\btrainium\w*|\bbezos\b|아마존|트레이니엄/i },
  { id: 'microsoft', sym: 'MSFT', node: null, ko: '마이크로소프트', query: 'Copilot OR "Microsoft AI"', re: /\bmicrosoft\b|\bazure\b|\bcopilot\b|\bnadella\b|마이크로소프트|코파일럿/i },
  { id: 'apple', sym: 'AAPL', node: null, ko: '애플', query: 'Siri OR "Apple Intelligence"', re: APPLE_RE },
  { id: 'spacex', sym: 'SPCX', node: null, ko: '스페이스X', query: 'SpaceX OR "Grok Build"', re: /\bspace\s?x\b|\bstarlink\b|\bgrok build\b|스페이스\s?X|스타링크/i },
  { id: 'xai', sym: null, node: '@xAI', ko: 'xAI', query: 'xAI OR Grok', re: /\bxai\b|\bgrok\b|그록/i }
].map((row) => Object.freeze(row)));

export const AI_LEADER_BY_ID = Object.freeze(Object.fromEntries(AI_LEADERS.map((row) => [row.id, row])));

/** The members a text names, in table order (each once). */
export function aiLeadersNamedIn(text) {
  const value = String(text || '');
  return AI_LEADERS.filter((row) => row.re.test(value));
}

// What makes a headline about the AI industry rather than a company's stock: a lab, a model or assistant by name, or an
// AI product noun. "Amazon to buy 120 Blue Origin rocket launches" names a member and is no AI story.
const AI_INDUSTRY_WORDS = /\b(?:open\s?ai|anthropic|deepmind|xai|grok(?: build)?|gemini|claude|chatgpt|copilot|trainium\w*|cellgemma|openrouter)\b|\bAI (?:models?|chips?|devices?|gadgets?|hardware|agents?|assistants?|coding|labs?|safety|research(?:ers)?|accelerators?|servers?|supercomputers?)\b|\bopen[- ]weights?\b|\bsuperintelligen\w*|\bAGI\b|\bfrontier (?:ai|models?)\b|\b(?:large )?language models?\b|\bLLMs?\b|\bpre-?training\b|오픈\s?AI|앤트로픽|딥마인드|AI\s?모델|초지능|오픈\s?웨이트/i;
/** The AI-industry test (a `{ test }` so Siri is matched in its own spelling only, as in APPLE_RE). */
export const AI_INDUSTRY_RE = Object.freeze({ test: (text) => AI_INDUSTRY_WORDS.test(String(text || '')) || /\bSiri\b/.test(String(text || '')) });

/** The feed words of the whole set (one wire-by-subject query). */
// Nvidia is asked by the chips query already.
export const AI_LEADER_QUERY = AI_LEADERS.filter((row) => row.query).map((row) => row.query).join(' OR ');

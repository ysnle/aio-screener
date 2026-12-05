// The AI panel's suggestion chips (DESIGN §4 AI 패널): three questions per screen, built from what that screen shows — the
// open company, the open theme, the day's market — instead of four fixed phrases. Each template names the answer shape the
// question frame gives it (src/domain/ai/answer-shapes.js), so a chip always routes to a layout;
// scripts/lib/ai-chat-shape-eval.mjs fills every template with sample subjects and checks the frame agrees. Pure.

/** route → [template, shape]. `{name}`: the open company (a KRX name, else the symbol); `{theme}`: the open theme's name. */
export const SCREEN_QUESTIONS = Object.freeze({
  home: [['오늘 시장 어땠어?', 'market-day'], ['요즘 돈이 어디로 가?', 'rotation'], ['이번 주 뭘 봐야 해?', 'schedule']],
  briefing: [['어제 시장 왜 움직였어?', 'market-day'], ['요즘 뜨는 테마 뭐야?', 'theme'], ['다음 주 시장 일정 알려줘', 'schedule']],
  signal: [['오늘 시장 어땠어?', 'market-day'], ['S&P 500 전망은?', 'outlook'], ['이번 주 뭘 봐야 해?', 'schedule']],
  breadth: [['오늘 시장 어땠어?', 'market-day'], ['S&P 500 전망은?', 'outlook'], ['요즘 돈이 어디로 가?', 'rotation']],
  sentiment: [['오늘 시장 어땠어?', 'market-day'], ['S&P 500 전망은?', 'outlook'], ['이번 주 뭘 봐야 해?', 'schedule']],
  macro: [['미국 10년물 금리 어때?', 'macro-fx'], ['CPI 발표 언제야?', 'macro-fx'], ['금리 오르면 어떻게 돼?', 'macro-fx']],
  fxbond: [['미국 10년물 금리 어때?', 'macro-fx'], ['원달러 환율 어때?', 'macro-fx'], ['유가 요즘 어때?', 'instrument']],
  themes: [['요즘 돈이 어디로 가?', 'rotation'], ['요즘 뜨는 테마 뭐야?', 'theme'], ['한국 반도체 섹터 어때?', 'theme']],
  'theme-detail': [['{theme} 테마 요즘 어때?', 'theme'], ['{theme} 요즘 왜 움직여?', 'theme'], ['{theme} 섹터 내년 전망은?', 'theme']],
  ticker: [['{name} 실적 어땠어?', 'earnings-reaction'], ['{name} 요즘 어때?', 'company-analysis'], ['{name} 앞으로 어떻게 될까?', 'outlook']],
  // 재무 공시 answers its three verdicts on the face; the chips ask what they mean, not a figure already printed.
  fundamental: [['{name} 실적 어땠어?', 'earnings-reaction'], ['{name} 재무 튼튼한 편이야?', 'company-analysis'], ['{name} 지금 비싼 거야?', 'company-analysis']],
  technical: [['{name} 차트 지지선은?', 'technical'], ['{name} 50일 이동평균선 대비 위치는?', 'technical'], ['{name} 앞으로 어떻게 될까?', 'outlook']],
  screener: [['백분위가 뭐야?', 'education'], ['이익 대비 주가가 낮고 이익을 잘 내는 종목 찾아줘', 'screening'], ['배당수익률 3% 이상인 종목 골라줘', 'screening']],
  // A company that reported within 종목 머리's 14 days: the questions its report raises (stock-report-tie.js REPORT_HEAD_DAYS).
  // 'good-down': the numbers beat and the price fell (stock-report-tie.js resultGap).
  'ticker-good-down': [['{name} 실적 좋았는데 왜 떨어졌어?', 'earnings-reaction'], ['{name} 지금 비싼 거야?', 'company-analysis'], ['{name} 앞으로 어떻게 될까?', 'outlook']],
  'ticker-reported': [['{name} 실적 어땠어?', 'earnings-reaction'], ['{name} 지금 비싼 거야?', 'company-analysis'], ['{name} 앞으로 어떻게 될까?', 'outlook']],
  portfolio: [['내 포트폴리오 어때?', 'portfolio-action'], ['보유 종목 실적 언제야?', 'holdings'], ['관심 종목 오늘 어땠어?', 'holdings']],
  // A book whose day move is on the screen (오늘 변화).
  'portfolio-day': [['오늘 내 종목 왜 움직였어?', 'holdings'], ['내 포트폴리오 비중 괜찮아?', 'portfolio-action'], ['보유 종목 실적 언제야?', 'holdings']],
  'market-news': [['오늘 시장 어땠어?', 'market-day'], ['요즘 돈이 어디로 가?', 'rotation'], ['이번 주 뭘 봐야 해?', 'schedule']],
  principles: [['PER이 뭐야?', 'education'], ['RSI가 뭐야?', 'education'], ['금리 오르면 어떻게 돼?', 'macro-fx']],
  atlas: [['요즘 돈이 어디로 가?', 'rotation'], ['반도체 섹터 내년 전망은?', 'theme'], ['엔비디아 앞으로 어떻게 될까?', 'outlook']]
});

/**
 * The filled questions of `route` (a template whose subject is unknown falls back to 오늘's). `state`: what the screen
 * shows now ('good-down', 'reported' on 종목; 'day' on 포트폴리오; a string or a list) picks the first `route-state` row there is.
 */
export function screenQuestions(route, { name = '', theme = '', state = [] } = {}) {
  const variant = [].concat(state || []).map((s) => SCREEN_QUESTIONS[`${route}-${s}`]).find(Boolean);
  const rows = variant || SCREEN_QUESTIONS[route];
  if (!rows) return [];
  const missing = rows.some(([text]) => (text.includes('{name}') && !name) || (text.includes('{theme}') && !theme));
  return (missing ? SCREEN_QUESTIONS.home : rows).map(([text]) => text.replace('{name}', name).replace('{theme}', theme));
}

/** The subject names a screen shows, read from the page's globals: the open company and the open theme. */
export function screenSubjects(root) {
  const sym = String(root?._currentTickerId || root?._aioLastOpenedSymbol || '').toUpperCase();
  const kr = /\.K[SQ]$/.test(sym) ? root?.KR_STOCK_DB?.[sym.slice(0, 6)]?.name : null;
  // A US company goes by its symbol: the question frame reads every listed symbol, not every Korean nickname ("마벨").
  const name = sym ? kr || sym : '';
  const themeId = root?._currentThemeId || null;
  const theme = themeId ? (Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : []).find((row) => row?.id === themeId) : null;
  return { name, theme: theme ? theme.nameKr || theme.label || theme.id : '', state: screenState(root?.document) };
}

// The screen's own state as its renderers mark it: 종목 머리's report read (ticker-context.js data-report-read) and
// 포트폴리오's 오늘 변화 block when it is drawn.
function screenState(doc) {
  const report = doc?.querySelector?.('#page-ticker .ticker-context[data-report-read]')?.dataset?.reportRead || '';
  const day = doc?.getElementById?.('pf-day');
  return [report, day && !day.hidden && day.childElementCount ? 'day' : ''].filter(Boolean);
}

// A monthly sales print (TSMC's "November revenue rises 25%", "11월 매출") is a monthly revenue figure, not a results
// report: headline-event.js gives it no results kind, and on 뉴스 it stays on its feed's topic instead of 실적
// (stories.js newsTopicOf). Its own module, since stories.js is on the boot path and headline-event.js is not.
const MONTH_NAMES = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec';
const MONTHLY_SALES_EN = new RegExp(`\\b(?:monthly|(?:${MONTH_NAMES})\\.?) (?:revenue|sales)\\b|\\b(?:revenue|sales) (?:for|in) (?:${MONTH_NAMES})\\b`, 'i');
const MONTHLY_SALES_KO = /(?:\d{1,2}월|월간?|월별)\s?매출/;

export const isMonthlySalesHeadline = (text) => MONTHLY_SALES_EN.test(String(text || '')) || MONTHLY_SALES_KO.test(String(text || ''));

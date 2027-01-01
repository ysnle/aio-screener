import type { CatalystItem } from '@aio/contracts';

const NOISE_HEADLINE_PATTERNS: readonly RegExp[] = [
  /같은\s*PER/i,
  /만약\s*.+\s*주가/,
  /거래될\s*경우/,
  /if\s+.+\s+traded\s+at/i,
  /what\s+if\s+.+\s+(?:stock|traded|hit|reached)/i,
  /this\s+is\s+how\s+much\s+.+\s+would\s+be\s+worth/i,
  /\bbetter\s+buy\b/i,
  /\btop\s+\d+\s+stocks?\b/i,
  /\bbest\s+\d*\s*stocks?\s+to\s+buy\b/i,
  /\b\d+\s+stocks?\s+to\s+(?:buy|sell|watch|avoid)\b/i,
  /members\s+of\s+congress/i,
  /congress\s+(?:bought|sold|is\s+buying|is\s+selling|trading)/i,
  /millionaire[\s-]?maker/i,
  /motley\s+fool/i,
  /\bshould\s+you\s+buy\b/i,
  /\bforget\s+[A-Z]{1,5}\b.*buy/i,
  /\bhere'?s\s+how\s+much\s+you(?:'d|\s+would)\s+have/i,
  /만약\s*\d+년\s*전/,
  /지금\s*사야\s*할\s*(?:주식|종목)\s*\d+/i,
  /의원(?:들)?이\s*(?:사들인|보유한|매수한)/,
  /백만장자/,
  /더\s*나은\s*매수/,
];

const NOISE_SOURCE_PATTERNS: readonly RegExp[] = [
  /\bmotley\s+fool\b/i,
  /\binvestorplace\b/i,
  /\binsider\s+monkey\b/i,
  /\bzacks\s+rank\b/i,
  /\btipranks\b/i,
];

const PRIMARY_SOURCE_PATTERNS: readonly RegExp[] = [
  /\breuters\b/i,
  /\bbloomberg\b/i,
  /\bwsj\b/i,
  /\bwall\s+street\s+journal\b/i,
  /\bfinancial\s+times\b/i,
  /\bassociated\s+press\b/i,
  /\bap\s+news\b/i,
  /\bcnbc\b/i,
  /\bsec\b/i,
  /\bedgar\b/i,
  /\bfederal\s+reserve\b/i,
  /\btreasury\b/i,
  /\bbls\b/i,
  /\bbea\b/i,
  /연합뉴스/,
  /\byonhap\b/i,
  /\bdart\b/i,
  /한국은행/,
];

export type SourceQualityTier = 'primary' | 'secondary' | 'noise';

/**
 * Deterministic SEO / clickbait / hypothetical comparison spam filter.
 * Rejects headlines such as "같은 PER", "만약 ... 주가", "if ... traded at",
 * "better buy", "top 5 stocks", "members of congress", "millionaire-maker",
 * and Motley Fool comparison spam so `topCatalysts` only surfaces material events.
 */
export function isLowQualityNoiseHeadline(
  headline: string,
  source?: string | null,
): boolean {
  const normalized = headline.trim();
  if (normalized.length === 0) return true;
  if (NOISE_HEADLINE_PATTERNS.some((re) => re.test(normalized))) {
    return true;
  }
  if (source && NOISE_SOURCE_PATTERNS.some((re) => re.test(source))) {
    return true;
  }
  return false;
}

/** Classifies a news source + headline pair into primary wire/official, reputable secondary, or noise. */
export function classifySourceTier(
  headline: string,
  source?: string | null,
  explicitTier?: number | null,
): SourceQualityTier {
  if (isLowQualityNoiseHeadline(headline, source)) return 'noise';
  if (explicitTier === 1) return 'primary';
  if (source && PRIMARY_SOURCE_PATTERNS.some((re) => re.test(source))) return 'primary';
  return 'secondary';
}

function normalizeHeadlineKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, 80);
}

/** Reorders inverted machine-translated wire headlines ("A하고 있다. B으로") into natural Korean. */
export function polishTranslatedHeadline(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  const inverted = s.match(/^(.+?)\.\s+([^.]+?(?:으로|로|에|에서|따라|가운데|속))$/);
  if (inverted) {
    return `${inverted[2]!.trim()} ${inverted[1]!.trim()}.`;
  }
  return s;
}

/** Removes noise and near-duplicate catalyst headlines, preserving highest-rank items and re-numbering ranks. */
export function filterAndDedupeCatalysts(
  items: readonly CatalystItem[],
  limit = 20,
): CatalystItem[] {
  const seen = new Set<string>();
  const kept: CatalystItem[] = [];

  for (const item of items) {
    if (isLowQualityNoiseHeadline(item.headline, item.source)) continue;
    const key = normalizeHeadlineKey(item.headline);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push({ ...item, headline: polishTranslatedHeadline(item.headline) });
    if (kept.length >= limit) break;
  }

  return kept.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

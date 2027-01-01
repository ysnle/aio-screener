import { describe, expect, it } from 'vitest';
import { lookupGlossaryTerm, type GlossaryEntry } from './glossary-lookup';

const SAMPLE_LIBRARY_GLOSSARY: readonly GlossaryEntry[] = [
  {
    term: '하이일드 스프레드 (HY OAS)',
    category: '신용·채권',
    definition: '투기등급 회사채와 미국 국채 간 금리 차이입니다. 400bp를 넘기면 자금 경색 경계 구간으로 해석합니다.',
    example: '2020년 3월 코로나 충격 당시 1,000bp를 돌파했습니다.',
    aliases: ['HY OAS', '하이일드', '정크본드 스프레드'],
  },
  {
    term: 'PCE',
    category: '거시·물가',
    definition: '미국 개인소비지출 물가지수입니다.',
    aliases: ['개인소비지출'],
  },
];

describe('lookupGlossaryTerm', () => {
  it('resolves short financial abbreviations and Korean terms from built-in glossary without library loaded', () => {
    const ftd = lookupGlossaryTerm('FTD');
    expect(ftd?.term).toContain('FTD');
    expect(ftd?.summary).toContain('거래량');

    const vix = lookupGlossaryTerm('(VIX)');
    expect(vix?.term).toContain('VIX');

    const reverseDcf = lookupGlossaryTerm('역DCF');
    expect(reverseDcf?.term).toContain('역 DCF');

    const breadth = lookupGlossaryTerm('시장 폭');
    expect(breadth?.term).toContain('시장 폭');
  });

  it('prefers loaded library glossary entries when present and strips outer punctuation', () => {
    const hit = lookupGlossaryTerm('“정크본드 스프레드.”', SAMPLE_LIBRARY_GLOSSARY);
    expect(hit).not.toBeNull();
    expect(hit?.term).toBe('하이일드 스프레드 (HY OAS)');
    expect(hit?.category).toBe('신용·채권');
    expect(hit?.example).toContain('2020년');
  });

  it('rejects single characters, long sentences, and unrelated prose', () => {
    expect(lookupGlossaryTerm('A')).toBeNull();
    expect(lookupGlossaryTerm('오늘은 미국 증시가 소폭 하락하며 마감했습니다.')).toBeNull();
    expect(lookupGlossaryTerm('무관한단어')).toBeNull();
  });
});

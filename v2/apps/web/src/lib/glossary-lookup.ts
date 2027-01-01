import type { LibrarySnapshot } from '@aio/contracts';
import { TERM_GLOSSARY_KO } from '@/components/TermTip';

export type GlossaryEntry = LibrarySnapshot['glossary'][number];

export interface QuickGlossaryHit {
  readonly term: string;
  readonly category?: string;
  readonly summary: string;
  readonly example?: string;
}

const OUTER_NOISE_RE = /^[\s"'`“”‘’()[\]{},.:;!?·—–\-/]+|[\s"'`“”‘’()[\]{},.:;!?·—–\-/]+$/g;
const COMPACT_STRIP_RE = /[\s\-·./()]+/g;

function normalizeKey(input: string): string {
  return input.replace(OUTER_NOISE_RE, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function compactKey(input: string): string {
  return normalizeKey(input).replace(COMPACT_STRIP_RE, '');
}

function termCandidates(label: string, aliases: readonly string[] = []): string[] {
  const out: string[] = [label, ...aliases];
  const paren = /^(.+?)\s*\(([^()]+)\)$/.exec(label.trim());
  if (paren) {
    if (paren[1]) out.push(paren[1]);
    if (paren[2]) out.push(paren[2]);
  }
  return out;
}

function matchesCandidate(norm: string, compact: string, candidate: string): boolean {
  const cNorm = normalizeKey(candidate);
  if (!cNorm) return false;
  if (cNorm === norm) return true;
  const cCompact = compactKey(candidate);
  return cCompact.length >= 2 && cCompact === compact;
}

function firstSentence(text: string): string {
  const clean = text.trim();
  if (clean.length <= 150) return clean;
  const slice = clean.slice(0, 175);
  const idx = Math.max(
    slice.indexOf('. ', 45),
    slice.indexOf('다. ', 40) >= 0 ? slice.indexOf('다. ', 40) + 1 : -1,
  );
  if (idx >= 40 && idx < clean.length - 8) {
    return clean.slice(0, idx + 1).trim();
  }
  return `${clean.slice(0, 145).trim()}…`;
}

/**
 * Resolves a highlighted financial term or abbreviation into a plain-Korean definition.
 * Checks loaded library glossary first, then always falls back to built-in core terms.
 */
export function lookupGlossaryTerm(
  rawText: string,
  libraryGlossary?: readonly GlossaryEntry[] | null,
): QuickGlossaryHit | null {
  const norm = normalizeKey(rawText);
  if (norm.length < 2 || norm.length > 48) return null;
  const compact = compactKey(rawText);
  if (compact.length < 2) return null;

  if (libraryGlossary && libraryGlossary.length > 0) {
    for (const entry of libraryGlossary) {
      for (const cand of termCandidates(entry.term, entry.aliases)) {
        if (matchesCandidate(norm, compact, cand)) {
          return {
            term: entry.term,
            category: entry.category,
            summary: firstSentence(entry.definition),
            example: entry.example,
          };
        }
      }
    }
  }

  for (const entry of Object.values(TERM_GLOSSARY_KO)) {
    for (const cand of termCandidates(entry.title, entry.aliases)) {
      if (matchesCandidate(norm, compact, cand)) {
        return {
          term: entry.title,
          summary: entry.summary,
        };
      }
    }
  }

  return null;
}

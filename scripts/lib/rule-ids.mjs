// One parser for the R ledger, shared by ci-ledger-integrity-check and ci-record-fix-check.
// Since the v59.48 class restructure every rule in RULES.md is a `## R<n>.` heading. The parser still reads the two older
// shapes (`### R<n>.`, inline `**R<n> —` bodies) so a ledger from an older commit (git 46bad2f6) counts the same.
export function ruleIdOccurrences(text) {
  const source = String(text);
  const headings = [...source.matchAll(/^#{2,3} R(\d+)(-[A-Z0-9]+)?\./gm)].filter((match) => !match[2]).map((match) => Number(match[1]));
  const inline = [...source.matchAll(/^\*\*R(\d+) —/gm)].map((match) => Number(match[1]));
  // A rule whose body was removed (a gate asserts it, or its subject left the code) keeps its number on a
  // `본문 삭제 번호(<reason>): R1, R2` line, so the number still counts as defined and cannot be reused.
  const removed = [...source.matchAll(/^본문 삭제 번호\([^)\n]+\): (R\d+(?:, R\d+)*)$/gm)].flatMap((match) => match[1].split(', ').map((id) => Number(id.slice(1))));
  return [...headings, ...inline, ...removed];
}

export function definedRuleIds(text) {
  return new Set(ruleIdOccurrences(text));
}

// CI hashes and Pages stages the same closed set of snapshot payloads.
export const isSnapshotMember = name =>
  /^(?:brief|news-archive|history|screener-core|screener-prev|screener-lookup|themes|library|(?:stocks|masters)\/[\w.^-]+)\.json$/.test(name);

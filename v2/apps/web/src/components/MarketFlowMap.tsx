import { Link } from 'react-router-dom';
import { ArrowRight, GitCommitHorizontal } from 'lucide-react';
import type { MarketFlowMap as MarketFlowMapData } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface MarketFlowMapProps {
  readonly flowMap: MarketFlowMapData | undefined;
  readonly onAskAi?: () => void;
}

function formatFlowHeadline(raw: string): string {
  // Normalize pre-fix snapshot headlines (duplicate '국면' or spliced 20D cross-asset prose).
  const dedup = raw.replace(/\s*국면'\s*국면입니다\.?$/, "' 국면입니다.");
  const legacy = dedup.match(/^(.+?)\s*—\s*(?:한국장은\s+(.+?)로 반응 중이며,\s*)?(.+?)입니다\.?$/);
  if (legacy) {
    const [, usPart, krPart, crossPart] = legacy;
    const crossClean = crossPart!.replace(/\s*국면$/, '').trim();
    return `${usPart!.trim()}${krPart ? ` · 한국장 ${krPart.trim()}` : ''} · 20일 거시 흐름은 '${crossClean}' 국면입니다.`;
  }
  return dedup;
}

export function MarketFlowMap({ flowMap, onAskAi }: MarketFlowMapProps) {
  if (!flowMap || flowMap.nodes.length === 0) return null;

  return (
    <section className="aio-card space-y-3.5 p-4 sm:p-5" aria-label="글로벌 시장 흐름 연쇄 지도" data-public-analysis="">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <GitCommitHorizontal className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[15.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              미국장 마감부터 한국 시장까지
            </h3>
            <span className="tabular rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
              미국 {flowMap.usSession.slice(5)} 종가
              {flowMap.krLiveAsOf
                ? ` → 한국 ${flowMap.krLiveAsOf.slice(5)} 참고`
                : flowMap.krSession
                  ? ` → 한국 ${flowMap.krSession.slice(5)} 종가`
                  : ''}
            </span>
          </div>
          <p className="m-0 max-w-[96ch] text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {formatFlowHeadline(flowMap.headline)}
          </p>
        </div>

        {onAskAi ? (
          <button
            type="button"
            onClick={onAskAi}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            AI로 흐름 살펴보기
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {flowMap.nodes.map((node) => (
          <article
            key={node.id}
            className="flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-mono text-[11px] font-bold text-[var(--accent)]">
                    {node.step}
                  </span>
                  <span className="text-[13px] font-bold text-[var(--text-primary)]">{node.title}</span>
                </div>
                <StatusBadge tone={node.tone} className="px-1.5 py-0 text-[10px]">
                  {node.badge}
                </StatusBadge>
              </div>

              <div className="text-[12.5px] font-semibold leading-snug text-[var(--text-primary)]">
                {node.headline}
              </div>

              <ul className="m-0 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-[var(--text-secondary)] tabular">
                {node.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-2">
              <Link
                to={node.linkTo}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent)] no-underline hover:underline"
              >
                {node.linkLabel}
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

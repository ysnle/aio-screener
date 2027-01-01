import { useMemo } from 'react';
import type { DailyBrief, MarketCode, ThemesSnapshot } from '@aio/contracts';
import { Sp500Treemap } from '@/components/charts/Sp500Treemap';
import { AiSupplyChainDashboard } from '@/components/AiSupplyChainDashboard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { ThemeExplorerSection } from '@/components/ThemeExplorerSection';

export type ThemeSubTab = 'map' | 'ai-chain' | 'korea';

interface MarketThemesTabProps {
  readonly themeHorizon: '5d' | '20d';
  readonly setThemeHorizon: (value: '5d' | '20d') => void;
  readonly brief: DailyBrief | null;
  readonly themes: ThemesSnapshot;
  readonly themeSub: ThemeSubTab;
  readonly onSelectThemeSub: (sub: ThemeSubTab) => void;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function MarketThemesTab({
  themeHorizon,
  setThemeHorizon,
  brief,
  themes,
  themeSub,
  onSelectThemeSub,
  onAskAi,
}: MarketThemesTabProps) {
  const themeMarket: MarketCode = themeSub === 'korea' ? 'KR' : 'US';

  const selectedThemes = useMemo(
    () => (themeMarket === 'US' ? themes.usThemes : themes.krThemes),
    [themeMarket, themes],
  );

  const sectorVisibility = useMemo(() => {
    const sectors = themes.sectors ?? [];
    if (sectors.length === 0) return { showFwdPe: false, hiddenCols: [] as string[] };
    const fwdPePresent = sectors.filter((s) => s.fwdPe !== null && s.coveragePct >= 50).length;
    const showFwdPe = fwdPePresent / sectors.length >= 0.5;
    const hiddenCols: string[] = [];
    if (!showFwdPe) hiddenCols.push('선행 P/E(커버리지 50% 미만)');
    return { showFwdPe, hiddenCols };
  }, [themes.sectors]);

  const reading = themeMarket === 'US' ? brief?.screenReadings?.themes : brief?.screenReadings?.korea;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex max-w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
          {(
            [
              ['map', 'S&P 500 MAP · 미국 테마'],
              ['ai-chain', 'AI 공급망 대시보드'],
              ['korea', '한국 테마'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={themeSub === id}
              onClick={() => onSelectThemeSub(id)}
              className={`cursor-pointer border-0 px-3 py-1.5 text-[12px] font-semibold ${
                themeSub === id
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <span className="sm:hidden">{id === 'map' ? '미국 테마' : id === 'ai-chain' ? 'AI 공급망' : '한국 테마'}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        {themeSub !== 'ai-chain' ? (
          <div className="flex items-center gap-2">
            <span className="hidden text-[11.5px] font-medium text-[var(--text-muted)] sm:inline">테마 수익률</span>
            <div role="group" aria-label="테마 수익률 기간" className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {([['5d', '5일'], ['20d', '1개월']] as const).map(([h, label]) => (
                <button
                  key={h}
                  type="button"
                  aria-pressed={themeHorizon === h}
                  onClick={() => setThemeHorizon(h)}
                  className={`cursor-pointer border-0 px-3 py-1.5 text-[12px] font-medium ${
                    themeHorizon === h
                      ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'bg-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {themeSub === 'ai-chain' ? (
        <AiSupplyChainDashboard
          data={themes.aiSupplyChainDashboard}
          onAskAi={onAskAi ? (p) => onAskAi('ai-chain', p) : undefined}
        />
      ) : (
        <>
          {/* Verified AI Themes / Korea Reading */}
          {reading?.status === 'verified' ? (
            <SectionReadingCard
              title={themeMarket === 'US' ? '미국 테마 · 섹터 순환 AI 해석' : '한국 시장 · 테마 연동 AI 해석'}
              paragraphs={reading.text.split(/\n+/).filter(Boolean)}
              onAskAi={
                onAskAi
                  ? () =>
                      onAskAi(
                        themeMarket === 'US' ? 'themes' : 'korea',
                        themeMarket === 'US'
                          ? '현재 강한 미국 테마·섹터의 지속성과 약한 테마의 반등 조건을 비교해 줘'
                          : '미국 반도체·금리 흐름이 한국 테마와 수급에 어떻게 이어지는지 해석해 줘',
                      )
                  : undefined
              }
            />
          ) : null}

          {/* Full 503-stock Squarified S&P 500 Market Map */}
          {themeSub === 'map' && themes.sp500Map && themes.sp500Map.length > 0 ? (
            <Sp500Treemap items={themes.sp500Map} asOf={themes.asOf} />
          ) : null}

          {/* Interactive Theme Explorer + Member Drill-down + Expandable 11 Sectors */}
          <ThemeExplorerSection
            themeMarket={themeMarket}
            themeHorizon={themeHorizon}
            themes={selectedThemes}
            sectors={themes.sectors}
            showFwdPe={sectorVisibility.showFwdPe}
            hiddenCols={sectorVisibility.hiddenCols}
            breakoutRadar={themes.breakoutRadar}
          />
        </>
      )}
    </div>
  );
}

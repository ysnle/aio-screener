import { directionClass, formatSignedPct } from '@/lib/format';

export interface DivergingBarItem {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly subLabel?: string;
  readonly onClick?: () => void;
}

interface DivergingBarChartProps {
  readonly items: readonly DivergingBarItem[];
  readonly unit?: '%' | '%p';
  readonly emptyText?: string;
}

export function DivergingBarChart({ items, unit = '%', emptyText = '표시할 항목이 없습니다.' }: DivergingBarChartProps) {
  const validItems = items.filter((item) => Number.isFinite(item.value));
  if (validItems.length === 0) {
    return (
      <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-6 text-center text-[12px] text-[var(--text-secondary)]">
        {emptyText}
      </div>
    );
  }

  const maxAbs = Math.max(0.5, ...validItems.map((item) => Math.abs(item.value)));

  return (
    <div className="flex flex-col gap-2">
      {validItems.map((item) => {
        const pctWidth = item.value === 0 ? 0 : Math.min(100, (Math.abs(item.value) / maxAbs) * 100);
        const positive = item.value >= 0;
        const barColor = item.value > 0 ? 'var(--dir-up)' : item.value < 0 ? 'var(--dir-down)' : 'var(--dir-flat)';
        const safeVal = Math.abs(item.value) < 1e-9 ? 0 : item.value;
        const formatted = unit === '%' ? formatSignedPct(safeVal, 2) : `${safeVal > 0 ? '+' : ''}${safeVal.toFixed(2)}${unit}`;

        const content = (
          <>
            <div className="min-w-0 pr-2 text-left">
              <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{item.label}</div>
              {item.subLabel ? <div className="truncate text-[11px] text-[var(--text-muted)]">{item.subLabel}</div> : null}
            </div>
            <div className="relative flex h-6 items-center">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--border-strong)]" aria-hidden="true" />
              <div className="flex w-1/2 justify-end pr-0.5">
                {!positive ? (
                  <div
                    className="h-3.5 rounded-l-[3px] transition-all"
                    style={{ width: `${pctWidth}%`, backgroundColor: barColor, opacity: 0.85 }}
                  />
                ) : null}
              </div>
              <div className="flex w-1/2 justify-start pl-0.5">
                {positive ? (
                  <div
                    className="h-3.5 rounded-r-[3px] transition-all"
                    style={{ width: `${pctWidth}%`, backgroundColor: barColor, opacity: 0.85 }}
                  />
                ) : null}
              </div>
            </div>
            <div className={`tabular pl-2 text-right text-[12px] font-semibold ${directionClass(item.value)}`}>
              {formatted}
            </div>
          </>
        );

        if (item.onClick) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="grid w-full cursor-pointer grid-cols-[minmax(108px,0.9fr)_minmax(0,1.75fr)_72px] items-center rounded-[var(--radius-tag)] border-0 bg-transparent px-1.5 py-1 hover:bg-[var(--bg-subtle)]"
            >
              {content}
            </button>
          );
        }

        return (
          <div
            key={item.id}
            className="grid w-full grid-cols-[minmax(108px,0.9fr)_minmax(0,1.75fr)_72px] items-center px-1.5 py-1"
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}

import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { SCREENER_FIELDS, type EditableRangeRule } from '@/lib/screener-presets';

interface ScreenerFilterBuilderDrawerProps {
  readonly rules: readonly EditableRangeRule[];
  readonly nullPolicy: 'unknown' | 'reject';
  readonly onChangeNullPolicy: (policy: 'unknown' | 'reject') => void;
  readonly onChangeRules: Dispatch<SetStateAction<EditableRangeRule[]>>;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

export function ScreenerFilterBuilderDrawer({
  rules,
  nullPolicy,
  onChangeNullPolicy,
  onChangeRules,
  onSave,
  onClose,
}: ScreenerFilterBuilderDrawerProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div
        className="absolute inset-0 z-10 bg-black/10"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="aio-scroll absolute bottom-0 left-0 top-0 z-20 flex w-[328px] max-w-[92vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]"
        aria-label="조건 빌더"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
          <h2 className="m-0 text-[14px] font-bold text-[var(--text-primary)]">조건 빌더</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSave}
              className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
            >
              저장
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="조건 빌더 닫기"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px]">
            <span className="font-medium text-[var(--text-secondary)]">결측값 처리 정책</span>
            <select
              value={nullPolicy}
              onChange={(e) => onChangeNullPolicy(e.target.value === 'reject' ? 'reject' : 'unknown')}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[12px]"
            >
              <option value="unknown">자료부족 유지</option>
              <option value="reject">제외 처리</option>
            </select>
          </div>

          {rules.map((rule, idx) => (
            <div key={rule.id} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <select
                  value={rule.field}
                  onChange={(e) => {
                    const field = e.target.value;
                    onChangeRules((prev) => prev.map((r, i) => (i === idx ? { ...r, field } : r)));
                  }}
                  className="flex-1 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[12px] font-medium"
                >
                  {SCREENER_FIELDS.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onChangeRules((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="조건 삭제"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                  최소값
                  <input
                    type="number"
                    step="any"
                    value={rule.min ?? ''}
                    placeholder="제한 없음"
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      const parsed = v === '' ? null : Number(v);
                      onChangeRules((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, min: parsed !== null && Number.isFinite(parsed) ? parsed : null } : r,
                        ),
                      );
                    }}
                    className="tabular h-7 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                  최대값
                  <input
                    type="number"
                    step="any"
                    value={rule.max ?? ''}
                    placeholder="제한 없음"
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      const parsed = v === '' ? null : Number(v);
                      onChangeRules((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, max: parsed !== null && Number.isFinite(parsed) ? parsed : null } : r,
                        ),
                      );
                    }}
                    className="tabular h-7 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)]"
                  />
                </label>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              onChangeRules((prev) => [
                ...prev,
                { id: `r-${Date.now()}`, field: 'opMargin', min: 15, max: null },
              ])
            }
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-[var(--border-strong)] bg-transparent px-3 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" />
            조건 추가
          </button>
        </div>
      </aside>
    </>
  );
}

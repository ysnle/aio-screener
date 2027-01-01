import { useEffect, useMemo, useState } from 'react';
import type { CurrencyCode, ScreenerStockRow, TradeReason, TradeRecord } from '@aio/contracts';
import { inferListingCurrency, kstWallClock, normalizeTrade } from '@aio/domain';
import { formatPrice, TRADE_REASON_KO } from '@/lib/format';

const TRADE_ERROR_KO: Readonly<Record<string, string>> = {
  symbol: '올바른 종목 티커를 입력해 주세요.',
  date: '올바른 거래일을 선택해 주세요.',
  side: '매수 또는 매도를 선택해 주세요.',
  qty: '수량은 0보다 큰 숫자여야 합니다.',
  qty_small: '수량이 최소 입력 기준보다 작습니다.',
  price: '단가는 0보다 큰 숫자여야 합니다.',
  fee: '수수료는 0 이상의 숫자여야 합니다.',
  currency: '통화(USD/KRW)를 확인해 주세요.',
  currency_unrecognized: '지원하지 않는 통화입니다.',
  currency_required: '통화를 선택해 주세요.',
};

interface TradeEntryModalProps {
  readonly open: boolean;
  readonly onDiscard: () => void;
  readonly storeTrades: readonly TradeRecord[];
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly allRows: readonly ScreenerStockRow[];
  readonly onAddTrade: (trade: TradeRecord) => void;
  readonly onClose: () => void;
  readonly initialSymbol?: string;
  readonly initialPrice?: number | null;
  readonly initialCurrency?: CurrencyCode;
}

export function TradeEntryModal({
  open,
  onDiscard,
  storeTrades,
  rowsBySymbol,
  allRows,
  onAddTrade,
  onClose,
  initialSymbol,
  initialPrice,
  initialCurrency,
}: TradeEntryModalProps) {
  const [symbol, setSymbol] = useState(() => initialSymbol?.trim().toUpperCase() ?? '');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [tradeCurrency, setTradeCurrency] = useState<CurrencyCode>(() => {
    if (initialCurrency) return initialCurrency;
    const inferred = initialSymbol ? inferListingCurrency(initialSymbol.trim().toUpperCase()) : null;
    return inferred === 'KRW' ? 'KRW' : 'USD';
  });
  const [tradeCurrencyManual, setTradeCurrencyManual] = useState(false);
  const [date, setDate] = useState<string>(() => kstWallClock(Date.now()).date);
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState(() =>
    typeof initialPrice === 'number' && Number.isFinite(initialPrice) && initialPrice > 0 ? String(initialPrice) : '',
  );
  const [fee, setFee] = useState('0');
  const [reason, setReason] = useState<TradeReason>('trend');
  const [stopPrice, setStopPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [symbolSuggestOpen, setSymbolSuggestOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const tradeSymbolSuggestions = useMemo(() => {
    const q = symbol.trim().toLowerCase();
    if (!q) return [];
    return allRows
      .filter((r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aExact = a.symbol.toLowerCase() === q ? 0 : a.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        const bExact = b.symbol.toLowerCase() === q ? 0 : b.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        return aExact - bExact;
      })
      .slice(0, 6);
  }, [allRows, symbol]);

  const matchedTradeStock = rowsBySymbol.get(symbol.trim().toUpperCase()) ?? null;
  // Rows from Japan and Taiwan already carry USD-converted closes.
  const quoteCurrency = matchedTradeStock?.market === 'KR' ? 'KRW' : 'USD';
  const clearAmounts = () => {
    setPrice('');
    setFee('0');
    setStopPrice('');
    setTargetPrice('');
    setFormError(null);
  };
  const changeSymbol = (next: string) => {
    if (next.trim().toUpperCase() !== symbol.trim().toUpperCase()) {
      clearAmounts();
      setQty('');
    }
    setSymbol(next);
  };
  const currencyPrefix = tradeCurrency === 'KRW' ? '₩' : '$';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const sym = symbol.trim().toUpperCase();
    if (date > kstWallClock(Date.now()).date) {
      setFormError('미래 날짜의 거래는 기록할 수 없습니다.');
      return;
    }
    const sameDayMaxSeq = storeTrades
      .filter((t) => t.symbol.toUpperCase() === sym && t.date === date)
      .reduce((max, t) => Math.max(max, typeof t.seq === 'number' ? t.seq : 0), 0);
    const res = normalizeTrade(
      {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date,
        seq: sameDayMaxSeq + 1,
        symbol: sym,
        side,
        qty,
        price,
        fee,
        currency: tradeCurrency,
        reason,
        stop: stopPrice.trim() ? stopPrice.trim() : null,
        target: targetPrice.trim() ? targetPrice.trim() : null,
        note,
      },
      { strictEntry: true },
    );
    if (!res.ok) {
      setFormError(TRADE_ERROR_KO[res.error] ?? `입력값을 확인해 주세요 (${res.error}).`);
      return;
    }
    onAddTrade(res.trade);
    onDiscard();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="거래 기록 추가"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[460px] space-y-3 overflow-y-auto overscroll-contain rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">거래 기록 추가</h2>
          <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(['USD', 'KRW'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => {
                  if (tradeCurrency !== curr) clearAmounts();
                  setTradeCurrency(curr);
                  setTradeCurrencyManual(true);
                }}
                className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  tradeCurrency === curr
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)]'
                }`}
              >
                {curr === 'USD' ? '$ USD' : '₩ KRW'}
              </button>
            ))}
          </div>
        </div>

        {formError ? (
          <div className="rounded-[var(--radius-tag)] bg-[var(--status-bad-bg)] px-3 py-2 text-[12px] text-[var(--status-bad)]">
            {formError}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5 text-[12px]">
          <label className="relative flex flex-col gap-1">
            종목 티커·이름
            <input
              required
              autoFocus={!initialSymbol}
              value={symbol}
              onFocus={() => setSymbolSuggestOpen(true)}
              onBlur={() => window.setTimeout(() => setSymbolSuggestOpen(false), 140)}
              onChange={(e) => {
                const next = e.target.value;
                changeSymbol(next);
                setSymbolSuggestOpen(true);
                if (!tradeCurrencyManual) {
                  const inferred = inferListingCurrency(next.trim().toUpperCase());
                  const row = rowsBySymbol.get(next.trim().toUpperCase());
                  if (row) setTradeCurrency(row.market === 'KR' ? 'KRW' : 'USD');
                  else if (inferred === 'KRW' || inferred === 'USD') setTradeCurrency(inferred);
                }
              }}
              placeholder="NVDA, 삼성전자, 005930.KS"
              className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
            />
            {symbolSuggestOpen && tradeSymbolSuggestions.length > 0 ? (
              <div className="aio-scroll absolute left-0 right-0 top-[62px] z-30 max-h-[200px] overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 shadow-[var(--shadow-popover)]">
                {tradeSymbolSuggestions.map((s) => (
                  <button
                    key={s.symbol}
                    type="button"
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      changeSymbol(s.symbol);
                      setTradeCurrency(s.market === 'KR' ? 'KRW' : 'USD');
                      setTradeCurrencyManual(false);
                      setSymbolSuggestOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="min-w-0 truncate">
                      <strong className="font-mono text-[var(--accent)]">{s.symbol}</strong>
                      {s.name && s.name !== s.symbol ? (
                        <span className="ml-1.5 text-[var(--text-secondary)]">{s.name}</span>
                      ) : null}
                    </span>
                    {s.price !== null ? (
                      <span className="tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                        {formatPrice(s.price, s.market)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </label>
          <label className="flex flex-col gap-1">
            매수 / 매도
            <select
              value={side}
              onChange={(e) => setSide(e.target.value === 'sell' ? 'sell' : 'buy')}
              className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
            >
              <option value="buy">매수</option>
              <option value="sell">매도</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            거래일
            <input
              type="date" max={kstWallClock(Date.now()).date}
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            사유
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as TradeReason)}
              className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
            >
              {Object.entries(TRADE_REASON_KO).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            수량
            <input
              type="number"
              required
              min={0}
              step="any"
              autoFocus={Boolean(initialSymbol)}
                value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="tabular h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex items-center justify-between gap-1">
              <span>단가 ({tradeCurrency})</span>
              {matchedTradeStock?.price != null && tradeCurrency === quoteCurrency ? (
                <button
                  type="button"
                  onClick={() => setPrice(String(matchedTradeStock.price))}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[10.5px] font-semibold text-[var(--accent)] hover:underline"
                >
                  종가 {formatPrice(matchedTradeStock.price, matchedTradeStock.market)} 적용
                </button>
              ) : null}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
                {currencyPrefix}
              </span>
              <input
                type="number"
                required
                min={0}
                step="any"
                aria-label="거래 단가"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
              />
            </div>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-[12px]">
          수수료 ({tradeCurrency})
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
              {currencyPrefix}
            </span>
            <input
              type="number"
              min={0}
              step="any"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
            />
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2.5 text-[12px]">
          <label className="flex flex-col gap-1">
            계획 손절 기준가 (선택)
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
                {currencyPrefix}
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={stopPrice}
                onChange={(e) => setStopPrice(e.target.value)}
                placeholder="미입력 가능"
                className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
              />
            </div>
          </label>
          <label className="flex flex-col gap-1">
            계획 목표 기준가 (선택)
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
                {currencyPrefix}
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="미입력 가능"
                className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
              />
            </div>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-[12px]">
          메모
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="진입·청산 근거 간략 메모"
            className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onDiscard}
            className="h-9 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[13px] hover:bg-[var(--bg-subtle)]"
          >
            취소
          </button>
          <button
            type="submit"
            className="h-9 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

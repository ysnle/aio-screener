import type { AiBudgetStatus } from '@aio/contracts';
import {
  AI_BACKSTOP_MAX_MICRO_USD,
  AI_MONTHLY_MAX_MICRO_USD,
  aiBudgetIsTarget,
  aiDailyBackstops,
  aiMonthlyBudgetMicroUsd,
  buildBudgetStatus,
  quotaInteger,
} from './budget';
import type { DurableObjectStateLike, WorkerEnv } from './env';
import { isPlainRecord, jsonResponse, nextUtcDayStartMs } from './http';

const BUDGET_SCHEMA = 2;
const QUOTA_COUNTERS_KEY = 'quota-counters';
const QUOTA_ROW_PREFIX = 'quota-row:';
const QUOTA_STATE_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
const MONTH_RETENTION_MS = 70 * 24 * 60 * 60 * 1000;
const AUTOMATION_DAY_PREFIX = 'auto:';
const AI_CLIENT_KEY_RE = /^[0-9a-f]{32}$/;
const DAY_KEY_RE = /^claude:(\d{4}-\d{2}-\d{2})$/;
const MONTH_KEY_RE = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const AI_CLIENT_LEDGER_MAX_ENTRIES = 2_000;
export const AI_PER_CLIENT_DAILY_CAP_DEFAULT = 150;
export const AI_PER_CLIENT_DAILY_CAP_MAX = 1_000;
export const AI_AUTOMATION_DAILY_CAP_DEFAULT = 1_500;
export const AI_DAILY_CAP_DEFAULT = 300;

interface QuotaReservationRow {
  createdAt: number;
  dayKey: string;
  monthKey: string;
  reservationMicroUsd: number;
  originalReservationMicroUsd?: number;
  started: boolean;
  settled?: true;
  clientKey?: string;
  spendKey?: string;
  lane?: 'automation';
}

interface QuotaCountersState {
  schemaVersion: number;
  days: Record<string, number>;
  months: Record<string, number>;
  clients: Record<string, Record<string, number>>;
  clientSpend: Record<string, Record<string, number>>;
  daySpend: Record<string, number>;
}

interface FullQuotaState extends QuotaCountersState {
  reservations: Record<string, QuotaReservationRow>;
}

export interface ReserveResponse {
  readonly ok: boolean;
  readonly reserved: boolean;
  readonly duplicate?: boolean;
  readonly reason?: 'daily-cap' | 'client-daily-cap' | 'monthly-budget';
  readonly dailyBackstop?: boolean;
  readonly clientBackstop?: boolean;
  readonly count: number;
  readonly budget: AiBudgetStatus;
  readonly budgetTarget: boolean;
  readonly clientLimit?: number;
  readonly clientRemaining?: number;
  readonly resetsAt?: string;
}

export interface SettleResponse {
  readonly ok: true;
  readonly settled: boolean;
  readonly duplicate?: boolean;
  readonly chargeMicroUsd?: number;
  readonly refundMicroUsd?: number;
  readonly budget: AiBudgetStatus;
}

export interface ReleaseResponse {
  readonly ok: true;
  readonly released: boolean;
  readonly retained?: boolean;
  readonly idempotent?: boolean;
  readonly count: number;
}

export interface StatusResponse {
  readonly ok: true;
  readonly budget: AiBudgetStatus;
  readonly budgetTarget: boolean;
  readonly resetsAt: string;
  readonly clientLimit?: number;
  readonly clientRemaining?: number;
}

function emptyState(): FullQuotaState {
  return {
    schemaVersion: BUDGET_SCHEMA,
    days: {},
    months: {},
    clients: {},
    clientSpend: {},
    daySpend: {},
    reservations: {},
  };
}

function parseValidDayKey(raw: unknown): { dayKey: string; day: string; monthKey: string; dayStartMs: number } {
  if (typeof raw !== 'string') throw new Error('valid AI ledger UTC dayKey is required');
  const match = DAY_KEY_RE.exec(raw);
  if (!match || !match[1]) throw new Error('valid AI ledger UTC dayKey is required');
  const day = match[1];
  const dayStartMs = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(dayStartMs) || new Date(dayStartMs).toISOString().slice(0, 10) !== day) {
    throw new Error('valid AI ledger UTC dayKey is required');
  }
  return { dayKey: raw, day, monthKey: day.slice(0, 7), dayStartMs };
}

function dayCounterKey(isAutomation: boolean, dayKey: string): string {
  return isAutomation ? `${AUTOMATION_DAY_PREFIX}${dayKey}` : dayKey;
}

function resolveBackstop(value: unknown, fallback: number): number {
  if (value === undefined || value === null) return fallback;
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > AI_BACKSTOP_MAX_MICRO_USD
  ) {
    throw new Error('valid AI daily backstop required');
  }
  return value;
}

function resolveMonthlyCap(value: unknown, env: Partial<WorkerEnv>): number {
  if (value === undefined || value === null) return aiMonthlyBudgetMicroUsd(env);
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > AI_MONTHLY_MAX_MICRO_USD
  ) {
    throw new Error('valid monthly AI budget required');
  }
  return value;
}

function isValidClientBucketMap(value: unknown): value is Record<string, Record<string, number>> {
  if (!isPlainRecord(value)) return false;
  return Object.entries(value).every(
    ([day, bucket]) =>
      DAY_KEY_RE.test(day) &&
      isPlainRecord(bucket) &&
      Object.entries(bucket).every(
        ([clientKey, used]) =>
          AI_CLIENT_KEY_RE.test(clientKey) &&
          typeof used === 'number' &&
          Number.isSafeInteger(used) &&
          used >= 0,
      ),
  );
}

/**
 * Single Durable Object quota authority.
 * Atomic storage transactions enforce daily request caps and daily USD runaway backstops across
 * browser, per-client, and automation buckets while honoring R681 (monthly target warns, never blocks).
 */
export class AIOQuotaDurableObject {
  private readonly state: DurableObjectStateLike;
  private readonly storage: DurableObjectStateLike['storage'];
  private readonly env: Partial<WorkerEnv>;
  private counts: FullQuotaState = emptyState();
  private loaded = false;
  private dirtyRows = new Set<string>();
  private droppedRows = new Set<string>();

  constructor(state: DurableObjectStateLike, env: Partial<WorkerEnv>) {
    this.state = state;
    this.storage = state.storage;
    this.env = env;
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.dirtyRows = new Set();
    this.droppedRows = new Set();
    const savedCounters = await this.storage.get<unknown>(QUOTA_COUNTERS_KEY);
    if (savedCounters === undefined) {
      this.counts = emptyState();
      this.loaded = true;
      return;
    }
    if (!isPlainRecord(savedCounters)) throw new Error('corrupt quota state');
    if (savedCounters['schemaVersion'] !== BUDGET_SCHEMA) throw new Error('unsupported quota schema');
    if (!isPlainRecord(savedCounters['days']) || !isPlainRecord(savedCounters['months'])) {
      throw new Error('corrupt quota counters');
    }

    const days: Record<string, number> = {};
    for (const [key, value] of Object.entries(savedCounters['days'])) {
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
        throw new Error('corrupt daily quota count');
      }
      days[key] = value;
    }

    const months: Record<string, number> = {};
    for (const [month, amount] of Object.entries(savedCounters['months'])) {
      if (
        !MONTH_KEY_RE.test(month) ||
        typeof amount !== 'number' ||
        !Number.isSafeInteger(amount) ||
        amount < 0
      ) {
        throw new Error('corrupt monthly quota count');
      }
      months[month] = amount;
    }

    const clients: Record<string, Record<string, number>> = isValidClientBucketMap(
      savedCounters['clients'],
    )
      ? savedCounters['clients']
      : {};
    const clientSpend: Record<string, Record<string, number>> = isValidClientBucketMap(
      savedCounters['clientSpend'],
    )
      ? savedCounters['clientSpend']
      : {};

    const daySpend: Record<string, number> = {};
    if (isPlainRecord(savedCounters['daySpend'])) {
      const valid = Object.entries(savedCounters['daySpend']).every(
        ([bucket, used]) =>
          /^(?:auto:)?claude:\d{4}-\d{2}-\d{2}$/.test(bucket) &&
          typeof used === 'number' &&
          Number.isSafeInteger(used) &&
          used >= 0,
      );
      if (valid) {
        for (const [bucket, used] of Object.entries(savedCounters['daySpend'])) {
          if (typeof used === 'number') daySpend[bucket] = used;
        }
      }
    }

    const rows = await this.storage.list<unknown>({ prefix: QUOTA_ROW_PREFIX });
    const reservations: Record<string, QuotaReservationRow> = {};
    const monthSums: Record<string, number> = {};
    for (const [storageKey, rawRow] of rows) {
      if (!isPlainRecord(rawRow)) throw new Error('corrupt reservation');
      const createdAt = rawRow['createdAt'];
      const dayKey = rawRow['dayKey'];
      const monthKey = rawRow['monthKey'];
      const reservationMicroUsd = rawRow['reservationMicroUsd'];
      const started = rawRow['started'];
      if (
        typeof createdAt !== 'number' ||
        !Number.isFinite(createdAt) ||
        typeof dayKey !== 'string' ||
        typeof monthKey !== 'string' ||
        !Object.hasOwn(months, monthKey) ||
        typeof reservationMicroUsd !== 'number' ||
        !Number.isSafeInteger(reservationMicroUsd) ||
        reservationMicroUsd < 1 ||
        typeof started !== 'boolean'
      ) {
        throw new Error('corrupt reservation');
      }
      const row: QuotaReservationRow = {
        createdAt,
        dayKey,
        monthKey,
        reservationMicroUsd,
        started,
      };
      const original = rawRow['originalReservationMicroUsd'];
      if (rawRow['settled'] !== undefined) {
        if (
          rawRow['settled'] !== true ||
          !started ||
          typeof original !== 'number' ||
          !Number.isSafeInteger(original) ||
          original < reservationMicroUsd
        ) {
          throw new Error('corrupt settled reservation');
        }
        row.settled = true;
        row.originalReservationMicroUsd = original;
      }
      if (typeof rawRow['clientKey'] === 'string') row.clientKey = rawRow['clientKey'];
      if (typeof rawRow['spendKey'] === 'string') row.spendKey = rawRow['spendKey'];
      if (rawRow['lane'] === 'automation') row.lane = 'automation';

      reservations[storageKey.slice(QUOTA_ROW_PREFIX.length)] = row;
      monthSums[monthKey] = (monthSums[monthKey] ?? 0) + reservationMicroUsd;
    }

    for (const [month, sum] of Object.entries(monthSums)) {
      if (sum > (months[month] ?? 0)) {
        throw new Error('monthly ledger was reset or undercounts reservations');
      }
    }

    this.counts = {
      schemaVersion: BUDGET_SCHEMA,
      days,
      months,
      clients,
      clientSpend,
      daySpend,
      reservations,
    };
    this.loaded = true;
  }

  private rowChanged(key: string): void {
    this.dirtyRows.add(key);
    this.droppedRows.delete(key);
  }

  private rowDropped(key: string): void {
    this.droppedRows.add(key);
    this.dirtyRows.delete(key);
  }

  private async save(): Promise<void> {
    const counters: QuotaCountersState = {
      schemaVersion: this.counts.schemaVersion,
      days: this.counts.days,
      months: this.counts.months,
      clients: this.counts.clients,
      clientSpend: this.counts.clientSpend,
      daySpend: this.counts.daySpend,
    };
    const puts: [string, unknown][] = [[QUOTA_COUNTERS_KEY, counters]];
    for (const key of this.dirtyRows) {
      const row = this.counts.reservations[key];
      if (row !== undefined) puts.push([`${QUOTA_ROW_PREFIX}${key}`, row]);
    }
    const deletes = [...this.droppedRows]
      .filter((key) => !Object.hasOwn(this.counts.reservations, key))
      .map((key) => `${QUOTA_ROW_PREFIX}${key}`);

    try {
      await this.storage.transaction(async (txn) => {
        for (let i = 0; i < deletes.length; i += 128) {
          await txn.delete(deletes.slice(i, i + 128));
        }
        for (let i = 0; i < puts.length; i += 128) {
          await txn.put(Object.fromEntries(puts.slice(i, i + 128)));
        }
      });
      this.dirtyRows.clear();
      this.droppedRows.clear();
    } catch (error) {
      this.loaded = false;
      throw error;
    }
  }

  private refundSpend(reservation: QuotaReservationRow, amount: number): void {
    if (amount <= 0) return;
    const bucketKey = dayCounterKey(reservation.lane === 'automation', reservation.dayKey);
    const currentDaySpend = this.counts.daySpend[bucketKey] ?? 0;
    if (currentDaySpend > 0) {
      const next = currentDaySpend - amount;
      if (next > 0) this.counts.daySpend[bucketKey] = next;
      else delete this.counts.daySpend[bucketKey];
    }
    if (!reservation.spendKey) return;
    const clientBucket = this.counts.clientSpend[reservation.dayKey];
    if (!clientBucket) return;
    const currentClientSpend = clientBucket[reservation.spendKey] ?? 0;
    if (currentClientSpend > 0) {
      const next = currentClientSpend - amount;
      if (next > 0) clientBucket[reservation.spendKey] = next;
      else delete clientBucket[reservation.spendKey];
    }
  }

  private prune(nowMs: number): boolean {
    let changed = false;
    const cutoff = nowMs - QUOTA_STATE_RETENTION_MS;
    for (const [key, row] of Object.entries(this.counts.reservations)) {
      const expiresBefore = row.started ? cutoff : nowMs - MONTH_RETENTION_MS;
      if (row.createdAt < expiresBefore) {
        delete this.counts.reservations[key];
        this.rowDropped(key);
        changed = true;
      }
    }
    for (const month of Object.keys(this.counts.months)) {
      const nextMonth = new Date(`${month}-01T00:00:00.000Z`);
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      if (nextMonth.getTime() < nowMs - MONTH_RETENTION_MS) {
        delete this.counts.months[month];
        changed = true;
      }
    }
    const currentDayKey = `claude:${new Date(nowMs).toISOString().slice(0, 10)}`;
    for (const day of Object.keys(this.counts.clients)) {
      if (day !== currentDayKey) {
        delete this.counts.clients[day];
        changed = true;
      }
    }
    for (const day of Object.keys(this.counts.clientSpend)) {
      if (day !== currentDayKey) {
        delete this.counts.clientSpend[day];
        changed = true;
      }
    }
    for (const bucket of Object.keys(this.counts.daySpend)) {
      if (bucket !== currentDayKey && bucket !== `${AUTOMATION_DAY_PREFIX}${currentDayKey}`) {
        delete this.counts.daySpend[bucket];
        changed = true;
      }
    }
    for (const dayKey of Object.keys(this.counts.days)) {
      const match = /(\d{4}-\d{2}-\d{2})$/.exec(dayKey);
      if (match && match[1] && Date.parse(`${match[1]}T00:00:00.000Z`) < cutoff) {
        delete this.counts.days[dayKey];
        changed = true;
      }
    }
    return changed;
  }

  async mutate(operation: string, body: Record<string, unknown>, nowMs = Date.now()): Promise<unknown> {
    let result: unknown;
    await this.state.blockConcurrencyWhile(async () => {
      await this.load();
      if (this.prune(nowMs)) await this.save();

      if (operation === 'status') {
        const { dayKey, monthKey, dayStartMs } = parseValidDayKey(body['dayKey']);
        const monthlyCapMicroUsd = resolveMonthlyCap(body['monthlyCapMicroUsd'], this.env);
        const spentMicroUsd = this.counts.months[monthKey] ?? 0;
        const response: StatusResponse = {
          ok: true,
          budget: buildBudgetStatus(monthKey, spentMicroUsd, monthlyCapMicroUsd),
          budgetTarget: aiBudgetIsTarget(this.env),
          resetsAt: new Date(dayStartMs + 24 * 60 * 60 * 1000).toISOString(),
        };
        const clientKey = body['clientKey'];
        if (clientKey !== undefined && clientKey !== null) {
          if (typeof clientKey !== 'string' || !AI_CLIENT_KEY_RE.test(clientKey)) {
            throw new Error('valid client key required');
          }
          const clientCap = quotaInteger(
            body['clientCap'],
            AI_PER_CLIENT_DAILY_CAP_DEFAULT,
            AI_PER_CLIENT_DAILY_CAP_MAX,
          );
          const used = this.counts.clients[dayKey]?.[clientKey] ?? 0;
          result = { ...response, clientLimit: clientCap, clientRemaining: Math.max(0, clientCap - used) };
          return;
        }
        result = response;
        return;
      }

      if (operation === 'usage') {
        const { dayKey, monthKey } = parseValidDayKey(body['dayKey']);
        const automationKey = dayCounterKey(true, dayKey);
        result = {
          ok: true,
          usageMonthUtc: monthKey,
          requestCount: this.counts.days[dayKey] ?? 0,
          automationRequestCount: this.counts.days[automationKey] ?? 0,
          monthlyReservedMicroUsd: this.counts.months[monthKey] ?? 0,
          dailyReservedMicroUsd: this.counts.daySpend[dayKey] ?? 0,
          automationDailyReservedMicroUsd: this.counts.daySpend[automationKey] ?? 0,
          dailyBackstops: aiDailyBackstops(this.env),
        };
        return;
      }

      const { dayKey, monthKey } = parseValidDayKey(body['dayKey']);
      const requestId = body['requestId'];
      if (typeof requestId !== 'string' || !requestId || requestId.length > 200) {
        throw new Error('dayKey and requestId are required');
      }
      const key = `${dayKey}:${requestId}`;

      if (operation === 'reserve') {
        const monthlyCapMicroUsd = resolveMonthlyCap(body['monthlyCapMicroUsd'], this.env);
        const budgetTarget = aiBudgetIsTarget(this.env);
        const existing = this.counts.reservations[key];
        if (existing) {
          const dupBudget = buildBudgetStatus(
            monthKey,
            this.counts.months[monthKey] ?? 0,
            monthlyCapMicroUsd,
          );
          const isAuto = existing.lane === 'automation';
          result = {
            ok: true,
            reserved: true,
            duplicate: true,
            count: this.counts.days[dayCounterKey(isAuto, dayKey)] ?? 0,
            budget: dupBudget,
            budgetTarget,
          } satisfies ReserveResponse;
          return;
        }

        const amount = body['reservationMicroUsd'];
        if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1) {
          throw new Error('valid AI budget reservation required');
        }

        const clientKeyRaw = body['clientKey'];
        const hasClientKey = clientKeyRaw !== undefined && clientKeyRaw !== null;
        if (hasClientKey && (typeof clientKeyRaw !== 'string' || !AI_CLIENT_KEY_RE.test(clientKeyRaw))) {
          throw new Error('valid client key required');
        }
        const clientKey = hasClientKey ? (clientKeyRaw as string) : null;
        const isAutomation = clientKey === null && body['lane'] === 'automation';
        const counterKey = dayCounterKey(isAutomation, dayKey);
        const currentCount = this.counts.days[counterKey] ?? 0;
        const cap = quotaInteger(
          body['cap'],
          isAutomation ? AI_AUTOMATION_DAILY_CAP_DEFAULT : AI_DAILY_CAP_DEFAULT,
        );
        const clientCap = clientKey
          ? quotaInteger(body['clientCap'], AI_PER_CLIENT_DAILY_CAP_DEFAULT, AI_PER_CLIENT_DAILY_CAP_MAX)
          : undefined;
        const configuredBackstops = aiDailyBackstops(this.env);
        const dayBackstop = resolveBackstop(
          body['dailyBackstopMicroUsd'],
          isAutomation ? configuredBackstops.automation : configuredBackstops.day,
        );
        const clientBackstop = resolveBackstop(
          body['clientBackstopMicroUsd'],
          configuredBackstops.client,
        );
        const monthlySpent = this.counts.months[monthKey] ?? 0;
        const currentBudget = buildBudgetStatus(monthKey, monthlySpent, monthlyCapMicroUsd);
        const resetsAt = new Date(nextUtcDayStartMs(nowMs)).toISOString();

        // Explicit 'hard' mode only; default 'target' mode (R681) warns at 80%/100% and never blocks.
        if (!budgetTarget && monthlySpent + amount > monthlyCapMicroUsd) {
          result = {
            ok: false,
            reserved: false,
            reason: 'monthly-budget',
            count: currentCount,
            budget: currentBudget,
            budgetTarget: false,
          } satisfies ReserveResponse;
          return;
        }

        if (currentCount >= cap) {
          result = {
            ok: false,
            reserved: false,
            reason: 'daily-cap',
            count: currentCount,
            budget: currentBudget,
            budgetTarget,
            resetsAt,
          } satisfies ReserveResponse;
          return;
        }

        let clientUsed = 0;
        if (clientKey !== null && clientCap !== undefined) {
          const clientBucket = this.counts.clients[dayKey] ?? {};
          clientUsed = clientBucket[clientKey] ?? 0;
          const ledgerFull =
            !Object.hasOwn(clientBucket, clientKey) &&
            Object.keys(clientBucket).length >= AI_CLIENT_LEDGER_MAX_ENTRIES;
          if (clientUsed >= clientCap || ledgerFull) {
            result = {
              ok: false,
              reserved: false,
              reason: 'client-daily-cap',
              count: currentCount,
              budget: currentBudget,
              budgetTarget,
              clientLimit: clientCap,
              clientRemaining: Math.max(0, clientCap - clientUsed),
              resetsAt,
            } satisfies ReserveResponse;
            return;
          }
        }

        const daySpent = this.counts.daySpend[counterKey] ?? 0;
        if (daySpent + amount > dayBackstop) {
          result = {
            ok: false,
            reserved: false,
            reason: 'daily-cap',
            dailyBackstop: true,
            count: currentCount,
            budget: currentBudget,
            budgetTarget,
            resetsAt,
          } satisfies ReserveResponse;
          return;
        }

        const clientSpent =
          clientKey !== null ? (this.counts.clientSpend[dayKey]?.[clientKey] ?? 0) : 0;
        if (clientKey !== null && clientSpent + amount > clientBackstop) {
          result = {
            ok: false,
            reserved: false,
            reason: 'client-daily-cap',
            clientBackstop: true,
            count: currentCount,
            budget: currentBudget,
            budgetTarget,
            ...(clientCap !== undefined
              ? { clientLimit: clientCap, clientRemaining: Math.max(0, clientCap - clientUsed) }
              : {}),
            resetsAt,
          } satisfies ReserveResponse;
          return;
        }

        this.counts.days[counterKey] = currentCount + 1;
        this.counts.months[monthKey] = monthlySpent + amount;
        this.counts.daySpend[counterKey] = daySpent + amount;

        const row: QuotaReservationRow = {
          createdAt: nowMs,
          dayKey,
          monthKey,
          reservationMicroUsd: amount,
          started: false,
        };
        if (clientKey !== null) {
          row.clientKey = clientKey;
          row.spendKey = clientKey;
          const clientBucket = (this.counts.clients[dayKey] ??= {});
          clientBucket[clientKey] = clientUsed + 1;
          const spendBucket = (this.counts.clientSpend[dayKey] ??= {});
          spendBucket[clientKey] = clientSpent + amount;
        } else if (isAutomation) {
          row.lane = 'automation';
        }
        this.counts.reservations[key] = row;
        this.rowChanged(key);
        await this.save();

        const updatedBudget = buildBudgetStatus(
          monthKey,
          this.counts.months[monthKey] ?? 0,
          monthlyCapMicroUsd,
        );
        result = {
          ok: true,
          reserved: true,
          duplicate: false,
          count: this.counts.days[counterKey] ?? 0,
          budget: updatedBudget,
          budgetTarget,
          ...(clientKey !== null && clientCap !== undefined
            ? { clientLimit: clientCap, clientRemaining: Math.max(0, clientCap - clientUsed - 1) }
            : {}),
          resetsAt,
        } satisfies ReserveResponse;
        return;
      }

      if (operation === 'start') {
        const reservation = this.counts.reservations[key];
        if (!reservation) throw new Error('budgeted AI reservation required');
        reservation.started = true;
        this.rowChanged(key);
        await this.save();
        result = { ok: true, started: true };
        return;
      }

      if (operation === 'release') {
        const reservation = this.counts.reservations[key];
        if (!reservation) {
          result = {
            ok: true,
            released: false,
            idempotent: true,
            count: this.counts.days[dayKey] ?? 0,
          } satisfies ReleaseResponse;
          return;
        }
        if (reservation.started) {
          result = {
            ok: true,
            released: false,
            retained: true,
            count: this.counts.days[dayCounterKey(reservation.lane === 'automation', dayKey)] ?? 0,
          } satisfies ReleaseResponse;
          return;
        }
        const nextMonth = (this.counts.months[reservation.monthKey] ?? 0) - reservation.reservationMicroUsd;
        this.counts.months[reservation.monthKey] = Math.max(0, nextMonth);
        if (reservation.clientKey) {
          const clientBucket = this.counts.clients[reservation.dayKey];
          if (clientBucket) {
            const used = clientBucket[reservation.clientKey] ?? 0;
            if (used <= 1) delete clientBucket[reservation.clientKey];
            else clientBucket[reservation.clientKey] = used - 1;
          }
        }
        this.refundSpend(reservation, reservation.reservationMicroUsd);
        const counterKey = dayCounterKey(reservation.lane === 'automation', dayKey);
        this.counts.days[counterKey] = Math.max(0, (this.counts.days[counterKey] ?? 0) - 1);
        delete this.counts.reservations[key];
        this.rowDropped(key);
        await this.save();
        result = {
          ok: true,
          released: true,
          idempotent: false,
          count: this.counts.days[counterKey] ?? 0,
        } satisfies ReleaseResponse;
        return;
      }

      if (operation === 'settle') {
        const reservation = this.counts.reservations[key];
        if (!reservation || !reservation.started) {
          throw new Error('started AI reservation required');
        }
        const monthlyCapMicroUsd = resolveMonthlyCap(body['monthlyCapMicroUsd'], this.env);
        if (reservation.settled === true) {
          result = {
            ok: true,
            settled: false,
            duplicate: true,
            budget: buildBudgetStatus(
              reservation.monthKey,
              this.counts.months[reservation.monthKey] ?? 0,
              monthlyCapMicroUsd,
            ),
          } satisfies SettleResponse;
          return;
        }
        const chargeMicroUsd = body['chargeMicroUsd'];
        if (
          typeof chargeMicroUsd !== 'number' ||
          !Number.isSafeInteger(chargeMicroUsd) ||
          chargeMicroUsd < 1 ||
          chargeMicroUsd > reservation.reservationMicroUsd
        ) {
          throw new Error('verified charge exceeds reservation or is invalid');
        }
        const refundMicroUsd = reservation.reservationMicroUsd - chargeMicroUsd;
        const currentMonth = this.counts.months[reservation.monthKey] ?? 0;
        this.counts.months[reservation.monthKey] = Math.max(0, currentMonth - refundMicroUsd);
        this.refundSpend(reservation, refundMicroUsd);
        reservation.originalReservationMicroUsd = reservation.reservationMicroUsd;
        reservation.reservationMicroUsd = chargeMicroUsd;
        reservation.settled = true;
        this.rowChanged(key);
        await this.save();
        result = {
          ok: true,
          settled: true,
          chargeMicroUsd,
          refundMicroUsd,
          budget: buildBudgetStatus(
            reservation.monthKey,
            this.counts.months[reservation.monthKey] ?? 0,
            monthlyCapMicroUsd,
          ),
        } satisfies SettleResponse;
        return;
      }

      throw new Error('unsupported quota operation');
    });
    return result ?? { ok: false };
  }

  async fetch(request: Request): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    const operation = pathname.split('/').pop() ?? '';
    if (operation === 'health') {
      const jurisdiction = this.state.id?.jurisdiction ?? null;
      const configured = Boolean(this.env.ANTHROPIC_API_KEY);
      return jsonResponse(
        {
          schemaVersion: 'aio-ai-authority-health.v2',
          ready: configured && (jurisdiction === null || jurisdiction === 'us'),
          jurisdiction,
          configured,
        },
        200,
        { 'Cache-Control': 'no-store' },
      );
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'POST required' }, 405, { 'Cache-Control': 'no-store' });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, { 'Cache-Control': 'no-store' });
    }
    if (!isPlainRecord(body)) {
      return jsonResponse({ error: 'JSON object required' }, 400, { 'Cache-Control': 'no-store' });
    }

    try {
      const outcome = await this.mutate(operation, body);
      return jsonResponse(outcome, 200, { 'Cache-Control': 'no-store' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'quota operation failed';
      return jsonResponse({ error: message }, 400, { 'Cache-Control': 'no-store' });
    }
  }
}

export function getQuotaStub(env: WorkerEnv) {
  const binding = env.AIO_QUOTA_DO;
  if (!binding) throw new Error('AIO_QUOTA_DO binding unavailable');
  const namespace = typeof binding.jurisdiction === 'function' ? binding.jurisdiction('us') : binding;
  if (typeof namespace.getByName === 'function') {
    return namespace.getByName('anthropic-authority-v1');
  }
  return namespace.get(namespace.idFromName('anthropic-authority-v1'));
}

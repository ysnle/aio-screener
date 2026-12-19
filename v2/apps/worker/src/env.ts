export interface R2HttpMetadataLike {
  readonly contentType?: string;
}

export interface R2ObjectLike {
  readonly key: string;
  readonly size: number;
  readonly etag?: string;
  readonly httpEtag?: string;
  readonly uploaded?: Date;
  readonly httpMetadata?: R2HttpMetadataLike;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  readonly body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
}

export type KVGetOptions = 'text' | 'json' | { readonly type: 'text' | 'json'; readonly cacheTtl?: number };

export interface KVNamespaceLike {
  get(key: string, options?: KVGetOptions): Promise<unknown>;
  put(key: string, value: string, options?: { readonly expirationTtl?: number }): Promise<void>;
}

export interface DurableObjectIdLike {
  readonly jurisdiction?: string | null;
  toString(): string;
}

export interface DurableObjectStubLike {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
  getByName?(name: string): DurableObjectStubLike;
  jurisdiction?(location: string): DurableObjectNamespaceLike;
}

export interface DurableObjectStorageOpsLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(keyOrEntries: string | Record<string, unknown>, value?: unknown): Promise<void>;
  delete(keyOrKeys: string | readonly string[]): Promise<boolean | number>;
  list<T = unknown>(options?: { readonly prefix?: string }): Promise<Map<string, T>>;
}

export interface DurableObjectStorageLike extends DurableObjectStorageOpsLike {
  transaction<T>(closure: (txn: DurableObjectStorageOpsLike) => Promise<T>): Promise<T>;
}

export interface DurableObjectStateLike {
  readonly id?: DurableObjectIdLike;
  readonly storage: DurableObjectStorageLike;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
}

export interface RateLimitBindingLike {
  limit(input: { readonly key: string }): Promise<{ readonly success: boolean }>;
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface ScheduledControllerLike {
  readonly scheduledTime?: number;
  readonly cron?: string;
}

export interface WorkerEnv {
  readonly AIO_DATA_R2?: R2BucketLike;
  readonly AIO_QUOTES_KV?: KVNamespaceLike;
  readonly AIO_QUOTA_DO?: DurableObjectNamespaceLike;
  readonly RATE_LIMIT_AI?: RateLimitBindingLike;
  readonly RATE_LIMIT_DATA?: RateLimitBindingLike;
  readonly ANTHROPIC_API_KEY?: string;
  readonly AIO_AUTOMATION_TOKEN?: string;
  readonly AIO_OPERATOR_TOKEN?: string;
  readonly AIO_APP_TOKEN?: string;
  readonly AI_CLIENT_KEY_SALT?: string;
  readonly AI_MONTHLY_BUDGET_USD?: string;
  readonly AI_MONTHLY_BUDGET_MODE?: string;
  readonly AI_DAILY_CAP?: string;
  readonly AI_PER_CLIENT_DAILY_CAP?: string;
  readonly AI_AUTOMATION_DAILY_CAP?: string;
  readonly AI_DAILY_BACKSTOP_USD?: string;
  readonly AI_PER_CLIENT_DAILY_BACKSTOP_USD?: string;
  readonly AI_AUTOMATION_DAILY_BACKSTOP_USD?: string;
  readonly AI_MAX_OUTPUT_TOKENS?: string;
  readonly AI_FREE_RETRIES_PER_DAY?: string;
  readonly AI_WEB_SEARCH_ENABLED?: string;
  readonly AI_KILL_SWITCH?: string;
  readonly AI_LEGACY_MONTH_ACK?: string;
  readonly AIO_DEV_ORIGINS?: string;
  readonly AIO_APP_REVISION?: string;
  readonly AIO_SOURCE_SHA?: string;
}

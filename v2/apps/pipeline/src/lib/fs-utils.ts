import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { asIsoDay, type IsoDay, type IsoTimestamp } from '@aio/contracts';

export function readJsonFile<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

export function readOptionalJsonFile<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  return readJsonFile<T>(filePath);
}

export function writeJsonFile(filePath: string, data: unknown): Buffer {
  mkdirSync(dirname(filePath), { recursive: true });
  const text = JSON.stringify(data);
  const buf = Buffer.from(text, 'utf8');
  writeFileSync(filePath, buf);
  return buf;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function positiveOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function nonNegativeOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function clampOrNull(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

export function nonEmptyStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validIsoDayOrNull(value: unknown): IsoDay | null {
  return asIsoDay(value);
}

export function validHttpUrlOrUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : undefined;
  } catch {
    return undefined;
  }
}

export function toIsoTimestampOrFallback(value: unknown, fallback: string): IsoTimestamp {
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) {
    return new Date(Date.parse(value)).toISOString() as IsoTimestamp;
  }
  return fallback as IsoTimestamp;
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function medianOf(values: readonly number[]): number | null {
  const finite = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (finite.length === 0) return null;
  const mid = Math.floor(finite.length / 2);
  if (finite.length % 2 === 1) return finite[mid] ?? null;
  const left = finite[mid - 1];
  const right = finite[mid];
  return left !== undefined && right !== undefined ? (left + right) / 2 : null;
}

export function parseCsvLine(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

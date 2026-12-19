import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {
  LatestPointerSchema,
  SnapshotManifestSchema,
  type LatestPointer,
  type SnapshotManifest,
} from '@aio/contracts';

export function computeSha256Hex(buffer: Uint8Array): string {
  return createHash('sha256').update(buffer).digest('hex');
}

export function compressGzip(buffer: Uint8Array): Buffer {
  return gzipSync(buffer, { level: 9 });
}

export interface SnapshotUploadObject {
  /** Key relative to bucket root, e.g. `snapshots/2026-12-18-abc/brief.json`. */
  readonly key: string;
  readonly body: Buffer;
  readonly contentType: string;
  readonly cacheControl: string;
}

export interface ObjectStorageAdapter {
  putObject(obj: SnapshotUploadObject): Promise<void>;
}

export interface PublishBundleInput {
  readonly pointer: LatestPointer;
  readonly manifest: SnapshotManifest;
  /** Map from manifest file path (relative to snapshot root or bucket root) to raw UTF-8 bytes. */
  readonly files: ReadonlyMap<string, Buffer>;
}

export interface PublishResult {
  readonly ok: boolean;
  readonly uploadedKeys: readonly string[];
  readonly pointerSwapped: boolean;
  readonly error?: string;
}

/**
 * Verifies that every entry in `manifest.files` exists in `files`, matches exact byte size,
 * and matches exact SHA-256 hex digest before any remote write occurs.
 */
export function verifySnapshotBundleIntegrity(
  manifest: SnapshotManifest,
  files: ReadonlyMap<string, Buffer>,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  for (const [entryKey, entry] of Object.entries(manifest.files)) {
    const buf = files.get(entry.path) ?? files.get(entryKey);
    if (!buf) {
      return { ok: false, reason: `Missing file buffer for manifest entry "${entryKey}" (${entry.path})` };
    }
    if (buf.byteLength !== entry.bytes) {
      return {
        ok: false,
        reason: `Byte size mismatch for "${entry.path}": expected ${entry.bytes}, got ${buf.byteLength}`,
      };
    }
    const actualHash = computeSha256Hex(buf);
    if (actualHash !== entry.sha256) {
      return {
        ok: false,
        reason: `SHA-256 mismatch for "${entry.path}": expected ${entry.sha256}, got ${actualHash}`,
      };
    }
  }
  return { ok: true };
}

/**
 * Atomic R2 / S3 snapshot publisher.
 * 1. Validates `pointer` and `manifest` against Zod schemas.
 * 2. Verifies SHA-256 and exact byte length of EVERY file before uploading anything.
 * 3. Uploads immutable content-addressed snapshot files (`immutable, max-age=31536000`).
 * 4. Uploads `manifest.json` (`immutable, max-age=31536000`).
 * 5. Swaps `latest.json` (`no-cache, max-age=0`) strictly LAST — if ANY step fails,
 *    `latest.json` is NEVER updated.
 */
export async function publishSnapshotAtomically(
  storage: ObjectStorageAdapter,
  bundle: PublishBundleInput,
): Promise<PublishResult> {
  const uploadedKeys: string[] = [];

  try {
    const pointer = LatestPointerSchema.parse(bundle.pointer);
    const manifest = SnapshotManifestSchema.parse(bundle.manifest);

    if (pointer.snapshotId !== manifest.snapshotId) {
      return {
        ok: false,
        uploadedKeys,
        pointerSwapped: false,
        error: `Snapshot ID mismatch: pointer=${pointer.snapshotId}, manifest=${manifest.snapshotId}`,
      };
    }

    const integrity = verifySnapshotBundleIntegrity(manifest, bundle.files);
    if (!integrity.ok) {
      return {
        ok: false,
        uploadedKeys,
        pointerSwapped: false,
        error: integrity.reason,
      };
    }

    for (const [entryKey, entry] of Object.entries(manifest.files)) {
      const body = bundle.files.get(entry.path) ?? bundle.files.get(entryKey);
      if (!body) {
        return {
          ok: false,
          uploadedKeys,
          pointerSwapped: false,
          error: `Missing file buffer for "${entry.path}"`,
        };
      }
      await storage.putObject({
        key: entry.path,
        body,
        contentType: entry.contentType ?? 'application/json; charset=utf-8',
        cacheControl: 'public, max-age=31536000, immutable',
      });
      uploadedKeys.push(entry.path);
    }

    const manifestBody = Buffer.from(JSON.stringify(manifest), 'utf8');
    await storage.putObject({
      key: pointer.manifestPath,
      body: manifestBody,
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=31536000, immutable',
    });
    uploadedKeys.push(pointer.manifestPath);

    const pointerBody = Buffer.from(JSON.stringify(pointer), 'utf8');
    await storage.putObject({
      key: 'latest.json',
      body: pointerBody,
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache, max-age=0, must-revalidate',
    });
    uploadedKeys.push('latest.json');

    return { ok: true, uploadedKeys, pointerSwapped: true };
  } catch (error) {
    return {
      ok: false,
      uploadedKeys,
      pointerSwapped: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

/** Postgres's unique_violation error code. */
export const UNIQUE_VIOLATION = "23505";

/** The readable message of any error thrown by Supabase or the app. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

export function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code: unknown }).code);
  }
  return undefined;
}

/** Returns `data`, or throws the Supabase `error`. */
export function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/** Returns the first row, or throws `notFound` when there is none. */
export function single<T>(result: { data: T[] | null; error: unknown }, notFound: string): T {
  const rows = unwrap(result);
  if (!rows || rows.length === 0) throw new Error(notFound);
  return rows[0];
}

/** Calls a Postgres function through PostgREST. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  return unwrap(await supabase().rpc(fn, args));
}

/**
 * Invokes an edge function. A non-2xx response throws with the function's own
 * `{ error }` or `{ message }` text rather than the generic one.
 */
export async function invokeFunction<T = Record<string, unknown>>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase().functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null);
      const message = details?.error ?? details?.message;
      if (typeof message === "string") throw new Error(message);
    }
    throw error;
  }
  return data as T;
}

/** Narrows the last path segment of a storage key to characters Supabase Storage accepts. */
export function storageSafeKey(key: string): string {
  const slash = key.lastIndexOf("/");
  const folder = key.slice(0, slash + 1);
  const name = key.slice(slash + 1).replace(/[^A-Za-z0-9._()-]/g, "_");
  return folder + name;
}

/** Uploads a file and returns the key it was stored under. */
export async function uploadFile(
  bucket: string,
  key: string,
  file: Blob,
  { overwrite = false }: { overwrite?: boolean } = {},
): Promise<string> {
  const safeKey = storageSafeKey(key);
  unwrap(
    await supabase()
      .storage.from(bucket)
      .upload(safeKey, file, { contentType: file.type || undefined, upsert: overwrite }),
  );
  return safeKey;
}

/** A link to a private file, valid for an hour. */
export async function signedUrl(bucket: string, key: string): Promise<string> {
  const { signedUrl } = unwrap(await supabase().storage.from(bucket).createSignedUrl(key, 3600));
  return signedUrl;
}

export function publicUrl(bucket: string, key: string): string {
  return supabase().storage.from(bucket).getPublicUrl(key).data.publicUrl;
}

export async function deleteFile(bucket: string, key: string): Promise<void> {
  unwrap(await supabase().storage.from(bucket).remove([key]));
}

/** `id → name` for the given profile ids. */
export async function profileNames(ids: Iterable<string>): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = unwrap(await supabase().from("profiles").select("id, name").in("id", unique)) as {
    id: string;
    name: string;
  }[];
  return new Map(rows.map((r) => [r.id, r.name]));
}

export const nowIso = () => new Date().toISOString();

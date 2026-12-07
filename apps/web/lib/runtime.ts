/**
 * Small helpers for the hosting runtime. The site runs unchanged on Node
 * (Docker, Vercel) and on Cloudflare Workers via OpenNext. These helpers keep the
 * Workers-specific bits out of the rest of the code, without importing the
 * adapter itself.
 */

// Where @opennextjs/cloudflare stores the per-request { env, ctx, cf }.
const CF_CONTEXT = Symbol.for('__cloudflare-context__');

type CloudflareEnv = { HYPERDRIVE?: { connectionString: string } } & Record<string, unknown>;

export function cloudflareEnv(): CloudflareEnv | undefined {
  return (globalThis as Record<symbol, { env?: CloudflareEnv } | undefined>)[CF_CONTEXT]?.env;
}

export function onWorkers(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
}

/** Postgres URL: a Hyperdrive binding on Cloudflare, else DATABASE_URL. */
export function databaseUrl(): string | undefined {
  return cloudflareEnv()?.HYPERDRIVE?.connectionString || process.env.DATABASE_URL || undefined;
}

/** Cloudflare's per-request metadata (geo, ASN, protocol), or undefined off Workers. */
export function cloudflareRequestCf(): Record<string, string | number | undefined> | undefined {
  const ctx = (
    globalThis as Record<symbol, { cf?: Record<string, string | number | undefined> } | undefined>
  )[CF_CONTEXT];
  return ctx?.cf;
}

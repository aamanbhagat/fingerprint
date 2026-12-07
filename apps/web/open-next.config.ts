// Cloudflare Workers build config (used by `pnpm cf:*`; ignored by Vercel and Docker).
import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// No incremental cache: the app has no ISR or revalidation, and its few static
// pages are cheap to render, so no R2 bucket or KV namespace is needed.
export default defineCloudflareConfig({});

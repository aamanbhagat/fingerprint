import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Vercel builds its own output; the Docker image needs the standalone server.
  output: process.env.VERCEL ? undefined : 'standalone',
  transpilePackages: ['@prism/probes', '@prism/scoring'],
  poweredByHeader: false,
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'interest-cohort=()' },
          // Ask Chromium for high-entropy client hints on the first request too.
          { key: 'Accept-CH', value: 'Sec-CH-UA-Platform-Version, Sec-CH-UA-Arch, Sec-CH-UA-Model, Sec-CH-UA-Full-Version-List' },
        ],
      },
    ];
  },
};

export default nextConfig;

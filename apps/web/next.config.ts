import type { NextConfig } from 'next';

// The browser only ever talks to this app; /api/v1 is forwarded to the NestJS API.
// That keeps the login cookies first-party (no CORS, no third-party cookie problems).
const API = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  poweredByHeader: false,
  // The repo has more than one package-lock.json; tell Next which folder is the app.
  turbopack: { root: process.cwd() },
  // The Docker image builds a self-contained server (see deploy/Dockerfile.web); local `next start` is unaffected.
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const, outputFileTracingRoot: process.cwd() } : {}),
  async rewrites() {
    return [
      { source: '/api/v1/:path*', destination: `${API}/api/v1/:path*` },
      { source: '/api/docs', destination: `${API}/api/docs` },
      { source: '/api/docs/:path*', destination: `${API}/api/docs/:path*` },
    ];
  },
};
export default config;

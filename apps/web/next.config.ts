import type { NextConfig } from 'next';

// In development the browser talks only to :3000. Requests to /api are forwarded to the API,
// so the session cookie is same-origin (exactly like production behind Caddy).
const API_URL = process.env.API_URL ?? 'http://localhost:3001';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Do not let `next dev` write AI-agent instruction files (AGENTS.md) into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;

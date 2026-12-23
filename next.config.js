/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Emits .next/standalone with a self-contained server.js and only the
  // node_modules actually reached at runtime. The production image ships that
  // instead of the whole node_modules, so it is much smaller.
  output: 'standalone',

  // gzip at the Node layer. nginx also compresses, so this is belt-and-braces
  // for the case where the app is reached directly (e.g. an SSH tunnel).
  compress: true,

  // Don't advertise the framework and version to anyone scanning.
  poweredByHeader: false,

  // Source maps for client bundles roughly double the build output and let
  // anyone read the original source. Server-side stack traces are unaffected.
  productionBrowserSourceMaps: false,

  // The dev server never adds or changes files in the repository.
  agentRules: false,

  // No `eslint` key: Next 16 rejects it as an unrecognized option, and `next
  // build` does not run ESLint. Linting is a separate step (`yarn lint` —
  // eslint + scripts/check-tokens.mjs).

  /**
   * Baseline security headers. No CSP on purpose: one written without testing the fonts,
   * the sign-in, the map tiles and the photos would break the site. See DEPLOYMENT.md.
   */
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
        ],
      },
    ];
  },
};

/**
 * Street photos in development. On the server, nginx serves /corpus-images/ from disk.
 * The dev server passes them on from CORPUS_IMAGES_ORIGIN instead, when it is set. `next
 * build` never uses this.
 */
const { PHASE_DEVELOPMENT_SERVER } = require('next/constants');

module.exports = (phase) => {
  const origin = (process.env.CORPUS_IMAGES_ORIGIN || '').replace(/\/+$/, '');
  if (phase !== PHASE_DEVELOPMENT_SERVER || !origin) return nextConfig;
  return {
    ...nextConfig,
    async rewrites() {
      return [{ source: '/corpus-images/:path*', destination: `${origin}/corpus-images/:path*` }];
    },
  };
};

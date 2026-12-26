/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Turns off the image optimiser at /_next/image. Next serves that address
  // even when no code imports next/image, and it has had remote code execution
  // advisories. Nothing here uses it. If next/image is ever added, remove this
  // and check SECURITY-NOTES.md first.
  //
  // From Next 16, `unoptimized` alone is not enough: Vercel still answered 200
  // there for this site's own images. The custom loader is what stops that.
  images: { unoptimized: true, loader: 'custom', loaderFile: './src/lib/imageLoader.js' },

  // Stops `next dev` writing an AGENTS.md file into this public repo.
  agentRules: false,
  experimental: { agentUpgrade: false },

  // Baseline security headers for public deployment
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;

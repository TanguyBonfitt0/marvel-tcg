import type { NextConfig } from 'next';

function buildContentSecurityPolicy(): string {
  const isProd = process.env.NODE_ENV === 'production';

  const connectSources = new Set<string>([
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
  ]);

  const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (rawSupabaseUrl) {
    try {
      const parsed = new URL(rawSupabaseUrl);
      connectSources.add(parsed.origin);
      connectSources.add(`wss://${parsed.host}`);
    } catch {
      // Ignore malformed env var
    }
  }

  const scriptSrc = isProd
    ? "'self' 'unsafe-inline'"
    : "'self' 'unsafe-inline' 'unsafe-eval'";

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://cdn.jsdelivr.net https://raw.githubusercontent.com https://www.superherodb.com https://*.supabase.co",
    "font-src 'self' data:",
    `connect-src ${Array.from(connectSources).join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
}

const STATIC_ASSET_CACHE_HEADERS = [
  {
    key: 'Cache-Control',
    value: 'public, max-age=604800, stale-while-revalidate=86400',
  },
];

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', 'three'],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.superherodb.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.jsdelivr.net',
      },
    ],
  },
  async headers() {
    const csp = buildContentSecurityPolicy();

    return [
      {
        source: '/cards-extra/:path*',
        headers: STATIC_ASSET_CACHE_HEADERS,
      },
      {
        source: '/boosters/:path*',
        headers: STATIC_ASSET_CACHE_HEADERS,
      },
      {
        source: '/mythic-holo/:path*',
        headers: STATIC_ASSET_CACHE_HEADERS,
      },
      {
        source: '/arena/:path*',
        headers: STATIC_ASSET_CACHE_HEADERS,
      },
      {
        source: '/icons/:path*',
        headers: STATIC_ASSET_CACHE_HEADERS,
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow, noarchive',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: csp,
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'same-origin',
          },
          {
            key: 'X-Permitted-Cross-Domain-Policies',
            value: 'none',
          },
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
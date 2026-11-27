import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.superherodb.com',
      },
      {
        protocol: 'http',
        hostname: 'www.superherodb.com',
      },
    ],
  },
};

export default nextConfig;
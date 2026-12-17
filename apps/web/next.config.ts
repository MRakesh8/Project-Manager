import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@devvault/shared'],
  reactStrictMode: true,
};

export default nextConfig;

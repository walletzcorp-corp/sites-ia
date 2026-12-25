import type { NextConfig } from 'next';
const config: NextConfig = { transpilePackages: ['@walletz/site-engine'], reactStrictMode: true, poweredByHeader: false };
export default config;

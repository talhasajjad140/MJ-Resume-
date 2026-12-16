/** @type {import('next').NextConfig} */
const productionApiUrl = process.env.NEXT_PUBLIC_API_URL;

if (process.env.NODE_ENV === 'production' && !productionApiUrl) {
  throw new Error('Set NEXT_PUBLIC_API_URL to the deployed backend URL before building for production.');
}

const nextConfig = {};

module.exports = nextConfig;

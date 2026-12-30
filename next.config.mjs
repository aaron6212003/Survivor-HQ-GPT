/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_PRACTICE_PREVIEW: process.env.VERCEL_ENV === 'preview' ? 'yes' : 'no' },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'a.espncdn.com',
      },
    ],
  },
};

export default nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sylvie/ui', '@sylvie/shared', '@sylvie/api-client'],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://127.0.0.1:8081/api/:path*',
      },
      {
        source: '/media/:path*',
        destination: 'http://127.0.0.1:8081/media/:path*',
      },
    ];
  },
};

export default nextConfig;

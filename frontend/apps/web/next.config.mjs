import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 服务端（RSC）与 Next rewrites 访问后端的地址：
// - 本机开发默认 http://127.0.0.1:8081；
// - Docker 构建/运行时注入 http://api:8081（服务名由 compose 提供）。
const backendOrigin = (process.env.API_BASE_URL || 'http://127.0.0.1:8081').replace(/\/+$/, '');

// Docker 镜像内启用 standalone 输出（镜像更小）；本机 pnpm build/start 保持默认行为。
const isStandalone = ['1', 'true'].includes(String(process.env.NEXT_STANDALONE || '').toLowerCase());

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(isStandalone
    ? {
        output: 'standalone',
        outputFileTracingRoot: path.join(__dirname, '../..'),
      }
    : {}),
  reactStrictMode: true,
  transpilePackages: ['@sylvie/ui', '@sylvie/shared', '@sylvie/api-client'],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendOrigin}/api/:path*`,
      },
      {
        source: '/media/:path*',
        destination: `${backendOrigin}/media/:path*`,
      },
    ];
  },
};

export default nextConfig;

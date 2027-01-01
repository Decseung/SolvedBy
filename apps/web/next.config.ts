import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 사진은 10MB까지 받는다. 함께 보내는 정보가 더해져 조금 더 크다.
  experimental: { proxyClientMaxBodySize: "11mb" },
  // 브라우저가 API를 같은 주소로 불러야 로그인 쿠키가 그대로 오간다.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/:path*` },
      // 재발급 쿠키의 path가 /auth라서 auth는 접두사 없이 넘긴다.
      { source: "/auth/:path*", destination: `${API_URL}/auth/:path*` },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

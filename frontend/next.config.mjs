export default {
  experimental: { cpus: 2 },
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.GATEWAY || "http://127.0.0.1:4000") + "/:path*",
      },
    ];
  },
};

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    turbopackUseSystemTlsCerts: true,
  },
  async redirects() {
    return ["/dashboard/encontro", "/dashboard/encontros", "/dashboard/campanha", "/dashboard/campanhas"]
      .map((source) => ({ source: source + "/:path*", destination: "/dashboard/mesas", permanent: false }));
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
    qualities: [75, 85],
  },
};

export default nextConfig;

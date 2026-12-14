import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/security/policy";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  devIndicators: false,
  logging: { incomingRequests: false },
  images: { unoptimized: true },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy() },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
      ],
    }];
  },
};

export default config;

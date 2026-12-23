import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  serverExternalPackages: ["pg", "sharp"],
  devIndicators: false,
};

export default config;

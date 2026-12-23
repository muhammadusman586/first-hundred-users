import type { NextConfig } from "next";

const config: NextConfig = { serverExternalPackages: ["pg", "sharp"], devIndicators: false };

export default config;

import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const config = {
  // Sprites are pre-sliced pixel art; the optimizer would only resample them.
  images: { unoptimized: true },
  // Ships a self-contained server with only the traced dependencies, which keeps the
  // runtime image small and leaves no build toolchain in the shipped layer.
  output: "standalone",
  // Keeps the live database and any local secret out of the build output, which
  // would otherwise bake user data into a deployable artifact.
  //
  // These patterns are deliberately narrow. A broad "data/**" is NOT safe here: the
  // matcher is not anchored to the project root, so it also matches inside
  // next/dist/lib/metadata/ and silently strips part of Next from the standalone
  // bundle, producing a MODULE_NOT_FOUND only at runtime.
  outputFileTracingExcludes: {
    "*": ["data/*.db", "data/*.db-wal", "data/*.db-shm", "secrets/anthropic_*"],
  },
  webpack(cfg) {
    cfg.resolve.alias = { ...cfg.resolve.alias, "@": path.join(root, "src") };
    return cfg;
  },
};

export default config;

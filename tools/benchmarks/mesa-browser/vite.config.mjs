import { defineConfig } from "vite";
import { resolve } from "node:path";

const root = process.cwd();
const source = resolve(process.env.MIDNIGHT_SOURCE ?? root);
const fixture = resolve(root, "tools/benchmarks/mesa-browser");
const regression = process.env.MESA_REGRESSION === "1";
export default defineConfig(({ command }) => ({
  root,
  cacheDir: process.env.MESA_VITE_CACHE ?? (regression ? "/tmp/mesa-regression-vite" : "/tmp/mesa-browser-vite"),
  esbuild: { jsx: "automatic" },
  define: { "process.env": JSON.stringify({ NEXT_PUBLIC_LOCAL_MODE: "true", NODE_ENV: command === "build" ? "production" : "development" }) },
  resolve: {
    alias: [
      { find: "@/lib/tabletop-map-art-client", replacement: resolve(fixture, regression ? "regression-map-art.ts" : "map-art-stub.ts") },
      ...(regression ? [{ find: "firebase/auth", replacement: resolve(fixture, "regression-auth.ts") }] : []),
      { find: "@", replacement: resolve(source, "src") },
    ],
    dedupe: ["react", "react-dom"],
  },
  css: { postcss: source },
  build: {
    outDir: process.env.MESA_DIST ?? (regression ? "/tmp/mesa-regression-dist" : "/tmp/mesa-browser-dist"),
    rollupOptions: { input: resolve(fixture, regression ? "regression.html" : "index.html") },
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.MESA_BENCH_PORT ?? 19502),
    strictPort: true,
    fs: { allow: [root, source, resolve(root, "../midnight")] },
  },
}));

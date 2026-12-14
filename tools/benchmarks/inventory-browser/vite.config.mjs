import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = process.cwd();
const fixture = resolve(root, "tools/benchmarks/inventory-browser");
const mock = resolve(fixture, "fixture-state.tsx");
export default defineConfig({
  root,
  cacheDir: process.env.INVENTORY_VITE_CACHE ?? "/tmp/midnight-inventory-vite",
  esbuild: { jsx: "automatic" },
  define: {
    "process.env": JSON.stringify({
      NODE_ENV: "development",
      NEXT_PUBLIC_LOCAL_MODE: "false",
    }),
  },
  resolve: {
    alias: [
      ...[
        "@/contexts/AuthContext",
        "@/contexts/CharacterContext",
        "@/contexts/CharacterSheetContext",
        "@/lib/firebase-auth",
        "@/services/power-service",
      ].map((find) => ({ find, replacement: mock })),
      { find: /^\.\/CharacterSheetContext$/, replacement: mock },
      { find: "@/services/repository/lazy-encounter-repo", replacement: resolve(fixture, "gear-lifecycle-session.tsx") },
      ...(process.env.INVENTORY_ENTITY_FIXTURE === "1" ? [{
        find: "@/services/repository/lazy-character-repo", replacement: resolve(fixture, "construct-companion-fixture.ts"),
      }] : []),
      { find: "@", replacement: resolve(root, "src") },
    ],
    dedupe: ["react", "react-dom"],
  },
  css: { postcss: root },
  server: {
    host: "127.0.0.1",
    port: 19715,
    strictPort: true,
    https: {
      key: readFileSync(process.env.INVENTORY_FIXTURE_TLS_KEY),
      cert: readFileSync(process.env.INVENTORY_FIXTURE_TLS_CERT),
    },
  },
  plugins: [
    {
      name: "synthetic-inventory-preview-images",
      configureServer(vite) {
        const jpg = readFileSync(process.env.INVENTORY_FIXTURE_JPEG);
        vite.middlewares.use((req, res, next) => {
          if (req.url?.startsWith("/fixture-broken-image/")) {
            res.statusCode = 404;
            return res.end("Synthetic missing cover");
          }
          if (!req.url?.startsWith("/fixture-image/")) return next();
          res.setHeader("Content-Type", "image/jpeg");
          res.end(jpg);
        });
      },
    },
  ],
});

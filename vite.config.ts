// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isLovableSandbox =
  process.env["LOVABLE_SANDBOX"] === "1" || !!process.env["DEV_SERVER__PROJECT_PATH"];

const compactJsonDataPlugin: Plugin = {
  name: "wortwerk-compact-json-data",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const rawUrl = String(req.url || "");
      const pathname = rawUrl.split("?")[0] || "";
      if (!pathname.startsWith("/src/data/") || !pathname.endsWith(".json")) {
        return next();
      }
      const filePath = path.resolve(process.cwd(), pathname.slice(1));
      if (
        !filePath.startsWith(path.resolve(process.cwd(), "src/data")) ||
        !fs.existsSync(filePath)
      ) {
        return next();
      }
      try {
        const compact = JSON.stringify(JSON.parse(fs.readFileSync(filePath, "utf8")));
        const body = `export default JSON.parse(${JSON.stringify(compact)});\n`;
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(body);
        return;
      } catch {
        return next();
      }
    });
  },
};

export default defineConfig({
  plugins: [compactJsonDataPlugin],
  vite: {
    server: {
      host: "0.0.0.0",
      port: 3000,
      warmup: {
        clientFiles: [
          "./src/routes/__root.tsx",
          "./src/routes/index.tsx",
          "./src/components/WortwerkApp.tsx",
        ],
      },
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/react-store",
        "@tanstack/router-core",
        "@tanstack/history",
        "seroval",
        "cookie-es",
        "class-variance-authority",
        "clsx",
        "tailwind-merge",
        "@radix-ui/react-slot",
        "lucide-react",
        "recharts",
      ],
    },
    ...(!isLovableSandbox
      ? {
          environments: {
            client: { build: { outDir: "dist" } },
            ssr: { build: { outDir: ".tanstack/build-server" } },
          },
        }
      : {}),
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    ...(!isLovableSandbox
      ? {
          spa: {
            enabled: true,
            prerender: {
              outputPath: "/index.html",
            },
          },
        }
      : {}),
  },
  ...(!isLovableSandbox ? { nitro: false } : {}),
});

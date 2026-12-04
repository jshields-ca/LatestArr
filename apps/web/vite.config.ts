import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Never inline fonts (#469). Vite inlines files under 4 KB as data: URIs,
 * which caught two tiny font subsets, and the server's Content Security
 * Policy allows fonts only from the app itself (and Google, for the email
 * preview). Other small files inline as usual.
 */
export function assetsInlineLimit(filePath: string): boolean | undefined {
  return /\.(woff2?|ttf|otf|eot)$/i.test(filePath) ? false : undefined;
}

/**
 * Adds a content hash to the icon and manifest links in index.html
 * (`/favicon.svg?v=1a2b3c4d`). Browsers keep a favicon for a long time,
 * keyed by its URL, so without this a new icon at the same URL never shows
 * for people who had the old one (the 0.12 rose tile outlived 0.13.0). The
 * hash changes only when the file does. Files in public/ are served as is,
 * so they can't be fingerprinted by Vite itself.
 */
export function versionIconLinks(html: string, publicDir: string): string {
  return html.replace(
    /(<link\b[^>]*\brel="(?:icon|apple-touch-icon|manifest)"[^>]*\bhref=")\/([^"?#]+)(")/g,
    (match, before: string, file: string, after: string) => {
      const filePath = path.join(publicDir, file);
      if (!existsSync(filePath)) return match;
      const hash = createHash("sha256").update(readFileSync(filePath)).digest("hex").slice(0, 8);
      return `${before}/${file}?v=${hash}${after}`;
    },
  );
}

function iconVersions(): Plugin {
  let publicDir = path.resolve(dirname, "public");
  return {
    name: "latestarr-icon-versions",
    configResolved(config) {
      if (config.publicDir) publicDir = config.publicDir;
    },
    transformIndexHtml: (html) => versionIconLinks(html, publicDir),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), iconVersions()],
  build: { assetsInlineLimit },
  resolve: {
    alias: {
      "@": path.resolve(dirname, "src"),
    },
  },
  server: {
    // apps/server and apps/web run as separate dev servers, so proxy the
    // backend's /api namespace through to it. Every backend route lives
    // under /api specifically so it can never collide with an SPA
    // client-side route of the same name (e.g. "/sources" the page vs.
    // "/sources" the endpoint) — see apps/server/src/app.ts.
    proxy: {
      // changeOrigin rewrites the outgoing Host header to match the target,
      // but leaves Origin as the browser's real (5173) value — which trips
      // the server's same-origin CSRF check (requireSameOrigin in
      // apps/server/src/http/require-same-origin.ts compares Origin's host
      // against Host) on every mutating request in local dev. Rewriting
      // Origin here too keeps that check meaningful in production (where
      // web and API really do share an origin) while not requiring a dev
      // special-case on the server itself.
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            proxyReq.setHeader("origin", "http://localhost:3000");
          });
        },
      },
    },
  },
});

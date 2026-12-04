import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { assetsInlineLimit, versionIconLinks } from "../vite.config";

// #469: an inlined font is a data: URI, which the app's Content Security
// Policy blocks, so fonts are always served as files.
describe("build: assetsInlineLimit", () => {
  it("never inlines a font, however small", () => {
    for (const file of ["plus-jakarta-sans-cyrillic-ext.woff2", "a.woff", "b.TTF", "c.otf"]) {
      expect(assetsInlineLimit(`/node_modules/x/files/${file}`)).toBe(false);
    }
  });

  it("leaves other files to Vite's own limit", () => {
    expect(assetsInlineLimit("/src/assets/logos/plex.svg")).toBeUndefined();
  });
});

// Browsers cache a favicon by its URL, so each icon link carries a hash of
// the file: a new icon gets a new URL and replaces the cached one.
describe("build: versionIconLinks", () => {
  // Vitest runs from apps/web (jsdom makes import.meta.url an http: URL).
  const publicDir = path.resolve("public");
  const hashOf = (file: string) =>
    createHash("sha256").update(readFileSync(`${publicDir}/${file}`)).digest("hex").slice(0, 8);

  it("adds a content hash to every icon and the manifest", () => {
    const html = [
      '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
      '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
      '<link rel="manifest" href="/manifest.webmanifest" />',
    ].join("\n");
    const out = versionIconLinks(html, publicDir);
    for (const file of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png", "manifest.webmanifest"]) {
      expect(out).toContain(`href="/${file}?v=${hashOf(file)}"`);
    }
  });

  it("leaves other links, and files that don't exist, alone", () => {
    const html = '<link rel="stylesheet" href="/x.css" /><link rel="icon" href="/missing.svg" />';
    expect(versionIconLinks(html, publicDir)).toBe(html);
  });
});

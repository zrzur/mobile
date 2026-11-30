import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { TYPE_SCALE, iconSize, radius, type } from "../tokens";

/**
 * Every screen draws with the shared tokens (src/theme/tokens.ts), like the
 * web's typeScale test: text takes a `variant`, corners a `radius.*`, icons
 * an `iconSize` step. A number is fine only when it is computed from a
 * layout (an avatar's size, a picture's height).
 */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ["__tests__", "i18n", "locales"].includes(entry.name) ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const ROOT = join(__dirname, "..", "..");
const FILES = sources(ROOT).filter((f) => !f.endsWith(join("theme", "tokens.ts")));
const read = (f: string) => readFileSync(f, "utf8");
const rel = (f: string) => f.slice(ROOT.length + 1);

describe("design tokens", () => {
  it("text uses a step of the type scale, not a size of its own", () => {
    const off: string[] = [];
    for (const file of FILES) {
      for (const m of read(file).matchAll(/<(AText|RText)\b[^<>]*?\b(size|line)=\{\s*\d/gs)) off.push(`${rel(file)}: ${m[0].slice(0, 60)}`);
    }
    expect(off).toEqual([]);
  });

  it("raw font sizes stay on the scale", () => {
    const off: string[] = [];
    for (const file of FILES) {
      for (const m of read(file).matchAll(/fontSize: ?(\d+(?:\.\d+)?)\b/g)) {
        if (!(TYPE_SCALE as readonly number[]).includes(Number(m[1]))) off.push(`${rel(file)}: ${m[1]}`);
      }
    }
    expect(off).toEqual([]);
  });

  it("corners use radius tokens", () => {
    const off: string[] = [];
    for (const file of FILES) {
      for (const m of read(file).matchAll(/\b((?<![sS]hadow)(?:border\w*Radius|Radius)): ?([1-9]\d*)\b/g)) off.push(`${rel(file)}: ${m[1]} ${m[2]}`);
      for (const m of read(file).matchAll(/\bradius=\{([1-9]\d*)\}/g)) off.push(`${rel(file)}: radius={${m[1]}}`);
    }
    expect(off).toEqual([]);
  });

  it("icons use a step of iconSize", () => {
    const off: string[] = [];
    for (const file of FILES) {
      for (const m of read(file).matchAll(/<Icon\b[^<>]*?\bsize=\{\s*\d+\s*\}/gs)) off.push(`${rel(file)}: ${m[0].slice(0, 60)}`);
    }
    expect(off).toEqual([]);
  });

  it("keeps the web's scales", () => {
    // controls 10, phone boxes 14, menu rows 8 (web phone tokens)
    expect([radius.md, radius.lg, radius.row]).toEqual([10, 14, 8]);
    for (const step of Object.values(type)) expect(TYPE_SCALE).toContain(step.size);
    expect(iconSize.menu).toBe(18);
  });
});

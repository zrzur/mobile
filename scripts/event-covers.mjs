#!/usr/bin/env node
// Draw the ready event covers (src/ui/events/eventCovers.ts, the web's
// eventCovers.tsx) as PNG files in assets/event-covers, at twice the size
// like the web's coverFile, so the phone uploads the same picture the web
// does. macOS only: AppKit reads the SVG.
//   node scripts/event-covers.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { COVER_HEIGHT, COVER_KINDS, coverSvg } from "../src/ui/events/eventCovers.ts";

const out = join(import.meta.dirname, "..", "assets", "event-covers");
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "event-covers-"));

const swift = `
import AppKit
let args = CommandLine.arguments
let image = NSImage(contentsOfFile: args[1])!
let width = Int(args[3])!, height = Int(args[4])!
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
image.draw(in: NSRect(x: 0, y: 0, width: width, height: height))
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
`;
const script = join(work, "draw.swift");
writeFileSync(script, swift);

for (const kind of COVER_KINDS) {
  const svg = join(work, `${kind}.svg`);
  // AppKit needs a size on the root to draw it at this scale
  writeFileSync(svg, coverSvg(kind).replace("<svg ", `<svg width="${COVER_HEIGHT * (16 / 9) * 2}" height="${COVER_HEIGHT * 2}" `));
  execFileSync("swift", [script, svg, join(out, `${kind}.png`), String(COVER_HEIGHT * (16 / 9) * 2), String(COVER_HEIGHT * 2)], { stdio: "inherit" });
}

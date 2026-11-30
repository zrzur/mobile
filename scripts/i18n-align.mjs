#!/usr/bin/env node
// Make the phone say exactly what the web says: for every message id the
// phone shares with the web, take the web's translation when the two
// differ (the web is the source of truth). Ids only the phone has keep
// their own translation. Dry run unless --write.
//
//   node scripts/i18n-align.mjs <web catalogs dir> [--write] [locales…]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

/** Unquote a PO string line */
function unquote(line) {
  return JSON.parse(line.trim());
}

/** Read a PO file into a map msgid -> msgstr (ignores contexts and plurals) */
function parsePo(text) {
  const map = new Map();
  let id = null;
  let str = null;
  let field = null;
  const flush = () => {
    if (id !== null && str !== null) map.set(id, str);
    id = str = field = null;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("msgid ")) {
      flush();
      id = unquote(line.slice(6));
      field = "id";
    } else if (line.startsWith("msgstr ")) {
      str = unquote(line.slice(7));
      field = "str";
    } else if (line.startsWith('"') && field) {
      if (field === "id") id += unquote(line);
      else str += unquote(line);
    } else if (line === "" || line.startsWith("#")) {
      if (line === "") flush();
      else field = null;
    }
  }
  flush();
  return map;
}

/** msgid (with "context\u0004" in front when it has one) -> msgstr, single-line entries */
function parseWithContext(text) {
  const map = new Map();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("msgid ") || line === 'msgid ""') continue;
    const prev = lines[i - 1]?.trim();
    const next = lines[i + 1]?.trim();
    if (!next?.startsWith("msgstr ")) continue;
    const ctx = prev?.startsWith("msgctxt ") ? JSON.parse(prev.slice(8)) + "\u0004" : "";
    const str = JSON.parse(next.slice(7));
    if (str) map.set(ctx + JSON.parse(line.slice(6)), str);
  }
  return map;
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const webDir = resolve(args.find((a) => !a.startsWith("--")) ?? "../web/packages/client/components/i18n/catalogs");
const locales = args.filter((a) => !a.startsWith("--")).slice(1);
const LOCALES = locales.length ? locales : ["ar", "de"];

const quote = (s) => JSON.stringify(s);

for (const locale of LOCALES) {
  const webFile = join(webDir, locale, "messages.po");
  if (!existsSync(webFile)) continue;
  const web = parseWithContext(readFileSync(webFile, "utf8"));
  const ownFile = resolve("src/i18n/locales", locale, "messages.po");
  const lines = readFileSync(ownFile, "utf8").split("\n");
  let changed = 0;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    // single-line msgid / msgstr pairs only (the catalogs are written that way)
    if (!line.startsWith("msgid ") || line === 'msgid ""') continue;
    const ctxLine = lines[i - 1]?.startsWith("msgctxt ") ? lines[i - 1] : undefined;
    const next = lines[i + 1];
    if (!next?.startsWith("msgstr ")) continue;
    const id = (ctxLine ? JSON.parse(ctxLine.slice(8)) + "\u0004" : "") + JSON.parse(line.slice(6));
    const mine = JSON.parse(next.slice(7));
    const theirs = web.get(id);
    if (theirs && theirs !== mine) {
      if (!write && changed < 12) console.log(`${locale}: ${id}\n   phone: ${mine}\n   web:   ${theirs}`);
      out.push(`msgstr ${quote(theirs)}`);
      i++;
      changed++;
    }
  }
  console.log(`${locale}: ${changed} differ from the web${write ? " (taken from the web)" : ""}`);
  if (write && changed) writeFileSync(ownFile, out.join("\n"));
}

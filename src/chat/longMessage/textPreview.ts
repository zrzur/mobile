/**
 * Reading a text attachment for its preview in a message (web:
 * elements/textPreview.ts, shown by chat/rich/TextPreview). Plain logic: the
 * decoding is written out here, so it does not depend on the phone's
 * JavaScript engine having TextDecoder for each encoding.
 */

/** What is known about an attachment before it is downloaded */
export interface TextFileFacts {
  metadata: { type: string };
  contentType?: string;
  filename?: string;
}

/** Lines shown before the preview is expanded */
export const PREVIEW_LINES = 6;

/** Most characters shown even when expanded; the rest is in the download */
export const PREVIEW_MAX_CHARS = 100_000;

/** Files up to this size load by themselves (a 4000-character message is
 * at most 16 kB); bigger ones wait for a tap, as do all while saving data */
export const AUTO_LOAD_MAX_BYTES = 512_000;

const TEXT_NAME = /\.(txt|text|log)$/i;

/**
 * Whether an attachment is shown as readable text. The file server marks
 * `text/plain` files as Text; one uploaded by a bot or another app may come
 * as a plain File with a `text/plain; charset=…` type or only a `.txt` name.
 */
export function isTextAttachment(file: TextFileFacts): boolean {
  if (file.metadata.type === "Text") return true;
  if (file.metadata.type !== "File") return false;
  const type = (file.contentType ?? "").toLowerCase();
  if (type.startsWith("text/plain")) return true;
  return TEXT_NAME.test(file.filename ?? "") && (type === "" || type === "application/octet-stream");
}

/**
 * Address of the file's text. The file server answers `/original` with a
 * redirect to `/{name}` (a relative one); asking for the name skips that step.
 */
export function textFileUrl(originalUrl: string, filename?: string): string {
  if (!filename || !originalUrl.endsWith("/original")) return originalUrl;
  return originalUrl.slice(0, -"original".length) + encodeURIComponent(filename);
}

/**
 * Whether an answer is a web page instead of the file (a sign-in or error
 * page, a captive portal): never shown as the text
 */
export function isWebPageAnswer(contentType: string | null, filename?: string): boolean {
  return /^text\/html\b/i.test(contentType ?? "") && !/\.html?$/i.test(filename ?? "");
}

const REPLACEMENT = 0xfffd;

/** Collects UTF-16 units and joins them in pieces (String.fromCharCode takes a limited number of arguments) */
function unitWriter() {
  const parts: string[] = [];
  let units: number[] = [];
  return {
    push(unit: number) {
      units.push(unit);
      if (units.length >= 8192) {
        parts.push(String.fromCharCode(...units));
        units = [];
      }
    },
    point(code: number) {
      if (code > 0xffff) {
        code -= 0x10000;
        this.push(0xd800 + (code >> 10));
        this.push(0xdc00 + (code & 0x3ff));
      } else this.push(code);
    },
    done() {
      if (units.length) parts.push(String.fromCharCode(...units));
      return parts.join("");
    },
  };
}

/** UTF-8, with the WHATWG rules for bad bytes: each broken sequence is one � */
function decodeUtf8(view: Uint8Array, from: number): string {
  const out = unitWriter();
  let i = from;
  while (i < view.length) {
    const b = view[i];
    if (b < 0x80) {
      out.push(b);
      i++;
      continue;
    }
    let need = 0;
    let code = 0;
    let low = 0x80;
    let high = 0xbf;
    if (b >= 0xc2 && b <= 0xdf) {
      need = 1;
      code = b & 0x1f;
    } else if (b >= 0xe0 && b <= 0xef) {
      need = 2;
      code = b & 0x0f;
      if (b === 0xe0) low = 0xa0;
      if (b === 0xed) high = 0x9f;
    } else if (b >= 0xf0 && b <= 0xf4) {
      need = 3;
      code = b & 0x07;
      if (b === 0xf0) low = 0x90;
      if (b === 0xf4) high = 0x8f;
    } else {
      out.push(REPLACEMENT);
      i++;
      continue;
    }
    i++;
    let ok = true;
    for (let k = 0; k < need; k++) {
      const c = view[i];
      if (i >= view.length || c < low || c > high) {
        ok = false;
        break;
      }
      code = (code << 6) | (c & 0x3f);
      low = 0x80;
      high = 0xbf;
      i++;
    }
    // a broken sequence: one �, and the byte that broke it is read again
    out.point(ok ? code : REPLACEMENT);
  }
  return out.done();
}

/** UTF-16 after its byte order mark; a lone half of a pair or an odd last byte is � */
function decodeUtf16(view: Uint8Array, littleEndian: boolean): string {
  const out = unitWriter();
  const count = view.length >> 1;
  const unit = (n: number) => (littleEndian ? view[2 * n] | (view[2 * n + 1] << 8) : (view[2 * n] << 8) | view[2 * n + 1]);
  for (let n = 1; n < count; n++) {
    const u = unit(n);
    if (u >= 0xd800 && u <= 0xdbff) {
      const next = n + 1 < count ? unit(n + 1) : -1;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out.push(u);
        out.push(next);
        n++;
      } else out.push(REPLACEMENT);
    } else if (u >= 0xdc00 && u <= 0xdfff) out.push(REPLACEMENT);
    else out.push(u);
  }
  if (view.length % 2) out.push(REPLACEMENT);
  return out.done();
}

/**
 * Text of a file: UTF-8 unless a byte order mark says UTF-16. Bytes that are
 * not valid text show as � instead of failing.
 */
export function decodeText(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view[0] === 0xff && view[1] === 0xfe) return decodeUtf16(view, true);
  if (view[0] === 0xfe && view[1] === 0xff) return decodeUtf16(view, false);
  // a UTF-8 byte order mark is dropped, as TextDecoder does
  const bom = view[0] === 0xef && view[1] === 0xbb && view[2] === 0xbf;
  return decodeUtf8(view, bom ? 3 : 0);
}

/** The preview of a text */
export interface TextPreview {
  /** The first lines, shown folded */
  head: string;
  /** The text shown unfolded (cut at PREVIEW_MAX_CHARS) */
  full: string;
  /** Number of lines in the whole text */
  lines: number;
  /** Whether unfolding shows more than the folded view */
  foldable: boolean;
  /** Whether the text is longer than what the preview shows */
  cut: boolean;
}

/** Split a text for its preview */
export function previewText(text: string, maxLines = PREVIEW_LINES): TextPreview {
  const normalised = text.replace(/\r\n?/g, "\n");
  // a final newline does not make one more line
  const all = normalised.replace(/\n$/, "").split("\n");
  const lines = all.length;
  const head = all.slice(0, maxLines).join("\n");
  const cut = normalised.length > PREVIEW_MAX_CHARS;
  let end = PREVIEW_MAX_CHARS;
  // never between the two halves of an emoji
  const last = normalised.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end--;
  const full = cut ? normalised.slice(0, end) : normalised;
  return {
    head,
    full,
    lines,
    // long single lines also wrap past the folded height
    foldable: lines > maxLines || head.length > maxLines * 80,
    cut,
  };
}

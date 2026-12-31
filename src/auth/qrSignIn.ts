/**
 * Signing the Zrzur app on a computer in by scanning its QR code with this
 * phone (proposal 0058 D2). The computer starts a QR handoff and shows
 * `zrzur://qr-sign-in?code=<code>` as a QR, with a two-digit number beside
 * it; the phone reads which computer asks, offers three numbers, and allows
 * the handoff with the one the person picks. A wrong pick ends the handoff
 * on the server: the computer shows a new code.
 *
 * Server: POST /auth/session/handoff (qr), GET /auth/session/handoff/<code>,
 * POST /auth/session/handoff/<code>/allow { number }.
 */

/** Handoff codes as the server makes them: 24 of A–Z, a–z, 0–9, `_`, `-` */
const RE_CODE = /^[A-Za-z0-9_-]{24}$/;

export function isHandoffCode(code: string | undefined | null): code is string {
  return typeof code === "string" && RE_CODE.test(code);
}

/**
 * The code in a scanned QR, or undefined for anything else. Only the exact
 * link the computer shows is taken (`zrzur://qr-sign-in?code=…`); web
 * addresses, other app links and loose text are never opened from here.
 */
export function codeFromScan(data: string | undefined | null): string | undefined {
  if (typeof data !== "string") return undefined;
  const found = /^zrzur:\/\/qr-sign-in\/?\?code=([^&#\s]+)$/i.exec(data.trim());
  const code = found?.[1];
  return isHandoffCode(code) ? code : undefined;
}

/**
 * The approval screen. It takes no code from its address: only a code this
 * app's own scanner read a moment ago (handScannedCode) ever reaches it, so
 * a link someone sends (chat, a web page, another app) can never open an
 * approval; links open the scanner only (security review 2026-12-22).
 */
export const APPROVAL_HREF = "/qr-sign-in/approve";

/** How long a scanned code waits for the approval screen to open */
const SCAN_HAND_MS = 30_000;

let scanned: { code: string; at: number } | undefined;

/** The scanner hands the code it read to the approval screen, in memory only */
export function handScannedCode(code: string, now = Date.now()) {
  scanned = isHandoffCode(code) ? { code, at: now } : undefined;
}

/** The approval screen takes the scanned code, once; undefined otherwise */
export function takeScannedCode(now = Date.now()): string | undefined {
  const value = scanned;
  scanned = undefined;
  if (!value || now - value.at > SCAN_HAND_MS || now < value.at) return undefined;
  return value.code;
}

/** Which computer asks: a QR handoff names only its platform (the server refuses free text) */
export type QrPlatform = "windows" | "macos" | "linux";

/** The platform's own name, as people know it (not translated) */
export function platformLabel(platform: QrPlatform): string {
  return platform === "windows" ? "Windows" : platform === "macos" ? "macOS" : "Linux";
}

/** GET /auth/session/handoff/<code> as the phone reads it */
export type QrRequest = {
  /** The computer's platform; the screen writes its own translated line from it */
  platform: QrPlatform;
  /** Asked from the network this phone is on (a hint, never a rule here) */
  sameNetwork: boolean;
  /** Three numbers, one of them on the computer's screen */
  choices: number[];
};

/**
 * The server's answer read safely. A handoff with no choices is not a QR one
 * (Zrzur Voice asks through its own page): undefined, never shown here.
 */
export function readRequest(raw: unknown): QrRequest | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as { platform?: unknown; same_network?: unknown; choices?: unknown };
  const platform = value.platform;
  if (platform !== "windows" && platform !== "macos" && platform !== "linux") return undefined;
  if (!Array.isArray(value.choices) || value.choices.length !== 3) return undefined;
  const choices = value.choices.filter((n): n is number => Number.isInteger(n) && n >= 10 && n <= 99);
  if (choices.length !== 3 || new Set(choices).size !== 3) return undefined;
  return { platform, sameNetwork: value.same_network === true, choices };
}

/** How an Allow ended, for the words on the screen */
export type AllowFailure = "expired" | "wrong-number" | "not-allowed" | "uncertain" | "other";

/** The handoff read again after a refusal: still waiting, gone (NotFound), or not known (no answer) */
export type HandoffLook = "there" | "gone" | "unknown";

/**
 * Read the server's refusal: NotFound means the code ran out or was used.
 * InvalidOperation is a wrong number (the server then ends the handoff) or
 * an account that may not hand off yet (e-mail not confirmed, the handoff
 * stays): `look` says which, from reading the handoff again; only NotFound
 * there means it is gone. No answer at all (`type` undefined: the network)
 * or no answer to the second read leaves it unknown whether the computer was
 * signed in: the screen points to Sessions (security re-check N4).
 */
export function allowFailure(type: string | undefined, look: HandoffLook): AllowFailure {
  if (type === "NotFound") return "expired";
  if (type === undefined) return "uncertain";
  if (type === "InvalidOperation") return look === "there" ? "not-allowed" : look === "gone" ? "wrong-number" : "uncertain";
  return "other";
}

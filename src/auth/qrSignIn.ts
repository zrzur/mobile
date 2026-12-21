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

/** The app's screen for a code (the deep link and the scanner both go here) */
export function approvalHref(code: string): string {
  return `/qr-sign-in/${code}`;
}

/** GET /auth/session/handoff/<code> as the phone reads it */
export type QrRequest = {
  /** The session name the computer asks for ("Zrzur on Windows") */
  name: string;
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
  const value = raw as { name?: unknown; same_network?: unknown; choices?: unknown };
  if (typeof value.name !== "string" || !value.name.trim()) return undefined;
  if (!Array.isArray(value.choices) || value.choices.length !== 3) return undefined;
  const choices = value.choices.filter((n): n is number => Number.isInteger(n) && n >= 10 && n <= 99);
  if (choices.length !== 3 || new Set(choices).size !== 3) return undefined;
  return { name: value.name.trim().slice(0, 64), sameNetwork: value.same_network === true, choices };
}

/** How an Allow ended, for the words on the screen */
export type AllowFailure = "expired" | "wrong-number" | "not-allowed" | "other";

/**
 * Read the server's refusal: NotFound means the code ran out or was used;
 * InvalidOperation after a pick is a wrong number (the handoff is gone) or an
 * account that may not hand off (e-mail not confirmed).
 */
export function allowFailure(type: string | undefined, picked: boolean): AllowFailure {
  if (type === "NotFound") return "expired";
  if (type === "InvalidOperation") return picked ? "wrong-number" : "not-allowed";
  return "other";
}

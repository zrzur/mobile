import { jsonFile } from "@/chat/persist";

/**
 * The server's root document (`GET /`: features, WebSocket address, limits),
 * kept from the last start. The client is made with it, so the live
 * connection opens at once instead of after one more round trip; the real
 * document is still fetched in the background and saved for next time.
 * Kept per API address; a damaged or foreign entry counts as none.
 */
type Saved = { apiUrl: string; config: unknown } | null;

const file = jsonFile<Saved>("server-config.json", (raw) => {
  const v = raw as { apiUrl?: unknown; config?: unknown } | null | undefined;
  if (!v || typeof v.apiUrl !== "string" || !v.config || typeof v.config !== "object") return null;
  const ws = (v.config as { ws?: unknown }).ws;
  return typeof ws === "string" && ws ? { apiUrl: v.apiUrl, config: v.config } : null;
});

let saved: Saved = null;
// read as soon as the app loads: by the time someone is signed in it is there
const reading = file.read().then((value) => {
  saved = value;
});

/** The kept root document for this API, if the read has finished */
export function cachedConfig(apiUrl: string): unknown {
  return saved && saved.apiUrl === apiUrl ? saved.config : undefined;
}

/** Wait for the kept document (a few milliseconds from disk) */
export function configReady(): Promise<void> {
  return reading;
}

/** Keep the document the server just sent */
export function saveConfig(apiUrl: string, config: unknown) {
  saved = { apiUrl, config };
  file.write(saved, 1000);
}

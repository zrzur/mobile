/**
 * Mentions in the message box as people read them (web: the box shows a
 * pill, not the code). A picked `<@id>` shows as `@Name`, `<#id>` as
 * `#channel`, a role `<%id>` (or `<@&id>`) as `@role`; the box remembers what
 * each name stands for and turns it back into the code when the message is
 * sent or kept as a draft. A name nobody picked stays plain text.
 */

const ULID = "[0-9A-HJKMNP-TV-Z]{26}";
const TOKEN = new RegExp(`<(@&|@|#|%)(${ULID})>`, "g");

export type MentionNames = {
  user: (id: string) => string | undefined;
  channel: (id: string) => string | undefined;
  role: (id: string) => string | undefined;
};

/** Codes in `text` as names; `found` gets each name and the code it stands for */
export function toDisplay(text: string, names: MentionNames, found: Map<string, string>): string {
  return text.replace(TOKEN, (token, kind: string, id: string) => {
    const name = kind === "#" ? names.channel(id) : kind === "@" ? names.user(id) : names.role(id);
    if (!name) return token;
    const shown = `${kind === "#" ? "#" : "@"}${name}`;
    found.set(shown, token);
    return shown;
  });
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Names back into codes, longest first, only where a name ends (`@Ann` is not `@Anna`) */
export function toWire(text: string, found: ReadonlyMap<string, string>): string {
  if (!found.size) return text;
  const shown = [...found.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${shown.map(escape).join("|")})(?![\\p{L}\\p{N}_])`, "gu");
  return text.replace(pattern, (name) => found.get(name) ?? name);
}

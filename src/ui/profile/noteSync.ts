/**
 * Private notes about people, kept with the account (`/users/<id>/note`) so
 * they are the same on every device (web profileNoteSync, Zrzur 26.5). Notes
 * written before the server kept them live on this phone; the first time a
 * profile opens, such a note moves to the account once and leaves the phone.
 *
 * A server without the notes API (an older self-hosted one) answers with an
 * error: the note then stays on this phone, as before.
 */
import type { KeyValueStore } from "@/lib/secureStorage";

/** Longest note, as the server allows */
export const MAX_NOTE = 256;

type RawApi = {
  get(path: string): Promise<unknown>;
  put(path: string, body?: object): Promise<unknown>;
};

/** Where a note was kept before the server kept notes */
export const localNoteKey = (me: string | undefined, them: string) => `zrzur.note.${me ?? "me"}.${them}`;

async function readLocal(store: KeyValueStore, key: string) {
  try {
    return (await store.get(key)) ?? "";
  } catch {
    return "";
  }
}

/** The phone's own copy, for a server that keeps no notes */
export async function writeLocalNote(store: KeyValueStore, key: string, text: string) {
  try {
    if (text.trim()) await store.set(key, text);
    else await store.remove(key);
  } catch {
    // nothing kept: the note lasts while the profile is open
  }
}

async function removeLocal(store: KeyValueStore, key: string) {
  try {
    await store.remove(key);
  } catch {
    // nothing kept, nothing to remove
  }
}

/** Save the note with the account; returns what the server kept */
export async function saveNote(api: unknown, them: string, note: string) {
  const answer = (await (api as RawApi).put(`/users/${encodeURIComponent(them)}/note`, {
    note: note.slice(0, MAX_NOTE),
  })) as { note?: string } | undefined;
  return answer?.note ?? note;
}

/**
 * The note to show for this person, with the account's note first. Returns
 * `synced: false` when the server keeps no notes (the phone's note then).
 */
export async function loadNote(
  api: unknown,
  store: KeyValueStore,
  me: string | undefined,
  them: string,
): Promise<{ note: string; synced: boolean }> {
  const key = localNoteKey(me, them);
  const local = await readLocal(store, key);

  let server: string;
  try {
    const answer = (await (api as RawApi).get(`/users/${encodeURIComponent(them)}/note`)) as { note?: string } | undefined;
    server = answer?.note ?? "";
  } catch {
    return { note: local, synced: false };
  }

  if (server) {
    // the account's note is the one: the old copy here is not needed
    if (local) await removeLocal(store, key);
    return { note: server, synced: true };
  }

  if (local.trim()) {
    // one-time move of the note written before the server kept notes
    try {
      const saved = await saveNote(api, them, local);
      await removeLocal(store, key);
      return { note: saved, synced: true };
    } catch {
      return { note: local, synced: false };
    }
  }

  return { note: "", synced: true };
}

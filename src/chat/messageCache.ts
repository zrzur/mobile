import { Directory, File, Paths } from "expo-file-system";

/**
 * The newest page of the channels opened lately, kept on the phone so a
 * channel opens with its messages at once, before the network answers (as
 * Discord does for its recent channels). The fresh page from the server
 * then takes their place, edits and deletions included. Belongs to one
 * account: another account starts empty, and signing out clears it.
 *
 * On disk: a folder with one small index (owner, channel → saved at) and
 * one file per channel, so saving a page writes that channel and the index
 * only, never the whole cache. The older single message-cache.json is read
 * once and split into the folder.
 */

/** A page as the API sends it (`include_users`) */
export type RawPage = { messages: { _id: string }[]; users: { _id: string }[]; members?: { _id: { user: string; server: string } }[] };

type Stamp = { at: number };
type Index = { owner?: string; channels: Record<string, Stamp> };

/** How many channels and messages a channel are kept */
export const CACHE_CHANNELS = 30;
export const CACHE_MESSAGES = 50;

/** The pause before a page and the index are written (the last value wins) */
const WRITE_DELAY = 1500;
const FOLDER = "message-cache";
const INDEX = "index.json";
const LEGACY = "message-cache.json";

const empty = (): Index => ({ channels: {} });

function isPage(page: unknown): page is RawPage {
  const p = page as RawPage | undefined;
  return !!p && typeof p === "object" && Array.isArray(p.messages) && Array.isArray(p.users);
}

function cleanIndex(raw: unknown): Index {
  if (!raw || typeof raw !== "object") return empty();
  const v = raw as Partial<Index>;
  const channels: Record<string, Stamp> = {};
  for (const [id, stamp] of Object.entries(v.channels ?? {})) if (typeof (stamp as Stamp | undefined)?.at === "number") channels[id] = { at: (stamp as Stamp).at };
  return { owner: typeof v.owner === "string" ? v.owner : undefined, channels };
}

/** The old single file: { owner, channels: { id: { at, page } } } */
function cleanLegacy(raw: unknown): { owner?: string; channels: Record<string, Stamp & { page: RawPage }> } {
  if (!raw || typeof raw !== "object") return { channels: {} };
  const v = raw as { owner?: unknown; channels?: Record<string, { at?: unknown; page?: unknown }> };
  const channels: Record<string, Stamp & { page: RawPage }> = {};
  for (const [id, entry] of Object.entries(v.channels ?? {})) if (typeof entry?.at === "number" && isPage(entry.page)) channels[id] = { at: entry.at, page: entry.page };
  return { owner: typeof v.owner === "string" ? v.owner : undefined, channels };
}

/** Keep the newest `CACHE_CHANNELS` channels; pure, tested */
export function pruneChannels<T extends Stamp>(channels: Record<string, T>, keep = CACHE_CHANNELS): Record<string, T> {
  const ids = Object.keys(channels).sort((a, b) => channels[b].at - channels[a].at);
  return Object.fromEntries(ids.slice(0, keep).map((id) => [id, channels[id]]));
}

/** A channel's file name (ids are ULIDs; anything else is made safe) */
export const pageFileName = (channelId: string) => `${channelId.replace(/[^A-Za-z0-9_-]/g, "_")}.json`;

let folder: Directory | undefined;
const dir = () => (folder ??= new Directory(Paths.document, FOLDER));
const fileIn = (name: string) => new File(dir(), name);

/**
 * Read a JSON file; `open` makes the File inside the try, because the folder
 * itself can throw where there is no file system (the web build: Paths.document
 * is not available there)
 */
async function readJson(open: () => File): Promise<unknown> {
  try {
    const file = open();
    if (!file.exists) return undefined;
    return JSON.parse(await file.text());
  } catch {
    return undefined;
  }
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** Write a file in the folder soon; a later value for the same file within the pause wins */
function writeSoon(name: string, value: () => unknown, delay = WRITE_DELAY) {
  const old = timers.get(name);
  if (old) clearTimeout(old);
  timers.set(
    name,
    setTimeout(() => {
      timers.delete(name);
      try {
        const d = dir();
        if (!d.exists) d.create({ intermediates: true, idempotent: true });
        const f = fileIn(name);
        if (!f.exists) f.create();
        void f.write(JSON.stringify(value())).catch(() => {});
      } catch {
        // it just won't persist this time
      }
    }, delay),
  );
}

function removeSoon(name: string) {
  const old = timers.get(name);
  if (old) clearTimeout(old);
  timers.delete(name);
  try {
    const f = fileIn(name);
    if (f.exists) f.delete();
  } catch {
    // a stray file is harmless: the index no longer names it
  }
}

let index: Index | undefined;
let reading: Promise<Index> | undefined;
/** Pages read or saved this run (at most CACHE_CHANNELS) */
const pages = new Map<string, RawPage>();
/** Bumped by a clear, so a read that was under way can't bring old data back */
let generation = 0;

async function readIndex(): Promise<Index> {
  const at = generation;
  const saved = await readJson(() => fileIn(INDEX));
  if (saved !== undefined) return cleanIndex(saved);
  // the old single file: split it into the folder once, then remove it
  let legacyFile: File | undefined;
  const legacy = cleanLegacy(await readJson(() => (legacyFile = new File(Paths.document, LEGACY))));
  // signed out meanwhile: the clear has removed it
  if (at !== generation) return empty();
  const kept = pruneChannels(legacy.channels);
  const next: Index = { owner: legacy.owner, channels: {} };
  for (const [id, entry] of Object.entries(kept)) {
    next.channels[id] = { at: entry.at };
    pages.set(id, entry.page);
    writeSoon(pageFileName(id), () => entry.page, 0);
  }
  if (Object.keys(next.channels).length) writeSoon(INDEX, () => index ?? next, 0);
  try {
    if (legacyFile?.exists) legacyFile.delete();
  } catch {
    // read again next time; harmless
  }
  return next;
}

async function load(): Promise<Index> {
  if (index) return index;
  const at = generation;
  reading ??= readIndex().then((saved) => {
    if (at !== generation) return (index ??= empty());
    return (index ??= saved);
  });
  return reading;
}

/** The last page saved for a channel, for this account */
export async function cachedPage(owner: string, channelId: string): Promise<RawPage | undefined> {
  const saved = await load();
  if (saved.owner !== owner || !saved.channels[channelId]) return undefined;
  const known = pages.get(channelId);
  if (known) return known;
  const at = generation;
  const page = await readJson(() => fileIn(pageFileName(channelId)));
  if (at !== generation || !isPage(page) || !index?.channels[channelId]) return undefined;
  pages.set(channelId, page);
  return page;
}

/** Save the newest page of a channel (only the newest `CACHE_MESSAGES` and their people) */
export async function savePage(owner: string, channelId: string, page: RawPage) {
  const saved = await load();
  if (saved.owner !== owner) {
    // another account: forget the last one's pages
    for (const id of Object.keys(saved.channels)) removeSoon(pageFileName(id));
    pages.clear();
    saved.channels = {};
    saved.owner = owner;
  }
  const messages = page.messages.slice(0, CACHE_MESSAGES);
  const authors = new Set(messages.map((m) => (m as { author?: string }).author));
  const kept: RawPage = { messages, users: page.users.filter((u) => authors.has(u._id)), members: page.members?.filter((m) => authors.has(m._id.user)) };
  const channels = pruneChannels({ ...saved.channels, [channelId]: { at: Date.now() } });
  for (const id of Object.keys(saved.channels))
    if (!channels[id]) {
      removeSoon(pageFileName(id));
      pages.delete(id);
    }
  saved.channels = channels;
  pages.set(channelId, kept);
  writeSoon(pageFileName(channelId), () => kept);
  writeSoon(INDEX, () => index);
}

/** The start-up copy of the account's servers, channels and people (client/startSnapshot.ts) */
const START = "start.json";

/** The saved start-up copy, when it belongs to `owner` */
export async function cachedStart(owner: string): Promise<unknown> {
  const at = generation;
  const saved = (await readJson(() => fileIn(START))) as { owner?: unknown; data?: unknown } | undefined;
  if (at !== generation || !saved || saved.owner !== owner) return undefined;
  return saved.data;
}

/** Keep the start-up copy (written a few seconds later, off the busy start) */
export function saveStart(owner: string, data: () => unknown) {
  writeSoon(START, () => ({ owner, data: data() }), 4000);
}

/** Forget everything (signing out) */
export function clearMessageCache() {
  generation++;
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  pages.clear();
  index = empty();
  reading = undefined;
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {
    // the empty index below still hides whatever is left
    writeSoon(INDEX, () => empty(), 0);
  }
  try {
    const legacy = new File(Paths.document, LEGACY);
    if (legacy.exists) legacy.delete();
  } catch {
    // nothing to do
  }
}

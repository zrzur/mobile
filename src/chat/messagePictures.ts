/**
 * Pictures of a message: where each is fetched from, and getting them ready
 * before a message that just arrived is shown (web messagePictures.ts).
 *
 * A game bot posts a new board picture with every move. Each new message
 * used to show its empty, field-coloured box first and the picture a moment
 * later. Now a message from someone else that arrives while the newest
 * messages are loaded waits until its pictures are fetched (at most
 * `READY_WAIT_MS`), in the order the messages came, and is never shown when
 * it was deleted meanwhile (`createArrivals`). An edited message keeps its
 * previous pictures until the new ones are ready (`useSettled`). A picture
 * already fetched shows at once, without the box or the fade (`isPictureReady`).
 */

/** The longest a message waits for its pictures before it shows anyway */
export const READY_WAIT_MS = 1500;

/** What a picture's address is made from (the SDK's `File`) */
export interface PictureFile {
  id?: string;
  filename?: string;
  metadata?: { type?: string; animated?: boolean | null };
  createFileURL?(): string | undefined;
}

/**
 * Address of a picture in a message. The plain file address answers an
 * animated picture with a redirect that nothing may store: an animated one
 * is fetched from its final address (`<file>/<encoded file name>`) straight
 * away. A still picture keeps the preview the server makes.
 */
export function messagePictureUrl(file: PictureFile): string | undefined {
  const base = file.createFileURL?.();
  if (!base) return;
  if (file.metadata?.type === "Image" && file.metadata.animated === true && file.filename) {
    return `${base}/${encodeURIComponent(file.filename)}`;
  }
  return base;
}

/** A message's embed, as far as its pictures go (the SDK's embed classes) */
export interface EmbedWithPictures {
  type: string;
  media?: PictureFile;
  thumbnail?: PictureFile;
  proxiedURL?: string;
  proxiedImageURL?: string;
  proxiedThumbnailURL?: string;
  image?: { proxiedURL?: string };
}

/** The parts of a message that can carry pictures */
export interface MessageWithPictures {
  attachments?: readonly PictureFile[];
  embeds?: readonly EmbedWithPictures[];
}

/**
 * Addresses of every picture a message shows: picture attachments, the
 * uploaded picture and thumbnail of a bot's embed, linked pictures and the
 * pictures of link previews. Small icons are left out.
 */
export function pictureUrlsOf(message: MessageWithPictures): string[] {
  const urls: (string | undefined)[] = [];
  for (const file of message.attachments ?? []) {
    if (file.metadata?.type === "Image") urls.push(messagePictureUrl(file));
  }
  for (const embed of message.embeds ?? []) {
    switch (embed.type) {
      case "Text":
        if (embed.media?.metadata?.type === "Image") urls.push(messagePictureUrl(embed.media));
        if (embed.thumbnail) urls.push(embed.thumbnail.createFileURL?.());
        urls.push(embed.proxiedImageURL, embed.proxiedThumbnailURL);
        break;
      case "Image":
        urls.push(embed.proxiedURL);
        break;
      case "Website":
        urls.push(embed.image?.proxiedURL);
        break;
    }
  }
  return [...new Set(urls.filter((url): url is string => !!url))];
}

/** Fetches one picture into the image cache; true when it came */
export type PictureLoader = (url: string) => Promise<unknown>;

/** Pictures fetched in this session: drawn at once, no box, no fade */
const ready = new Set<string>();
/** Pictures being fetched, kept so a second ask shares the first */
const pending = new Map<string, Promise<unknown>>();

export function isPictureReady(url: string | undefined) {
  return !!url && ready.has(url);
}

/** A picture drawn on screen is in the image cache from then on */
export function markPictureReady(url: string | undefined) {
  if (url) remember(url);
}

/** At most this many addresses are remembered; the oldest go first */
const READY_MAX = 2000;
function remember(url: string) {
  ready.delete(url);
  ready.add(url);
  if (ready.size > READY_MAX) ready.delete(ready.values().next().value as string);
}

/**
 * expo-image's prefetch into memory and disk. Missing on some builds (the
 * web build, Jest): then nothing waits.
 */
const expoLoader: PictureLoader = async (url) => {
  let prefetch: ((urls: string, policy?: "memory-disk") => Promise<boolean>) | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const image = (require("expo-image") as { Image?: { prefetch?: unknown } }).Image;
    if (typeof image?.prefetch === "function") prefetch = image.prefetch.bind(image) as typeof prefetch;
  } catch {
    prefetch = undefined;
  }
  if (!prefetch) return false;
  return prefetch(url, "memory-disk");
};

/**
 * Get these pictures ready to draw, for at most `wait` ms. Never fails: a
 * picture that can't be fetched shows its own failure when drawn.
 */
export function readyPictures(urls: string[], wait = READY_WAIT_MS, load: PictureLoader = expoLoader): Promise<void> {
  const fresh = urls.filter((url) => !ready.has(url));
  if (!fresh.length) return Promise.resolve();

  const all = Promise.all(
    fresh.map((url) => {
      let job = pending.get(url);
      if (!job) {
        job = Promise.resolve()
          .then(() => load(url))
          .then((ok) => {
            if (ok !== false) remember(url);
          })
          .catch(() => undefined)
          .finally(() => pending.delete(url));
        pending.set(url, job);
      }
      return job;
    }),
  ).then(() => undefined);

  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, wait);
    void all.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * New messages in the order they came: one with pictures waits for them
 * (`ready`), one that arrives meanwhile waits behind it, and one deleted
 * while it waits is never shown.
 */
export function createArrivals() {
  const waiting = new Set<string>();
  let chain: Promise<void> = Promise.resolve();
  return {
    /** Show this message once `ready` settles (at once when nothing waits) */
    arrive(id: string, ready: Promise<void> | undefined, show: () => void) {
      if (!ready && !waiting.size) {
        show();
        return;
      }
      waiting.add(id);
      const done = ready ?? Promise.resolve();
      chain = chain
        .then(() => done)
        .then(() => {
          // deleted while it waited: never shown
          if (waiting.delete(id)) show();
        })
        .catch(() => undefined);
    },
    /** The message was deleted: drop it if it still waits */
    drop(id: string) {
      return waiting.delete(id);
    },
    /** Everything waiting is forgotten (another channel opened) */
    clear() {
      waiting.clear();
    },
    get waiting() {
      return waiting.size;
    },
  };
}

/** Tests only */
export function resetPictures() {
  ready.clear();
  pending.clear();
}

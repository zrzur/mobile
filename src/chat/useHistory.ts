import type { Channel, Client, Message } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useRef, useState } from "react";
import { batch } from "solid-js";

import { useClient, useLiveStatus } from "@/client/ClientProvider";
import { secureStorage } from "@/lib/secureStorage";
import { type Emitter, useSdkEvent } from "@/sdk/bridge";
import { readPrefs, SAVE_DATA_DEFAULTS, SAVE_DATA_KEY } from "@/ui/settings/user/userPrefs";
import { clearMark, markEnter, markExit } from "@/ui/kit/useMotion";

import { keptMessageIds } from "./keep";
import { type RawPage, cachedPage, savePage } from "./messageCache";
import { createArrivals, type MessageWithPictures, pictureUrlsOf, readyPictures } from "./messagePictures";
import { addLive, addNewer, addOlder, catchUp, emptyWindow, fromLatest, fromNearby, type HistoryWindow, landingId, PAGE, removeId } from "./history";
import { holdChannel } from "./release";

type MessageEvents = {
  messageCreate: [message: Message];
  messageDelete: [message: { id: string; channelId: string }];
};

const MAX = 400;
const ids = (list: Message[]) => list.map((m) => m.id);

/**
 * Put a raw page into the client's store. A message the store already has
 * (from the phone's cache, or an older visit) takes the fresh copy, so edits
 * made meanwhile show; the SDK's own getOrCreate would keep the old one.
 */
function hydratePage(client: Client, page: RawPage, fresh: boolean): string[] {
  type Store = { has(id: string): boolean; isPartial(id: string): boolean; getOrCreate(id: unknown, data: unknown): unknown; hydrate(type: string, context: unknown, data: unknown): unknown; updateUnderlyingObject(id: string, value: unknown): void };
  const messages = client.messages as unknown as Store;
  const users = client.users as unknown as Store;
  const members = client.serverMembers as unknown as Store;
  return batch(() => {
    for (const u of page.users) users.getOrCreate(u._id, u);
    for (const m of page.members ?? []) members.getOrCreate(m._id, m);
    return page.messages.map((m) => {
      if (fresh && messages.has(m._id) && !messages.isPartial(m._id)) messages.updateUnderlyingObject(m._id, messages.hydrate("message", client, m));
      else messages.getOrCreate(m._id, m);
      return m._id;
    });
  });
}

/**
 * The newest page asked for before the channel is known: a channel opened
 * straight after start (a notification, a link, the last place) used to wait
 * for the gateway's Ready before its messages were even requested. The page
 * only needs the channel's id; the answer waits here until the screen has
 * its channel. Kept 15 s at most.
 */
const early = new Map<string, { at: number; page: Promise<RawPage> }>();
const EARLY_MS = 15_000;

export function prefetchLatest(client: Client, channelId: string) {
  const kept = early.get(channelId);
  if (kept && Date.now() - kept.at < EARLY_MS) return;
  const page = client.api.get(`/channels/${channelId}/messages` as never, { limit: PAGE, sort: "Latest", include_users: true } as never) as unknown as Promise<RawPage>;
  page.catch(() => early.delete(channelId));
  early.set(channelId, { at: Date.now(), page });
}

function takeEarly(channelId: string): Promise<RawPage> | undefined {
  const kept = early.get(channelId);
  early.delete(channelId);
  return kept && Date.now() - kept.at < EARLY_MS ? kept.page : undefined;
}

async function fetchPage(client: Client, channel: Channel, target?: string): Promise<{ win: HistoryWindow; landing?: string }> {
  if (target) {
    const { messages } = await channel.fetchMessagesWithUsers({ nearby: target, limit: PAGE });
    const win = fromNearby(ids(messages), target, PAGE);
    return { win, landing: landingId(win, target) };
  }
  // the newest page, read raw so the phone can keep a copy for next time
  const page = (await (takeEarly(channel.id) ?? client.api.get(`/channels/${channel.id}/messages` as never, { limit: PAGE, sort: "Latest", include_users: true } as never))) as unknown as RawPage;
  const owner = client.user?.id;
  if (owner) void savePage(owner, channel.id, page);
  return { win: fromLatest(hydratePage(client, page, true), PAGE) };
}

/** The newest page as the phone last saw it, for an instant first frame */
async function cachedWindow(client: Client, channel: Channel): Promise<HistoryWindow | undefined> {
  const owner = client.user?.id;
  if (!owner) return undefined;
  const page = await cachedPage(owner, channel.id);
  if (!page?.messages.length) return undefined;
  return fromLatest(hydratePage(client, page, false), PAGE);
}

/**
 * A channel's history (web: history/controller.ts): the newest page, or
 * the page around one message; older and newer pages on demand; new
 * messages from the gateway while the present is loaded. At most 400
 * messages stay in memory.
 */
export function useHistory(channel: Channel | undefined, around?: string) {
  const client = useClient();
  const [win, setWin] = useState<HistoryWindow>(emptyWindow);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const winRef = useRef(win);
  useEffect(() => {
    winRef.current = win;
  });

  /** Load the newest page, or the page around `target`; answers the id it lands on */
  const load = useCallback(
    async (target?: string): Promise<string | undefined> => {
      if (!channel) return;
      busy.current = true;
      try {
        const page = await fetchPage(client, channel, target);
        setWin(page.win);
        setError(null);
        return page.landing;
      } catch (err) {
        setError(err);
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [channel, client],
  );

  // first load: the newest page, or around the message the link points at
  const [landed, setLanded] = useState<string>();
  useEffect(() => {
    if (!channel) return;
    let alive = true;
    busy.current = true;
    // the saved copy first (no link target): the channel opens with its messages at once
    if (!around)
      void cachedWindow(client, channel)
        .then((cached) => {
          if (!alive || !cached || winRef.current.ids.length) return;
          setWin(cached);
          setLoading(false);
        })
        .catch(() => {});
    fetchPage(client, channel, around)
      .then((page) => {
        if (!alive) return;
        setWin(page.win);
        setError(null);
        if (page.landing) setLanded(page.landing);
      })
      .catch((err) => alive && setError(err))
      .finally(() => {
        busy.current = false;
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [channel, around, client]);

  /**
   * The page before the oldest loaded message, asked for as soon as the
   * last one came (Discord reads ahead): scrolling up usually meets it
   * already here, so the list grows above the reader without a wait.
   */
  const ahead = useRef<{ before: string; page: Promise<Message[]> } | undefined>(undefined);
  useEffect(() => {
    ahead.current = undefined;
  }, [channel]);
  const readAhead = useCallback(
    (before: string) => {
      if (!channel || ahead.current?.before === before) return;
      const page = channel.fetchMessagesWithUsers({ limit: PAGE, before, sort: "Latest" }).then((r) => r.messages);
      page.catch(() => {
        if (ahead.current?.page === page) ahead.current = undefined;
      });
      ahead.current = { before, page };
    },
    [channel],
  );

  /** The reader started scrolling: have the page above ready before they get there */
  const prepareOlder = useCallback(() => {
    const w = winRef.current;
    if (!w.atStart && w.ids.length) readAhead(w.ids[0]);
  }, [readAhead]);

  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadOlder = useCallback(async () => {
    const w = winRef.current;
    if (!channel || busy.current || w.atStart || !w.ids.length) return;
    busy.current = true;
    const before = w.ids[0];
    const kept = ahead.current?.before === before ? ahead.current.page : undefined;
    ahead.current = undefined;
    // the spinner only when the page is not here yet
    let shown = false;
    const timer = setTimeout(() => {
      shown = true;
      setLoadingOlder(true);
    }, 120);
    try {
      const messages = await (kept ?? channel.fetchMessagesWithUsers({ limit: PAGE, before, sort: "Latest" }).then((r) => r.messages));
      const next = addOlder(winRef.current, ids(messages), PAGE, MAX);
      setWin((current) => addOlder(current, ids(messages), PAGE, MAX));
      if (!next.atStart && next.ids.length) readAhead(next.ids[0]);
    } catch (err) {
      setError(err);
    } finally {
      clearTimeout(timer);
      if (shown) setLoadingOlder(false);
      busy.current = false;
    }
  }, [channel, readAhead]);

  const loadNewer = useCallback(async () => {
    const w = winRef.current;
    if (!channel || busy.current || w.atEnd || !w.ids.length) return;
    busy.current = true;
    try {
      const { messages } = await channel.fetchMessagesWithUsers({ limit: PAGE, after: w.ids[w.ids.length - 1], sort: "Oldest" });
      setWin((current) => addNewer(current, ids(messages), PAGE, MAX));
    } catch (err) {
      setError(err);
    } finally {
      busy.current = false;
    }
  }, [channel]);

  /** Show a message: at once when loaded, else after loading around it; answers the id landed on */
  const jumpTo = useCallback(
    async (id: string): Promise<string | undefined> => {
      const w = winRef.current;
      if (w.ids.includes(id)) return id;
      return load(id);
    },
    [load],
  );

  /** Back to the newest messages (reloads when they are not loaded) */
  const present = useCallback(async () => {
    if (winRef.current.atEnd) return;
    await load();
  }, [load]);

  // back from the background or a reconnect: fetch what the closed gateway
  // missed (otherwise the open chat silently lacks those messages)
  const status = useLiveStatus();
  const wasConnected = useRef(status === "connected");
  useEffect(() => {
    const before = wasConnected.current;
    wasConnected.current = status === "connected";
    if (status !== "connected" || before || !channel) return;
    const w = winRef.current;
    if (!w.ids.length) {
      // the first load failed while offline: try it again
      if (!busy.current) void load();
      return;
    }
    if (!w.atEnd || busy.current) return;
    let alive = true;
    busy.current = true;
    channel
      .fetchMessagesWithUsers({ limit: PAGE, after: w.ids[w.ids.length - 1], sort: "Oldest" })
      .then(({ messages }) => {
        if (!alive) return;
        const next = catchUp(winRef.current, ids(messages), PAGE, MAX);
        busy.current = false;
        if (next) setWin(next);
        else void load();
      })
      .catch(() => {
        busy.current = false;
      });
    return () => {
      alive = false;
      busy.current = false;
    };
  }, [status, channel, load]);

  // Save Data: pictures wait for a tap there, so nothing waits for them here
  const saveData = useRef(false);
  useEffect(() => {
    let alive = true;
    secureStorage
      .get(SAVE_DATA_KEY)
      .then((raw) => {
        if (alive) saveData.current = !!readPrefs(raw, SAVE_DATA_DEFAULTS).enabled;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // new messages in order; someone else's with pictures waits for them (web Messages onMessage)
  const [arrivals] = useState(createArrivals);
  useEffect(() => () => arrivals.clear(), [channel, arrivals]);

  // the channel's messages leave the store a little after its last screen closes (D3, low RAM)
  const channelId = channel?.id;
  useEffect(() => {
    if (!channelId) return;
    return holdChannel(
      {
        messages: client.messages as never,
        keep: (id) => new Set([client.channels.get(id)?.lastMessageId, ...keptMessageIds()].filter((x): x is string => !!x)),
      },
      channelId,
    );
  }, [client, channelId]);

  const events = client as unknown as Emitter<MessageEvents>;
  useSdkEvent(events, "messageCreate", (message) => {
    if (!channel || message.channelId !== channel.id) return;
    // only where it is seen: the newest messages loaded, not your own, not while saving data
    const urls =
      winRef.current.atEnd && !saveData.current && message.authorId !== client.user?.id
        ? pictureUrlsOf(message as unknown as MessageWithPictures)
        : [];
    // Appearance → Animations: someone else's message plays its opening where it is seen (web Messages show)
    const animate = winRef.current.atEnd && message.authorId !== client.user?.id;
    // another channel opened meanwhile: `arrivals.clear()` drops what still waits
    arrivals.arrive(message.id, urls.length ? readyPictures(urls) : undefined, () => {
      if (animate) markEnter("messages", message.id);
      setWin((w) => addLive(w, message.id, MAX));
    });
  });
  useSdkEvent(events, "messageDelete", (message) => {
    if (message.channelId !== channel?.id) return;
    arrivals.drop(message.id);
    // Appearance → Animations: the row plays its closing first, then goes (web onMessageDelete)
    const delay = markExit("messages", message.id);
    if (!delay) {
      setWin((w) => removeId(w, message.id));
      return;
    }
    setTimeout(() => {
      setWin((w) => removeId(w, message.id));
      clearMark(message.id);
    }, delay);
  });

  /** Try again after an error (from a button) */
  const reload = useCallback(() => {
    setLoading(true);
    void load();
  }, [load]);

  return { ids: win.ids, atStart: win.atStart, atEnd: win.atEnd, loading, loadingOlder, error, landed, loadOlder, prepareOlder, loadNewer, jumpTo, present, reload };
}

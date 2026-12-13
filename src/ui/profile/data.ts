import { type ServerMember, type User, UserProfile } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useState } from "react";

import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";

/** One public GitHub repository (web linkedServices) */
export type LinkedRepo = { id: number; name: string; description?: string; language?: string; stars: number; url: string };

/** A linked account as another person sees it */
export type ProfileConnection = {
  service: "twitch" | "github" | "battlenet" | "spotify" | "xbox" | "playstation" | "bluesky";
  display_name: string;
  profile_url: string;
  live?: boolean;
  live_title?: string;
  repos?: LinkedRepo[];
  followers?: number;
  public_repos?: number;
  kind?: string;
  game?: string;
};

/** Games of a linked Steam account */
export type ProfileGames = {
  service: string;
  display_name: string;
  profile_url: string;
  private: boolean;
  game_count?: number;
  total_hours?: number;
  games: SteamGame[];
  /** newest first */
  achievements?: SteamAchievement[];
};

/** One game from a linked Steam account (web LinkedGame) */
export type SteamGame = {
  appid: number;
  name: string;
  hours: number;
  achievements_unlocked?: number;
  achievements_total?: number;
  /** on Steam's image server: load only through the media proxy */
  icon_url?: string;
  header_url?: string;
  store_url?: string;
};

/** One unlocked achievement (web LinkedAchievement) */
export type SteamAchievement = {
  appid: number;
  game: string;
  name: string;
  description?: string;
  icon_url?: string;
  /** `YYYY-MM-DD`, a day without a time */
  unlocked_on: string;
};

export type FullProfile = {
  content?: string;
  bannerURL?: string;
  links: string[];
  sections?: string[];
  creator: boolean;
  games?: ProfileGames;
  connections: ProfileConnection[];
  /**
   * The server kept the profile from you (a private account, or a profile
   * shown to fewer people): it sent nothing of it (newer than SDK 2.1.0)
   */
  private?: boolean;
};

/** The person, from the cache or fetched once when unknown */
export function useTargetUser(userId: string): User | undefined {
  return useTargetUserLoad(userId).user;
}

/**
 * Accounts the server says no longer exist (404): a deleted account can stay
 * in a server's member list. Kept for the session, so their profile says so
 * at once instead of loading for ever, and no request is sent again.
 */
const goneUsers = new Set<string>();
const goneListeners = new Set<() => void>();

/** Whether the server said this account no longer exists */
export function isUserGone(userId: string): boolean {
  return goneUsers.has(userId);
}

/** The person, and whether their account is gone (their profile then says so) */
export function useTargetUserLoad(userId: string): { user?: User; gone: boolean } {
  const client = useClient();
  const user = useSolid(useCallback(() => client.users.get(userId), [client, userId]));
  const [gone, setGone] = useState(() => goneUsers.has(userId));
  useEffect(() => {
    const listen = () => setGone(goneUsers.has(userId));
    goneListeners.add(listen);
    return () => {
      goneListeners.delete(listen);
    };
  }, [userId]);
  useEffect(() => {
    if (user || goneUsers.has(userId)) return;
    client.users.fetch(userId).catch((err: { body?: { type?: string }; message?: string }) => {
      if (err?.body?.type !== "NotFound" && !/\b404\b/.test(String(err?.message ?? ""))) return;
      goneUsers.add(userId);
      for (const listen of goneListeners) listen();
    });
  }, [client, user, userId]);
  return { user, gone: !user && gone };
}

/** Their membership of a server, fetched once when not in the cache */
export function useTargetMember(serverId: string | undefined, userId: string): ServerMember | undefined {
  const client = useClient();
  const member = useSolid(useCallback(() => (serverId ? client.serverMembers.getByKey({ server: serverId, user: userId }) : undefined), [client, serverId, userId]));
  useEffect(() => {
    if (member || !serverId) return;
    const server = client.servers.get(serverId);
    server?.fetchMember(userId).catch(() => {});
  }, [client, member, serverId, userId]);
  return member;
}

type Load = { state: "loading" | "error" | "ready"; data?: FullProfile };

/** The profile with its games and linked accounts, in one request (web fetchFullProfile) */
export function useFullProfile(userId: string, exists: boolean): Load & { reload: () => void } {
  const client = useClient();
  const [load, setLoad] = useState<Load & { for?: string }>({ state: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!exists) return;
    let alive = true;
    client.api
      .raw<ConstructorParameters<typeof UserProfile>[1] & { games?: ProfileGames; connections?: ProfileConnection[]; private?: boolean }>("get" as never, `/users/${userId}/profile`)
      .then((data) => {
        if (!alive) return;
        const profile = new UserProfile(client, data);
        setLoad({
          for: userId,
          state: "ready",
          data: {
            content: profile.content,
            bannerURL: profile.animatedBannerURL ?? profile.bannerURL,
            links: profile.links ?? [],
            sections: profile.sections,
            creator: !!profile.creator,
            games: data.games,
            connections: data.connections ?? [],
            private: data.private === true,
          },
        });
      })
      .catch(() => alive && setLoad({ for: userId, state: "error" }));
    return () => {
      alive = false;
    };
  }, [client, userId, exists, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  // a new person shows loading, not the last one's profile
  return load.for === userId ? { ...load, reload } : { state: "loading", reload };
}

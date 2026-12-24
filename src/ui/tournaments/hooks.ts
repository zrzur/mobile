/**
 * Whether tournaments show, and who you are in one. Tournaments show only
 * when this Zrzur node has them (`features.tournaments` in the root config)
 * and the server turned them on (Server settings › Tournaments); while
 * either is off every entry to them is hidden (proposal 0006, "Turning it on").
 */
import type { Client, Server } from "@zrzur/sdk/solid";
import { useCallback, useEffect } from "react";
import { AppState } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId, useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";

import { fetchSettings } from "./api";
import { hasManageTournaments, rolesOf } from "./logic";
import { askedSettings as asked, attachTournaments, getSettings, refreshTournaments, useSettings } from "./store";
import type { Tournament } from "./types";

/** This node has tournaments (self-hosters can switch the whole feature off) */
export const tournamentsAvailable = (client: Client | undefined) => (client?.configuration?.features as { tournaments?: boolean } | undefined)?.tournaments === true;

export function useTournamentsAvailable(): boolean {
  const client = useClient();
  // the root config may arrive after the first draw: read the signal that says it did
  return useSolid(
    useCallback(() => {
      client.configured();
      return tournamentsAvailable(client);
    }, [client]),
  );
}


/** Fetch a server's settings once when the gateway has not told them */
function useEnsureSettings(serverId: string | undefined, available: boolean) {
  const client = useClient();
  const known = useSettings(serverId);
  useEffect(() => {
    if (!available || !serverId || known !== undefined || asked.has(serverId)) return;
    asked.add(serverId);
    void fetchSettings(client, serverId).catch(() => asked.delete(serverId));
  }, [client, serverId, known, available]);
  return known;
}

/** Tournaments are on in this server (and on this node) */
export function useTournamentsOn(serverId: string | undefined): boolean {
  const available = useTournamentsAvailable();
  const settings = useEnsureSettings(serverId, available);
  return available && settings?.enabled === true;
}

/** Whether a server is known to have tournaments on (outside React) */
export const serverTournamentsOn = (client: Client, serverId: string) => tournamentsAvailable(client) && getSettings(serverId)?.enabled === true;

/** Manage tournaments in this server */
export function useCanManage(serverId: string | undefined): boolean {
  const server = useServer(serverId);
  const me = useSelfId();
  return useFields(server, (s: Server) => hasManageTournaments(s.permission) || (!!me && s.ownerId === me), [me]) ?? false;
}

/** Organiser (Manage tournaments or Manage server, or as the server said) and referee */
export function useRoles(t: Tournament | undefined) {
  const me = useSelfId();
  const manage = useCanManage(t?.server);
  return t ? rolesOf(t, me, manage) : { organiser: manage, referee: manage };
}

/** Listen to the gateway's tournament events (mounted once, in the app layout); the app coming back refetches */
export function useTournamentsGateway() {
  const client = useClient();
  useEffect(() => attachTournaments(client), [client]);
  useEffect(() => {
    let state = AppState.currentState;
    const sub = AppState.addEventListener("change", (next) => {
      if (state !== "active" && next === "active") refreshTournaments();
      state = next;
    });
    return () => sub.remove();
  }, []);
}

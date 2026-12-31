/**
 * Whether applications show, and what you may do with them. They show only
 * when this Zrzur node has them (`features.applications` in the root
 * config) and the server turned them on (Server settings › Applications);
 * while either is off every entry is hidden (proposal 0011, "Turning it on").
 */
import type { Client } from "@zrzur/sdk/solid";
import { useCallback, useEffect } from "react";

import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";

import { fetchForms, fetchSettings } from "./api";
import { attachApplications, resetApplicationsStore, setSelf, useAccess, useFormsLoaded, useServerForms, useSettings } from "./store";

/** This node has applications (self-hosters can switch the whole feature off) */
export const applicationsAvailable = (client: Client | undefined) => (client?.configuration?.features as { applications?: boolean } | undefined)?.applications === true;

export function useApplicationsAvailable(): boolean {
  const client = useClient();
  // the root config may arrive after the first draw: read the signal that says it did
  return useSolid(
    useCallback(() => {
      client.configured();
      return applicationsAvailable(client);
    }, [client]),
  );
}

const askedSettings = new Set<string>();
const askedForms = new Set<string>();

/** Applications are on in this server (and on this node); the settings are fetched once if the gateway did not tell them */
export function useApplicationsOn(serverId: string | undefined): boolean {
  const client = useClient();
  const available = useApplicationsAvailable();
  const known = useSettings(serverId);
  useEffect(() => {
    if (!available || !serverId || known !== undefined || askedSettings.has(serverId)) return;
    askedSettings.add(serverId);
    void fetchSettings(client, serverId).catch(() => askedSettings.delete(serverId));
  }, [client, serverId, known, available]);
  return available && known?.enabled === true;
}

/** A server's forms, fetched once while applications are on (the gateway keeps them current) */
export function useForms(serverId: string | undefined, on: boolean) {
  const client = useClient();
  const forms = useServerForms(serverId);
  const loaded = useFormsLoaded(serverId);
  useEffect(() => {
    if (!on || !serverId || loaded || askedForms.has(serverId)) return;
    askedForms.add(serverId);
    void fetchForms(client, serverId).catch(() => askedForms.delete(serverId));
  }, [client, serverId, on, loaded]);
  return { forms, loaded };
}

/** You review at least one form of this server, or manage them */
export function useReviews(serverId: string | undefined): { reviewer: boolean; manager: boolean; reviews: string[] } {
  const access = useAccess(serverId);
  return { reviewer: !!access && (access.manager || access.reviews.length > 0), manager: !!access?.manager, reviews: access?.reviews ?? [] };
}

/**
 * Listen to the gateway's application events (mounted once, in the app
 * layout). A new client is a new session: what the last account saw
 * (answers are private) is forgotten first.
 */
export function useApplicationsGateway() {
  const client = useClient();
  const me = useSelfId();
  useEffect(() => {
    resetApplicationsStore();
    resetAsked();
    attachApplications(client);
  }, [client]);
  useEffect(() => setSelf(me), [me]);
}

/** Forget what was asked once (sign-out, tests) */
export function resetAsked() {
  askedSettings.clear();
  askedForms.clear();
}

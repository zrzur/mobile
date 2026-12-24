/**
 * Whether this Zrzur node has teams (`features.teams` in the root config,
 * proposal 0008). Off, every way into teams is hidden.
 */
import type { Client } from "@zrzur/sdk/solid";
import { useCallback } from "react";

import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";

export const teamsAvailable = (client: Client | undefined) => (client?.configuration?.features as { teams?: boolean } | undefined)?.teams === true;

export function useTeamsAvailable(): boolean {
  const client = useClient();
  // the root config may arrive after the first draw: read the signal that says it did
  return useSolid(
    useCallback(() => {
      client.configured?.();
      return teamsAvailable(client);
    }, [client]),
  );
}

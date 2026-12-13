import type { Client } from "@zrzur/sdk/solid";

import { saveSynced, syncedNow, useSynced } from "@/ui/server/syncedStore";

import { cleanPins, togglePinList } from "./pinRules";

export { PINS_MAX, cleanPins, togglePinList } from "./pinRules";

/**
 * Pinned conversations and channels (Zrzur 26.5, web stores/Pins): the
 * account setting `pins` = `{ channels: [ids…] }`, shared with the web and
 * the desktop app. Pinned conversations come first in the Messages list,
 * pinned channels first in their server's list, in pin order.
 */

const read = (value: unknown) => cleanPins((value as { channels?: unknown } | undefined)?.channels);

/** The pinned ids, in pin order */
export function usePins(): string[] {
  return read(useSynced("pins").value);
}

/** Pin or unpin; false when there is no room (PINS_MAX pinned already) */
export async function togglePin(client: Client, channelId: string): Promise<boolean> {
  const next = togglePinList(read(syncedNow("pins")), channelId, (id) => client.channels.has(id));
  if (!next) return false;
  await saveSynced(client, "pins", { channels: next });
  return true;
}

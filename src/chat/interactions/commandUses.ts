/**
 * How often this person used each command, per server, on this device only
 * (Discord's "Frequently used"; the web has no such list yet). Kept in a
 * small file like the drafts, read once, shared live with every picker.
 */
import { useEffect, useSyncExternalStore } from "react";

import { jsonFile } from "../persist";

import { cleanUses, type CommandUse, type CommandUses, usageScope, withUse } from "./inlineCommand";
import type { ApplicationCommand } from "./types";

const file = jsonFile("zrzur-command-uses.json", cleanUses);
let uses: CommandUses = {};
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function load() {
  loading ??= file.read().then((saved) => {
    // uses recorded before the file was read count too
    const merged = { ...saved };
    for (const [scope, entries] of Object.entries(uses)) merged[scope] = { ...merged[scope], ...entries };
    uses = merged;
    emit();
  });
}

/** One more use of a command in the chat with this commands key (`commandsKey`) */
export function recordCommandUse(commandsKey: string | undefined, command: Pick<ApplicationCommand, "application_id" | "name">) {
  if (!commandsKey) return;
  load();
  uses = withUse(uses, usageScope(commandsKey), command, Date.now());
  emit();
  file.write(uses);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The uses of the commands here, live */
export function useCommandUses(commandsKey: string | undefined): Record<string, CommandUse> | undefined {
  useEffect(load, []);
  const scope = commandsKey ? usageScope(commandsKey) : undefined;
  return useSyncExternalStore(
    subscribe,
    () => (scope ? uses[scope] : undefined),
    () => (scope ? uses[scope] : undefined),
  );
}

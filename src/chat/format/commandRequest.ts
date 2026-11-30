/**
 * A command mention (`</name sub:id>`) tapped in a message asks the message
 * box of the chat on screen to open that command (web plugins/commands.tsx
 * requestedCommand): the Composer listens and picks it up.
 */
export type CommandRequest = { id: string; name: string; path: string[] };

const listeners = new Set<(request: CommandRequest) => void>();

/** Ask the message box to use a command */
export function requestCommand(name: string, id: string) {
  const words = name.split(" ");
  const request = { id, name: words[0], path: words.slice(1) };
  for (const listener of listeners) listener(request);
}

/** Listen for command mentions tapped; returns the unsubscribe */
export function onCommandRequest(listener: (request: CommandRequest) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

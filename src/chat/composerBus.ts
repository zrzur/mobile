/**
 * Text for a chat's message box from elsewhere (web: draft._setNodeReplacement),
 * e.g. "Mention" in the user menu. The open box of that chat takes it at the cursor.
 */
type Insert = (text: string) => void;

const boxes = new Map<string, Insert>();

/** The message box of a chat says where its text goes; returns the release */
export function registerComposer(channelId: string, insert: Insert): () => void {
  boxes.set(channelId, insert);
  return () => {
    if (boxes.get(channelId) === insert) boxes.delete(channelId);
  };
}

/** Whether a chat's message box is open */
export function hasComposer(channelId: string): boolean {
  return boxes.has(channelId);
}

/** Put text in a chat's open message box; false when none is open */
export function insertIntoComposer(channelId: string, text: string): boolean {
  const insert = boxes.get(channelId);
  if (!insert) return false;
  insert(text);
  return true;
}

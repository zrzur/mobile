import { Directory, File, Paths } from "expo-file-system";

import type { PickedFile } from "../upload";

import { LONG_MESSAGE_FILE_NAME, LONG_MESSAGE_FILE_TYPE, textFileSize } from "./longMessage";

/**
 * The file a long message is sent as: `message.txt`, the text kept exactly as
 * written (UTF-8), in a folder of its own in the cache so the file on disk
 * carries the name (the native uploader sends the name on disk). Undefined
 * when it could not be written; the text then stays in the box.
 */
export function writeLongMessageFile(text: string): PickedFile | undefined {
  try {
    const folder = new Directory(Paths.cache, "message", `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, LONG_MESSAGE_FILE_NAME);
    file.create();
    file.writeSync(text);
    return { uri: file.uri, name: LONG_MESSAGE_FILE_NAME, type: LONG_MESSAGE_FILE_TYPE, size: textFileSize(text) };
  } catch {
    return undefined;
  }
}

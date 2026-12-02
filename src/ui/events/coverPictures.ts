/**
 * The ready covers as picture files (drawn from eventCovers.ts by
 * scripts/event-covers.mjs), shown in the editor and uploaded as the cover
 * when one is chosen, like the web's coverFile.
 */
import { Asset } from "expo-asset";

import type { CoverKind } from "./eventCovers";

export const COVER_PICTURES: Record<CoverKind, number> = {
  cup: require("../../../assets/event-covers/cup.png"),
  pad: require("../../../assets/event-covers/pad.png"),
  pen: require("../../../assets/event-covers/pen.png"),
  book: require("../../../assets/event-covers/book.png"),
  shield: require("../../../assets/event-covers/shield.png"),
};

/** A ready cover as a file the upload can send (a local copy of the bundled picture) */
export async function coverFile(kind: CoverKind): Promise<{ uri: string; name: string; type: string }> {
  const [asset] = await Asset.loadAsync(COVER_PICTURES[kind]);
  return { uri: asset.localUri ?? asset.uri, name: `event-cover-${kind}.png`, type: "image/png" };
}

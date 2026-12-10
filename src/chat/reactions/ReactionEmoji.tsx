import { Image } from "expo-image";
import { memo } from "react";

import { useClient } from "@/client/ClientProvider";
import { UnicodeEmoji } from "@/ui/emoji/UnicodeEmoji";

import { emojiUrl } from "../emojiUrl";
import { isCustomEmoji } from "./logic";

/**
 * The emoji of a reaction, `size` px (web: Emoji): a server's custom emoji
 * from the file service, a Unicode one in the reader's emoji style.
 */
export const ReactionEmoji = memo(function ReactionEmoji({
  emoji,
  size,
}: {
  emoji: string;
  size: number;
}) {
  const client = useClient();
  if (isCustomEmoji(emoji)) {
    const cdn = client.configuration?.features?.autumn?.url;
    return (
      <Image
        source={{ uri: emojiUrl(cdn, emoji) }}
        style={{ width: size, height: size }}
        contentFit="contain"
        cachePolicy="memory-disk"
        key={emoji}
        recyclingKey={emoji}
      />
    );
  }
  // as text, the line is the drawn size (the chips are laid out around it)
  return (
    <UnicodeEmoji
      emoji={emoji}
      size={size}
      textStyle={{ fontSize: size - 2, lineHeight: size }}
    />
  );
});

import type { ComponentProps } from "react";
import { View } from "react-native";

import { EmojiMark } from "@/chat/interactions/EmojiMark";
import { isCustomEmoji } from "@/chat/interactions/logic";
import { AText } from "@/ui/kit";

/** A status's custom emoji (a server emoji's id), drawn as its picture; a Unicode one stays in the words (statusLine) */
export function customStatusEmoji(emoji: string | undefined | null): string | undefined {
  return emoji && isCustomEmoji(emoji) ? emoji : undefined;
}

/**
 * One custom-status line, the same everywhere (web: the status's emoji, a
 * custom one as its picture, then the words). `children` is the words
 * (statusLine keeps a Unicode emoji in them); `custom` the custom emoji's id.
 */
export function StatusText({ custom, children, style, ...text }: ComponentProps<typeof AText> & { custom?: string }) {
  const words = typeof children === "string" ? children.trim() : children;
  if (!custom) {
    return (
      <AText {...text} style={style}>
        {words}
      </AText>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "100%" }}>
      <EmojiMark emoji={custom} size={18} />
      {words ? (
        <AText {...text} style={[{ flexShrink: 1 }, style]}>
          {words}
        </AText>
      ) : null}
    </View>
  );
}

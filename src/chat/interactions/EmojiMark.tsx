import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit";

import { emojiUrl } from "../emojiUrl";
import { isCustomEmoji } from "./logic";

/**
 * What screen readers say for a bot's emoji: the emoji itself, or `:name:`
 * for a custom one (fetched once when it is from a server this person is
 * not in; web EmojiView)
 */
export function useEmojiLabel(emoji: string | undefined): string | undefined {
  const client = useClient();
  const custom = !!emoji && isCustomEmoji(emoji);
  const known = useSolid(
    useCallback(
      () => (custom && emoji ? client.emojis.get(emoji)?.name : undefined),
      [client, custom, emoji],
    ),
  );
  useEffect(() => {
    if (custom && emoji && !known)
      void client.emojis.fetch(emoji).catch(() => undefined);
  }, [client, custom, emoji, known]);
  if (!emoji) return undefined;
  if (!custom) return emoji;
  return `:${known ?? "emoji"}:`;
}

/**
 * A bot's emoji (web EmojiView): Unicode as text, a custom one by id as its
 * picture, with a soft square in its place while it loads or if it is gone.
 * Decorative next to a label; the control carries the name (useEmojiLabel).
 */
export function EmojiMark({
  emoji,
  size = 18,
}: {
  emoji: string;
  size?: number;
}) {
  const { palette } = useTheme();
  const client = useClient();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  if (!isCustomEmoji(emoji)) {
    return (
      <AText
        size={size - 2}
        line={size + 2}
        color={palette.fg}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {emoji}
      </AText>
    );
  }
  const url = emojiUrl(client.configuration?.features?.autumn?.url, emoji);
  // custom emoji images are 20 px on the web whatever the text size
  const px = Math.max(size, 20);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: px, height: px }}
    >
      {state !== "ready" ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            start: 0,
            width: px,
            height: px,
            borderRadius: radius.xs,
            backgroundColor: palette.field,
          }}
        />
      ) : null}
      {url && state !== "failed" ? (
        <Image
          source={{ uri: url }}
          style={{ width: px, height: px }}
          contentFit="contain"
          cachePolicy="memory-disk"
          key={emoji}
          recyclingKey={emoji}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
        />
      ) : null}
    </View>
  );
}

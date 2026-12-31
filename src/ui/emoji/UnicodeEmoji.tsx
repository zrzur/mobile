import { Image } from "expo-image";
import { memo, useState } from "react";
import { Text, type TextStyle } from "react-native";

import { useEmojiStyle } from "./emojiStyle";
import { dropPackMarks, unicodeEmojiUrl } from "./twemoji";

/** The line a `size` tall emoji drawn as text takes (web NativeEmoji: line-height 1.25) */
export const emojiLine = (size: number) => Math.round(size * 1.25);

/**
 * One Unicode emoji `size` px tall (web UnicodeEmoji): a Twemoji picture in
 * that style, else, or while its file fails, the device's own emoji as text.
 * `inline` draws it inside a line of text, moved down by `drop` so its
 * middle sits on the text like the custom emoji.
 */
export const UnicodeEmoji = memo(function UnicodeEmoji({
  emoji,
  size,
  inline,
  drop = 0,
  textStyle,
}: {
  emoji: string;
  size: number;
  inline?: boolean;
  drop?: number;
  textStyle?: TextStyle;
}) {
  const style = useEmojiStyle();
  const text = dropPackMarks(emoji);
  const url = unicodeEmojiUrl(style, text);
  const [failed, setFailed] = useState<string>();
  if (url && failed !== url) {
    return (
      <Image
        source={{ uri: url }}
        style={[
          { width: size, height: size },
          drop ? { transform: [{ translateY: drop }] } : null,
        ]}
        contentFit="contain"
        cachePolicy="memory-disk"
        key={url}
        recyclingKey={url}
        transition={0}
        accessible
        accessibilityRole="image"
        accessibilityLabel={text}
        onError={() => setFailed(url)}
      />
    );
  }
  // inside a line of text the emoji keeps the line's height (web: 1.4em in a 1.5 line)
  return (
    <Text
      allowFontScaling={false}
      style={[
        inline
          ? { fontSize: size }
          : {
              fontSize: size,
              lineHeight: emojiLine(size),
              textAlign: "center",
            },
        textStyle,
      ]}
    >
      {text}
    </Text>
  );
});

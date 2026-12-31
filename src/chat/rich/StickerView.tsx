import { useLingui } from "@lingui/react/macro";
import type { Message } from "@zrzur/sdk/solid";
import { stickerUrl } from "@zrzur/sdk/solid/stickers";
import { Image } from "expo-image";
import { memo, useState } from "react";
import { Pressable, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { useReduceMotion } from "@/ui/kit/motion";
import { AText } from "@/ui/kit/Text";

/** Biggest side of a sticker in a message (web MessageStickerView: 160 px) */
export const STICKER_SIZE = 160;

/**
 * A sticker a message carries (Zrzur 26.5), at most 160 points. A moving
 * sticker shows as a still while motion is turned down (a tap plays it);
 * a sticker the server removed shows its name instead, as on the web.
 * Keeping it among your own is in the message's long-press menu.
 */
export const StickerView = memo(function StickerView({ message, onLongPress }: { message: Message; onLongPress?: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const reduce = useReduceMotion();
  const [failed, setFailed] = useState(false);
  const [play, setPlay] = useState(false);
  const sticker = useFields(message, (m) => (m.sticker ? { id: m.sticker._id, name: m.sticker.name, animated: !!m.sticker.animated } : null));
  const media = client.configuration?.features?.autumn?.url;
  if (!sticker || !media) return null;

  const label = t`Sticker: ${sticker.name}`;
  if (failed) {
    return (
      <View
        testID="message-sticker-removed"
        style={{ alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, borderWidth: 1, borderColor: palette.fieldBorder }}
      >
        <AText variant="small" color={palette.muted}>{label}</AText>
      </View>
    );
  }
  const still = sticker.animated && reduce && !play;
  return (
    <Pressable
      testID={`message-sticker-${message.id}`}
      accessibilityRole="image"
      accessibilityLabel={label}
      onPress={still ? () => setPlay(true) : undefined}
      onLongPress={onLongPress}
      style={{ alignSelf: "flex-start", marginTop: 4 }}
    >
      <Image
        source={{ uri: stickerUrl(media, sticker.id, still ? "still" : "full") }}
        style={{ width: STICKER_SIZE, height: STICKER_SIZE }}
        contentFit="contain"
        autoplay={!still}
        transition={120}
        key={sticker.id}
        recyclingKey={sticker.id}
        onError={() => setFailed(true)}
      />
    </Pressable>
  );
});

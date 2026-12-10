import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { createContext, useContext, useState } from "react";
import { View } from "react-native";

import { withAlpha } from "@/chat/rich/parts";
import { useVideoPoster } from "@/media/poster";
import { useTheme } from "@/theme/ThemeProvider";
import { radius as radii } from "@/theme/tokens";
import { AText, Button, Icon } from "@/ui/kit";

export type Shield = "blur" | "block" | undefined;

/**
 * How the media inside a message is shown (web Shielded's `shield`): set
 * once round a message's media (`useMediaShieldFor`), read by each picture
 * and video drawn under it (src/chat/rich/media.tsx).
 */
export const MediaShieldContext = createContext<Shield>(undefined);

export function useMediaShield(): Shield {
  return useContext(MediaShieldContext);
}

/** Room the cover's words need; a smaller box keeps the mark and Show only */
const WORDS_MIN_HEIGHT = 120;
const WORDS_MIN_WIDTH = 160;

/** The still under the cover: the picture itself, or a video's poster, blurred */
function BlurredStill({ kind, uri }: { kind: "image" | "video"; uri: string }) {
  return kind === "video" ? (
    <BlurredPoster uri={uri} />
  ) : (
    <Blurred source={{ uri }} uri={uri} />
  );
}

function BlurredPoster({ uri }: { uri: string }) {
  const poster = useVideoPoster(uri);
  return poster ? <Blurred source={poster.image} uri={uri} /> : null;
}

function Blurred({
  source,
  uri,
}: {
  source: React.ComponentProps<typeof Image>["source"];
  uri: string;
}) {
  return (
    <Image
      source={source}
      blurRadius={32}
      accessibilityIgnoresInvertColors
      contentFit="cover"
      cachePolicy="memory-disk"
      key={`shield-${uri}`}
      recyclingKey={`shield-${uri}`}
      style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}
    />
  );
}

/**
 * Zrzur Shield (web ShieldedMedia): a picture or video from someone who
 * isn't a friend, in a direct message or a group.
 *
 * - `blur`: drawn blurred under a cover that says why, with Show
 * - `block`: not drawn at all; a tile says media was hidden
 * - nothing: the media as it is
 *
 * The cover takes the box the media would take (`width` × `height`).
 */
export function ShieldedMedia({
  shield,
  kind,
  uri,
  width,
  height,
  radius = radii.md,
  children,
  testID,
}: {
  shield: Shield;
  kind: "image" | "video";
  uri: string;
  width: number;
  height: number;
  radius?: number;
  children: React.ReactNode;
  testID?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [shown, setShown] = useState<string | undefined>();
  // a recycled list cell may bring other media: shown is kept per address
  if (!shield || (shield === "blur" && shown === uri)) return <>{children}</>;
  const words = height >= WORDS_MIN_HEIGHT && width >= WORDS_MIN_WIDTH;

  if (shield === "block") {
    const text = t`Media hidden by Zrzur Shield`;
    return (
      <View
        testID={testID ?? "shield-hidden"}
        accessible
        accessibilityLabel={text}
        style={{
          width,
          height,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingHorizontal: 16,
          borderRadius: radius,
          borderWidth: 1,
          borderColor: palette.borderSoft,
          backgroundColor: palette.field,
        }}
      >
        <Icon name="eye-slash" size="lg" color={palette.muted} />
        {words ? (
          <AText variant="small" color={palette.fg2} style={{ flexShrink: 1 }}>
            {text}
          </AText>
        ) : null}
      </View>
    );
  }

  const why = t`Zrzur Shield blurred this because it's from someone who isn't your friend.`;
  return (
    <View
      testID={testID ?? "shield-blur"}
      style={{
        width,
        height,
        borderRadius: radius,
        overflow: "hidden",
        backgroundColor: palette.field,
      }}
    >
      <BlurredStill kind={kind} uri={uri} />
      <View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          start: 0,
          end: 0,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: 12,
          backgroundColor: withAlpha(palette.floating, 0.55),
        }}
      >
        <View
          accessible
          accessibilityLabel={why}
          style={{ alignItems: "center", gap: 8 }}
        >
          <Icon name="shield-check" size="lg" color={palette.fg} />
          {words ? (
            <AText
              variant="small"
              weight="medium"
              color={palette.fg}
              style={{ textAlign: "center" }}
            >
              {why}
            </AText>
          ) : null}
        </View>
        <Button
          testID="shield-show"
          size="sm"
          variant="tonal"
          label={t`Show`}
          onPress={() => setShown(uri)}
        />
      </View>
    </View>
  );
}

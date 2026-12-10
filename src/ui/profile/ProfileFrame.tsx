/**
 * A profile's frame and effect (web frames/ProfileFrame.tsx FramedCard and
 * effects/ProfileEffect.tsx). Both are a creator's picture (`c:<id>`); any
 * other value draws nothing. Neither takes a touch nor reaches a screen
 * reader. Under reduced motion a frame is the media server's still of it
 * (the moving file is never fetched) and an effect does not play at all;
 * with Profile effects off (Advanced) no effect plays either.
 */
import { Image } from "expo-image";
import { type ReactNode, useEffect, useState } from "react";
import { type LayoutChangeEvent, View } from "react-native";

import {
  communityFileUrl,
  communityStillUrl,
  effectFileUrl,
  isCommunityRef,
} from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { useReduceMotion } from "@/ui/kit/motion";
import { useAdvancedPrefs } from "@/ui/settings/user/advancedPrefs";
import { radius } from "@/theme/tokens";

import { animationLengthMs, effectPlayMs, framePieces, isFrame } from "./frame";

/** Whether this viewer sees moving designs (web useDesignMotion) */
export function useDesignMotion() {
  return !useReduceMotion();
}

/** The picture of a worn frame: moving, or its still under reduced motion */
export function useFrameUrl(
  frame: string | undefined,
  file: string | undefined,
  url?: string,
): string | undefined {
  const cdn = useCdn();
  const motion = useDesignMotion();
  if (!isFrame(frame)) return undefined;
  return (
    url ?? (motion ? communityFileUrl(cdn, file) : communityStillUrl(cdn, file))
  );
}

/** The frame's four pieces over a card of this size, placed from its top-left */
export function FrameArt({
  url,
  width,
  height,
}: {
  url: string;
  width: number;
  height: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        zIndex: 2,
      }}
    >
      {framePieces(width, height).map((piece) => (
        <View
          key={piece.key}
          style={{ position: "absolute", overflow: "hidden", ...piece.box }}
        >
          <Image
            source={{ uri: url }}
            contentFit="fill"
            cachePolicy="memory-disk"
            key={url}
            recyclingKey={url}
            accessibilityIgnoresInvertColors
            style={{ position: "absolute", ...piece.image }}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * A card with its frame round it: the card is drawn as given, the frame
 * over it, reaching past its edges into the room the caller left.
 */
export function Framed({
  frame,
  file,
  url,
  children,
}: {
  frame?: string;
  file?: string;
  url?: string;
  children: ReactNode;
}) {
  const picture = useFrameUrl(frame, file, url);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width && height && (width !== size?.w || height !== size?.h))
      setSize({ w: width, h: height });
  };
  if (!picture) return <>{children}</>;
  return (
    <View>
      <View onLayout={onLayout}>{children}</View>
      {size ? <FrameArt url={picture} width={size.w} height={size.h} /> : null}
    </View>
  );
}

/** Lengths read from files this session, so a second play asks for nothing */
const lengths = new Map<string, Promise<number>>();
const KEPT = 16;

/**
 * How long one play of an effect file lasts. The file is fetched without
 * cookies or a referrer, so the media server can't tell who looks at whose
 * profile; a file that can't be read plays the base length.
 */
function playLength(url: string): Promise<number> {
  let length = lengths.get(url);
  if (!length) {
    length = fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
    } as RequestInit)
      .then((response) => (response.ok ? response.arrayBuffer() : undefined))
      .then((buffer) =>
        effectPlayMs(
          buffer ? animationLengthMs(new Uint8Array(buffer)) : undefined,
        ),
      )
      .catch(() => effectPlayMs(undefined));
    lengths.set(url, length);
    if (lengths.size > KEPT)
      lengths.delete(lengths.keys().next().value as string);
  }
  return length;
}

/** The address of a worn effect's file */
export function useEffectUrl(
  effect: string | undefined,
  file: string | undefined,
): string | undefined {
  const cdn = useCdn();
  return isCommunityRef(effect) ? effectFileUrl(cdn, file) : undefined;
}

/**
 * One play of a profile effect over its parent (absolute, the parent's
 * whole box): from the first frame, removed when one play of the file is
 * over. A new `play` plays it again. `idle` shows while nothing plays.
 */
export function ProfileEffect({
  url,
  play = 0,
  idle,
  onEnd,
  rounded,
}: {
  url?: string;
  play?: number;
  idle?: ReactNode;
  onEnd?: () => void;
  rounded?: boolean;
}) {
  // reduced motion, or Profile effects off in Advanced: nothing is fetched or played (frames still draw)
  const moving = useDesignMotion();
  const { profileEffects } = useAdvancedPrefs();
  const motion = moving && profileEffects;
  // the play now showing, by its own key: a new file or play shows nothing until it starts
  const [running, setRunning] = useState<string>();
  const key = url && motion ? `${url}#${play}` : undefined;
  useEffect(() => {
    if (!key || !url) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void playLength(url).then((ms) => {
      if (!live) return;
      setRunning(key);
      timer = setTimeout(() => {
        if (!live) return;
        setRunning(undefined);
        onEnd?.();
      }, ms);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // onEnd is read when the play ends, not a reason to start again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!running || running !== key || !url) return idle ? <>{idle}</> : null;
  return (
    <Image
      key={running}
      testID="profile-effect"
      source={{ uri: url }}
      // not kept in memory: each play decodes again and starts on its first frame
      cachePolicy="disk"
      contentFit="cover"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      accessibilityIgnoresInvertColors
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1,
        borderRadius: rounded ? radius.row : undefined,
      }}
    />
  );
}

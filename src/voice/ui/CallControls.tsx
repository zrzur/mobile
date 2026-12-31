import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { haptics } from "@/ui/kit/haptics";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";

import { call, callStore } from "../call";
import { barButtons, CALL_EDGE } from "../layout";
import { micLabel } from "../logic";
import { canShareScreen } from "../native";
import { roomRoutes } from "../roomLive";
import { useStore, useStoreFields } from "../store";
import { ReactionRow } from "./LiveParts";
import { ControlButton } from "./parts";
import { radius as radii } from "@/theme/tokens";

const FIELDS = ["status", "micOn", "deafen", "canSpeak", "canVideo", "camera", "screenshare", "serverMuted", "pushToTalk"] as const;

/**
 * The call's floating bar, with the desktop's solid call icons and one
 * button shape for every call (desktop: call.rs `control`): 48 px rounded
 * squares and a 64 px hang up.
 *
 * server: ( mic  camera  share  soundboard  react  [ hang up ] )
 * DM:     ( mic  camera  chat   more        react  [ hang up ] )
 *
 * Hearing is the speaker button of a server call's top row, and in a DM's
 * More. React opens a row of eight over the bar; it is there only when the
 * server knows call reactions.
 *
 * Every button keeps a 44 px tap box, presses spring and tick.
 *
 * @param live false in a build without voice or before joining: the
 *   microphone keeps the choice for the call
 */
export function CallControls({
  variant,
  live,
  hangUpLabel,
  onChat,
  onMore,
  onSoundboard,
  soundboardOpen,
  soundboardAllowed,
  onLeave,
}: {
  variant: "server" | "dm";
  live: boolean;
  /** "Disconnect" in a call, "Cancel" while ringing, "Close" without voice */
  hangUpLabel?: string;
  /** DM: the conversation over the call */
  onChat?: () => void;
  /** DM: deafen, share, voice settings */
  onMore?: () => void;
  /** server: the sounds (the button shows in every server call) */
  onSoundboard?: () => void;
  soundboardOpen?: boolean;
  /** may play sounds here (UseSoundboard) */
  soundboardAllowed?: boolean;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { width, onLayout } = usePaneWidth();
  const s = useStoreFields(callStore, FIELDS);
  const connected = s.status === "connected";
  const unmuted = s.micOn && !s.deafen && s.canSpeak;
  const mic = micLabel({ serverMuted: s.serverMuted, canSpeak: s.canSpeak, unmuted });
  const server = variant === "server";
  const share = server && canShareScreen();
  const reactions = useStore(roomRoutes, (r) => r.reactions) && live && connected;
  const [reacting, setReacting] = useState(false);
  const count = (server ? 3 + (share ? 1 : 0) + (onSoundboard ? 1 : 0) : 3 + (onChat ? 1 : 0) + (onMore ? 1 : 0)) + (reactions ? 1 : 0);
  const { size, hangUp } = barButtons(count, width);

  return (
    <View
      onLayout={onLayout}
      style={server ? { alignItems: "center", paddingHorizontal: CALL_EDGE, paddingBottom: 14 } : { alignItems: "center", paddingHorizontal: CALL_EDGE, paddingTop: 8, paddingBottom: 16 }}
    >
      {reactions && reacting ? <ReactionRow onDone={() => setReacting(false)} /> : null}
      <View
        testID="voice-controls"
        accessibilityRole="toolbar"
        accessibilityLabel={t`Call controls`}
        style={{
          ...(server ? { width: "100%", maxWidth: 572, justifyContent: "space-between", padding: 12, borderRadius: radii.xl } : { alignSelf: "center", maxWidth: "100%", padding: 12, borderRadius: radii.xl }),
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderWidth: 1,
          borderColor: palette.borderSubtle,
          backgroundColor: palette.barFill,
          shadowColor: palette.shadow,
          shadowOpacity: 0.35,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 10 },
          elevation: 10,
        }}
      >
        {s.pushToTalk && s.canSpeak && !s.deafen ? (
          // push to talk: the microphone sends while this is held (lit while talking)
          <ControlButton
            size={size}
            testID="voice-control-push-to-talk"
            icon="call-mic"
            tone={s.micOn ? "on" : "neutral"}
            pressed={s.micOn}
            label={t`Hold to talk`}
            onPress={() => undefined}
            onPressIn={() => {
              haptics.light();
              void call.holdToTalk(true);
            }}
            onPressOut={() => void call.holdToTalk(false)}
          />
        ) : (
        <ControlButton
          size={size}
          testID="voice-control-microphone"
          icon={unmuted ? "call-mic" : "call-mic-off"}
          tone={unmuted ? "neutral" : "off"}
          pressed={!unmuted}
          disabled={!s.canSpeak}
          label={mic === "serverMuted" ? t`Server muted` : mic === "missing" ? t`Missing permission` : mic === "mute" ? t`Mute` : t`Unmute`}
          onPress={() => {
            haptics.light();
            void call.toggleMute();
          }}
        />
        )}
        <ControlButton
          size={size}
          testID="voice-control-camera"
          icon={s.camera ? "call-camera" : "call-camera-off"}
          tone={s.camera ? "on" : "neutral"}
          pressed={s.camera}
          disabled={!live || !connected || (!s.canVideo && !s.camera)}
          label={server && !s.canVideo && !s.camera ? t`Camera unavailable` : s.camera ? t`Stop camera` : t`Start camera`}
          onPress={() => {
            haptics.light();
            void call.toggleCamera();
          }}
        />
        {share ? (
          <ControlButton
            size={size}
            testID="voice-control-screenshare"
            icon="call-share"
            tone={s.screenshare ? "on" : "neutral"}
            pressed={s.screenshare}
            disabled={!live || !connected || (!s.canVideo && !s.screenshare)}
            label={!s.canVideo && !s.screenshare ? t`Screen share unavailable` : s.screenshare ? t`Stop sharing` : t`Share screen`}
            onPress={() => {
              haptics.light();
              void call.toggleScreenshare();
            }}
          />
        ) : null}
        {server && onSoundboard ? (
          <ControlButton
            size={size}
            testID="voice-control-soundboard"
            icon="music-note"
            tone={soundboardOpen ? "on" : "neutral"}
            pressed={!!soundboardOpen}
            disabled={!live || !connected || !s.canSpeak || !soundboardAllowed}
            label={soundboardAllowed ? t`Soundboard` : t`Missing permission`}
            onPress={() => {
              haptics.selection();
              onSoundboard();
            }}
          />
        ) : null}
        {!server && onChat ? (
          <ControlButton
            size={size}
            testID="voice-control-chat"
            icon="chat-circle"
            label={t`Open the chat`}
            onPress={() => {
              haptics.selection();
              onChat();
            }}
          />
        ) : null}
        {!server && onMore ? (
          <ControlButton
            size={size}
            testID="voice-control-more"
            icon="dots-three"
            label={t`More`}
            onPress={() => {
              haptics.selection();
              onMore();
            }}
          />
        ) : null}
        {reactions ? (
          <ControlButton
            size={size}
            testID="voice-control-react"
            icon="smiley"
            tone={reacting ? "on" : "neutral"}
            pressed={reacting}
            label={t`React`}
            onPress={() => {
              haptics.selection();
              setReacting((on) => !on);
            }}
          />
        ) : null}
        <ControlButton
          size={size}
          width={hangUp}
          testID="voice-control-disconnect"
          icon="call-end"
          tone="danger"
          label={hangUpLabel ?? t`Disconnect`}
          onPress={() => {
            haptics.medium();
            onLeave();
          }}
        />
      </View>
    </View>
  );
}

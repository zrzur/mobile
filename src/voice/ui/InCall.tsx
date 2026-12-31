import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { type PanGesture, GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { attachRoomMarks, fetchRoomMarks, useRoomMark } from "@/ui/app/roomMarks";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Button } from "@/ui/kit/Button";
import { haptics } from "@/ui/kit/haptics";
import { settle, useReduceMotion } from "@/ui/kit/motion";
import { PressScale } from "@/ui/kit/Press";
import { Icon } from "@/ui/Icon";

import { call, callStore } from "../call";
import { CALL_EDGE, dmCallStatus, hearingButton } from "../layout";
import { controlsRoom, type RoomInfo } from "../logic";
import { useStore, useStoreFields } from "../store";
import { callView, closeCallView, minimiseCallView, setCallChat } from "../view";
import { rings } from "../ringing";
import { roomChat } from "../roomChat";
import { CALL_PULL_START, phaseInCall, pullMinimises, pullOffset, waitingFor } from "../viewLogic";
import { CallAlone } from "./CallAlone";
import { CallPullable } from "./callPull";
import { CallChatSheet } from "./CallChatSheet";
import { CallControls } from "./CallControls";
import { CallHero } from "./CallHero";
import { DmTiles } from "./DmTiles";
import { CallMoreSheet } from "./CallMoreSheet";
import { RoomStatusLine } from "./LiveParts";
import { OutputSheet } from "./OutputSheet";
import { ParticipantGrid } from "./ParticipantGrid";
import { ParticipantSheet } from "./ParticipantSheet";
import { PillButton, TopButton } from "./parts";
import { RoomControlsSheet } from "./RoomControlsSheet";
import { ScreenStage, useScreenFocus } from "./ScreenStage";
import { SoundboardSheet } from "./SoundboardSheet";
import { StagePanel } from "./StagePanel";
import { useVoiceText } from "./text";
import { useCallName, useCallPhase, useCallTimer } from "./useCall";
import { radius } from "@/theme/tokens";

type SheetName = "more" | "output" | "soundboard" | "room" | { participant: string } | undefined;

/** Back to where the call was opened from (the call goes on) */
export function leaveScreen() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

/**
 * The call, full screen, over the app or as the voice channel's own page,
 * as the web draws it on a phone.
 *
 * A server call (web: VoiceChannel CallTop, VoiceCallCardActiveRoom with
 * phoneCall.css):
 *
 * [v] [speaker Lounge]          [speaker] [invite] [chat]
 *  (stage panel) (weak connection sign)
 *  [ tiles ]
 *            [lock Room controls]
 *     Connected · Reconnected · Rejoin
 * ( camera  mic  share  soundboard  [ hang up ] )
 *
 * A DM or group call (web: DmCallRoom PhoneCall):
 *
 * [v]           Name                 [speaker] [add]
 *              00:42
 *  [ tiles, and whoever is rung ]
 *      ( camera  mic  chat  more  [ hang up ] )
 *
 * Drag down anywhere above the bar (or the v) minimises it to the pill.
 * The DM's name and chat button open the conversation as a sheet over the
 * call; a server call's chat button opens the room's chat the same way (web
 * VoiceRoomChat): the room's own messages, or the text channel the server
 * linked to the room (`voice.chat`), with a note when that can't be shown.
 *
 * @param mode "overlay": over the app (minimise = the pill); "page": the
 *   voice channel's page (minimise = back)
 */
export function InCall({ channel, room, onRoomChanged, mode = "page" }: { channel: Channel; room?: RoomInfo; onRoomChanged?: () => void; mode?: "page" | "overlay" }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const selfId = useSelfId();
  const [sheet, setSheet] = useState<SheetName>();
  const chat = useStore(callView, (v) => v.chat);
  const phase = useCallPhase(channel.id);
  const name = useCallName(channel);
  const timer = useCallTimer(phaseInCall(phase));
  const s = useStoreFields(callStore, ["error", "deafen", "canListen"] as const);
  const client = useClient();
  // the room's linked chat (voice.chat): the SDK drops it, the raw channel has it
  const linkedChat = useRoomMark(channel.id)?.chat;
  useEffect(() => {
    if (!channel.serverId || !channel.isVoice) return;
    attachRoomMarks(client);
    fetchRoomMarks(client, [channel.id]);
  }, [client, channel]);
  const fields = useFields(channel, (c) => ({
    dm: c.type === "DirectMessage" || c.type === "Group",
    group: c.type === "Group",
    server: !!c.serverId,
    serverId: c.serverId,
    stage: c.isStage,
    invite: !!c.serverId && c.havePermission("InviteOthers"),
    chat: c.serverId ? roomChat(c, linkedChat, (id) => client.channels.get(id)) : { channelId: c.id, linked: false, fallback: false },
    soundboard: c.havePermission("UseSoundboard"),
    managesPermissions: c.havePermission("ManagePermissions"),
    members: [...c.recipientIds],
  }), [linkedChat]);
  const inCall = useStore(callStore, (st) => st.tiles.map((tile) => tile.id).join(","));
  const ringingKey = useStore(rings, (r) => (r.outgoing?.channelId === channel.id ? r.outgoing.ringing.join(",") : ""));

  // someone else's shared screen shows large, the faces in a strip under it
  const screen = useScreenFocus();

  // the chat sheet belongs to this screen: gone with it
  useEffect(() => () => setCallChat(false), []);

  // drag down to minimise (web: callPull.ts): the screen follows the finger, and only
  // while its content is at the top (a scrolled grid scrolls back up first)
  const drag = useSharedValue(0);
  const pullable = useSharedValue(true);
  const latest = useRef({ mode });
  useEffect(() => {
    latest.current = { mode };
  });
  const minimise = useCallback(() => {
    haptics.soft();
    if (latest.current.mode === "overlay") minimiseCallView();
    else leaveScreen();
  }, []);
  const pullConfig = useMemo(
    () => ({
      enabled: pullable,
      activeOffsetY: CALL_PULL_START,
      failOffsetY: -CALL_PULL_START,
      failOffsetX: [-12, 12] as [number, number],
      onUpdate: (e: { translationY: number }) => {
        "worklet";
        drag.set(pullOffset(e.translationY));
      },
      onDeactivate: (e: { translationY: number; velocityY: number }) => {
        "worklet";
        if (pullMinimises(e.translationY, e.velocityY)) scheduleOnRN(minimise);
        // back up with the finger's speed (the call view slides away itself when it minimises)
        drag.set(settle(0, e.velocityY, reduce));
      },
    }),
    [pullable, drag, minimise, reduce],
  );
  const pull: PanGesture = usePanGesture(pullConfig);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: reduce ? 0 : drag.get() }] }));

  if (!fields) return null;
  const mine = controlsRoom(room, selfId, fields.managesPermissions);
  const close = () => setSheet(undefined);
  const live = phase !== "unavailable" && phase !== "failed" && phase !== "ended";
  // a DM or group call shows its own tiles (web DmCallRoom); the hero only says what went wrong or how it ended
  const hero = fields.dm && (phase === "unavailable" || phase === "ended" || phase === "failed");
  const ringingIds = ringingKey ? ringingKey.split(",") : [];
  // whoever is rung gets a tile beside yours; a DM always shows the other side (web: waitingMembers)
  const waiting = fields.dm
    ? waitingFor(fields.members, inCall ? inCall.split(",") : [], selfId)
        .map((id) => ({ id, ringing: ringingIds.includes(id) }))
        .filter((person) => !fields.group || person.ringing)
    : [];

  const hangUp = () => {
    setCallChat(false);
    if (mode === "overlay") {
      closeCallView();
      call.leave();
    } else {
      call.leave();
      leaveScreen();
    }
  };

  // leave the call screen for another page (the call goes on, the pill shows)
  const away = (go: () => void) => {
    if (mode === "overlay") minimiseCallView();
    go();
  };
  const addPeople = fields.group
    ? () => away(() => router.push({ pathname: "/new-group", params: { group: channel.id } }))
    : fields.invite && fields.serverId
      ? () => away(() => router.push({ pathname: "/invite/[serverId]", params: { serverId: fields.serverId! } }))
      : undefined;

  const timerLine = dmCallStatus({ status: phase === "connecting" || phase === "reconnecting" ? phase : "", ringing: phase === "ringing" || ringingIds.length > 0, timer: phaseInCall(phase) ? timer : undefined });
  const subtitle =
    timerLine === "connecting" ? t`Connecting…` : timerLine === "reconnecting" ? t`Reconnecting…` : timerLine === "ringing" ? t`Ringing…` : timerLine === "time" ? timer : undefined;
  const dm = fields.dm;
  const hearing = hearingButton({ deafen: s.deafen, canListen: s.canListen });

  return (
    <View testID="voice-in-call" style={{ flex: 1, backgroundColor: palette.frame }}>
      <GestureDetector gesture={pull}>
        <CallPullable.Provider value={pullable}>
        <Animated.View style={[{ flex: 1 }, follow]}>
          {dm ? (
            // the DM call's top row (web DmCallRoom PhoneCall, dmCall.css): plain buttons, the name and the time; the name opens the chat
            <View testID="call-top" style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 56, paddingHorizontal: 4 }}>
              <TopButton icon="caret-down" iconSize="xxl" plain label={t`Minimise the call`} testID="voice-back" onPress={minimise} />
              <PressScale
                testID="call-title"
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${t`Open the chat`}`}
                disabled={!fields.chat}
                onPress={() => setCallChat(!chat)}
                scale={0.98}
                style={{ flex: 1, minWidth: 0, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}
              >
                <AText autoDir variant="bodyLarge" weight="semibold" color={palette.fg} numberOfLines={1} style={{ maxWidth: "100%" }}>
                  {name}
                </AText>
                {subtitle ? (
                  <AText testID="call-subtitle" variant="caption" color={palette.fg2} numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
                    {subtitle}
                  </AText>
                ) : null}
              </PressScale>
              <TopButton icon="speaker-high" plain label={t`Speaker and microphone`} testID="call-output" onPress={() => setSheet("output")} />
              {fields.group ? <TopButton icon="user-plus" plain label={t`Add people`} testID="call-add-people" onPress={addPeople!} /> : null}
            </View>
          ) : (
            // a server call's top row (web VoiceChannel CallTop): the arrow, the room's name, then hearing, an invite and the chat
            <View testID="call-top" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: CALL_EDGE, paddingTop: 8, paddingBottom: 8 }}>
              <TopButton icon="caret-down" label={t`Back`} testID="voice-back" onPress={minimise} />
              <View
                testID="call-title"
                accessible
                accessibilityRole="header"
                accessibilityLabel={name}
                style={{ flexShrink: 1, minWidth: 0, height: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: palette.field }}
              >
                <Icon name="speaker-high" size="menu" color={palette.muted} />
                <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {name}
                </AText>
              </View>
              <View style={{ flex: 1 }} />
              <TopButton
                icon={hearing.icon}
                off={hearing.off}
                disabled={hearing.disabled}
                label={hearing.label === "undeafen" ? t`Undeafen` : t`Deafen`}
                testID="call-deafen"
                onPress={() => {
                  haptics.light();
                  void call.toggleDeafen();
                }}
                // the phone's own choice of speaker, earpiece or headset: a long press
                onLongPress={() => setSheet("output")}
              />
              {fields.invite ? <TopButton icon="user-plus" label={t`Create invite`} testID="call-add-people" onPress={addPeople!} /> : null}
              {fields.chat ? <TopButton icon="chat-circle" label={t`Room chat`} testID="call-chat" onPress={() => setCallChat(!chat)} /> : null}
            </View>
          )}
          {fields.server ? (
            <View style={{ paddingHorizontal: CALL_EDGE + 12, paddingBottom: 6 }}>
              <RoomStatusLine channel={channel} />
            </View>
          ) : null}

          {hero ? (
            <CallHero channel={channel} phase={phase} error={s.error} />
          ) : (
            <>
              {fields.stage ? <StagePanel channel={channel} /> : null}
              <WeakNetworkSign />
              <View style={{ flex: 1 }}>
                {screen.focus ? (
                  <ScreenStage focus={screen.focus} selfId={selfId} onChoose={screen.choose} onOpen={(id) => setSheet({ participant: id })} />
                ) : dm ? (
                  <DmTiles selfId={selfId} waiting={waiting} onOpen={(id) => setSheet({ participant: id })} />
                ) : (
                  <ParticipantGrid selfId={selfId} onOpen={(id) => setSheet({ participant: id })} />
                )}
              </View>
              {/* alone with nobody rung: the others' faces and the line that the call stays open (web AloneView) */}
              {phase === "alone" && waiting.length === 0 ? <CallAlone channel={channel} selfId={selfId} /> : null}
              {mine && room ? (
                <View style={{ alignItems: "center", paddingTop: 8, paddingBottom: 8 }}>
                  <PillButton icon={room.locked ? "call-lock" : "call-lock-open"} label={t`Room controls`} testID="voice-room-controls" onPress={() => setSheet("room")} />
                </View>
              ) : null}
              <CallStatus />
            </>
          )}
        </Animated.View>
        </CallPullable.Provider>
      </GestureDetector>

      {phase === "ended" ? (
        <View style={{ height: 110 }} />
      ) : (
        <CallControls
          variant={dm ? "dm" : "server"}
          live={live}
          hangUpLabel={phase === "ringing" ? t`Cancel` : phase === "unavailable" ? t`Close` : undefined}
          onChat={dm && fields.chat ? () => setCallChat(true) : undefined}
          onMore={dm ? () => setSheet("more") : undefined}
          onSoundboard={fields.server ? () => setSheet(sheet === "soundboard" ? undefined : "soundboard") : undefined}
          soundboardOpen={sheet === "soundboard"}
          soundboardAllowed={fields.soundboard}
          onLeave={hangUp}
        />
      )}

      {dm ? <CallMoreSheet visible={sheet === "more"} live={live} onClose={close} onAway={away} /> : null}
      <OutputSheet visible={sheet === "output"} onClose={close} />
      {fields.server ? <SoundboardSheet channel={channel} visible={sheet === "soundboard"} onClose={close} /> : null}
      {mine && room ? <RoomControlsSheet channel={channel} info={room} visible={sheet === "room"} onClose={close} onChanged={() => onRoomChanged?.()} /> : null}
      <ParticipantSheet channel={channel} userId={typeof sheet === "object" ? sheet.participant : undefined} temporary={!!room?.temporaryFor} onClose={close} />
      <CallChatSheet
        channelId={fields.chat?.channelId}
        linked={!!fields.chat?.linked}
        fallback={!!fields.chat?.fallback}
        visible={chat && !!fields.chat}
        onClose={() => setCallChat(false)}
        onOpenChannel={(id) => away(() => router.push({ pathname: "/channel/[id]", params: { id } }))}
      />
    </View>
  );
}

/**
 * The "weak connection" sign (web: WeakNetworkSign): what the app did to
 * keep the call going. Nothing shows on a good connection. A commentary
 * room that sends this listener sound only (too many watching) says so in
 * the same place.
 */
function WeakNetworkSign() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { network, voiceOnly } = useStoreFields(callStore, ["network", "voiceOnly"] as const);
  if (network === "good" && !voiceOnly) return null;
  return (
    <View
      testID={voiceOnly ? "voice-only-sign" : "voice-weak-network"}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={{
        marginHorizontal: CALL_EDGE,
        marginBottom: 8,
        minHeight: 36,
        paddingHorizontal: 12,
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.borderSubtle,
        backgroundColor: palette.floating,
      }}
    >
      <Icon name={voiceOnly ? "video-camera-slash" : "wifi-slash"} size="menu" color={palette.warningText} />
      <AText variant="smallLoose" weight="medium" color={palette.fg} style={{ flexShrink: 1 }}>
        {voiceOnly
          ? t`Zrzur is showing the voice only right now: too many people are watching.`
          : network === "bad"
            ? t`Very weak connection. Video is paused, sound stays on.`
            : t`Weak connection. Video is lowered to keep the call.`}
      </AText>
    </View>
  );
}

/**
 * Above the bar (web: VoiceCallCardStatus on a phone): an error in the
 * warning colour, the connection state ("Connected" fades after 5 s), a
 * notice such as "Reconnected", and Rejoin after reconnecting failed.
 */
function CallStatus() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const text = useVoiceText();
  const s = useStoreFields(callStore, ["status", "error", "canRejoin", "notice", "justConnected"] as const);
  const showState = s.status !== "connected" || s.justConnected;
  const notice = s.notice?.kind === "reconnected" ? t`Reconnected` : undefined;
  const rejoin = s.status === "disconnected" && s.canRejoin;
  if (!showState && !notice && !s.error && !rejoin) return null;
  return (
    <View
      testID="voice-status"
      accessibilityLiveRegion="polite"
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 12, rowGap: 4, paddingHorizontal: 16, paddingBottom: 4 }}
    >
      {s.error ? (
        <AText variant="small" color={palette.warningText} accessibilityRole="alert" style={{ textAlign: "center", flexShrink: 1 }}>
          {text.error(s.error)}
        </AText>
      ) : null}
      {showState ? (
        <AText testID="voice-state" variant="label" weight="semibold" color={s.status === "connected" ? palette.onlineText : palette.muted}>
          {text.status(s.status)}
        </AText>
      ) : null}
      {notice ? (
        <AText variant="small" weight="medium" color={palette.fg2}>
          {notice}
        </AText>
      ) : null}
      {rejoin ? <Button size="sm" label={t`Rejoin`} testID="voice-rejoin" onPress={() => call.rejoin()} /> : null}
    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { editStage, endStage, inviteToSpeak, lowerHand, moveToAudience, raiseHand, type StageState } from "@zrzur/sdk/solid/voiceExtras";
import { type ComponentProps, type ReactNode, useState } from "react";
import { TextInput, View } from "react-native";

import { inputDirStyle } from "@/ui/kit/bidi";
import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { UserAvatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { PressScale } from "@/ui/kit/Press";

import { call, callStore } from "../call";
import { mayActOn, stageRoles } from "../logic";
import { useStore } from "../store";
import { Note, PillButton } from "./parts";
import { radius } from "@/theme/tokens";

const EMPTY: StageState = { speakers: [], hands: [] };
const LISTENER_FACES = 5;

/**
 * A stage's controls above the call (web: features/voice/stage/StagePanel,
 * the tidier panel): a kicker with the live dot, "Stage" and the counts over
 * the topic, the pencil beside it, speakers as chips, raised hands for
 * moderators in the warning colour, and a foot with the listeners' faces
 * and the actions across the row (Close the stage first, away from the main
 * button). Buttons that act on someone show only when the server allows it.
 */
export function StagePanel({ channel }: { channel: Channel }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId() ?? "";
  const stage = useStore(callStore, (s) => s.stage) ?? EMPTY;
  const facts = useFields(channel, (c) => ({
    moderator: c.havePermission("MuteMembers"),
    // closing takes everyone out of the call: the server wants both
    mayClose: c.havePermission("MuteMembers") && c.havePermission("MoveMembers"),
    inCall: [...c.voiceParticipants.keys()],
    serverId: c.serverId,
    ownerId: c.server?.ownerId,
  }));
  const moderator = !!facts?.moderator;
  const roles = stageRoles(stage, facts?.inCall ?? [], me);
  /** only people the server lets you act on get the buttons (web mayActOn) */
  const mayAct = (id: string) =>
    mayActOn(facts?.ownerId, me, id, (userId) =>
      facts?.serverId ? client.serverMembers.getByKey({ server: facts.serverId, user: userId })?.ranking : undefined,
    );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [topic, setTopic] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);

  const keep = (state: StageState) => call.setStage(state);
  /** Save (the button, or Return in the field) */
  const saveTopic = () =>
    void act(async () => {
      keep(await editStage(client, channel, topic.trim() || undefined));
      setEditing(false);
    });
  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const user = (id: string) => client.users.get(id);
  const nameOf = (id: string) => user(id)?.displayName ?? user(id)?.username ?? "";

  return (
    <View
      testID="stage-panel"
      accessibilityLabel={t`Stage`}
      style={{ marginHorizontal: 16, marginBottom: 12, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 12, borderRadius: radius.lg, backgroundColor: palette.field }}
    >
      <View style={{ flexDirection: "row", alignItems: editing ? "center" : "flex-start", gap: 12, minHeight: 40 }}>
        <View style={{ marginTop: editing ? 0 : 2 }} aria-hidden>
          <Icon name="waveform" size="xl" color={palette.accent} />
        </View>
        {editing ? (
          <TextInput
            testID="stage-topic-field"
            value={topic}
            onChangeText={setTopic}
            maxLength={120}
            autoFocus
            accessibilityLabel={t`Topic`}
            placeholder={t`Topic`}
            placeholderTextColor={palette.muted}
            selectionColor={palette.accent}
            keyboardAppearance={palette.dark ? "dark" : "light"}
            // Return saves, as the Save button
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            onSubmitEditing={() => {
              if (!busy) saveTopic();
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: radius.md,
              paddingHorizontal: 12,
              backgroundColor: palette.frame,
              color: palette.fg,
              fontSize: 16,
              fontFamily: fontFamily(i18n.locale),
              ...inputDirStyle(topic),
            }}
          />
        ) : (
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* the kicker: a live dot, the word Stage and the counts (web Kicker) */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
              <View style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: palette.accent }} />
              <AText variant="caption" weight="semibold" color={palette.fg2}>
                {t`Stage`}
              </AText>
              <Dot />
              <AText testID="stage-speaker-count" variant="caption" weight="medium" color={palette.fg2} style={{ fontVariant: ["tabular-nums"] }}>
                {t`Speakers: ${String(roles.speakers.length)}`}
              </AText>
              <Dot />
              <AText testID="stage-audience-count" variant="caption" weight="medium" color={palette.fg2} style={{ fontVariant: ["tabular-nums"] }}>
                {t`Listening: ${String(roles.audience.length)}`}
              </AText>
            </View>
            <AText
              autoDir
              testID="stage-topic"
              variant="bodyLarge"
              weight={stage.topic ? "semibold" : "medium"}
              color={stage.topic ? palette.fg : palette.muted}
              accessibilityRole="header"
              numberOfLines={2}
            >
              {stage.topic ?? t`No topic yet`}
            </AText>
          </View>
        )}
        {moderator && !editing ? (
          <PressScale
            testID="stage-edit-topic"
            accessibilityRole="button"
            accessibilityLabel={t`Edit topic`}
            onPress={() => {
              setTopic(stage.topic ?? "");
              setEditing(true);
            }}
            scale={0.94}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              marginTop: -2,
              marginEnd: -6,
              borderRadius: radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? palette.navHover : "transparent",
            })}
          >
            <Icon name="pencil-simple" size="menu" color={palette.iconMuted} />
          </PressScale>
        ) : null}
      </View>
      {editing ? (
        <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
          <PillButton tone="text" size="sm" label={t`Cancel`} onPress={() => setEditing(false)} />
          <PillButton
            tone="primary"
            size="sm"
            label={t`Save`}
            testID="stage-topic-save"
            disabled={busy}
            onPress={saveTopic}
          />
        </View>
      ) : null}

      {roles.speakers.length ? (
        <View accessibilityLabel={t`Speakers`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {roles.speakers.map((id) => (
            <Speaker key={id} id={id} name={nameOf(id)}>
              {moderator && id !== me && mayAct(id) ? (
                <PillButton
                  tone="text"
                  size="sm"
                  label={t`Back to listeners`}
                  disabled={busy}
                  testID={`stage-demote-${id}`}
                  onPress={() => void act(async () => keep(await moveToAudience(client, channel, id)))}
                />
              ) : null}
            </Speaker>
          ))}
        </View>
      ) : null}

      {moderator && roles.hands.length ? (
        <View accessibilityLabel={t`Asking to speak`} style={{ gap: 6, marginTop: 12 }}>
          {roles.hands.map((id) => (
            <Hand key={id} id={id} name={nameOf(id)}>
              {mayAct(id) ? (
                <>
                  <PillButton
                    tone="primary"
                    size="sm"
                    label={t`Give the floor`}
                    disabled={busy}
                    testID={`stage-invite-${id}`}
                    onPress={() => void act(async () => keep(await inviteToSpeak(client, channel, id)))}
                  />
                  <PillButton
                    tone="text"
                    size="sm"
                    label={t`Put hand down`}
                    disabled={busy}
                    testID={`stage-lower-${id}`}
                    onPress={() => void act(async () => keep(await lowerHand(client, channel, id)))}
                  />
                </>
              ) : null}
            </Hand>
          ))}
        </View>
      ) : null}

      {/* the foot: who listens as faces, then the actions across the row (web Foot) */}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: 16,
          rowGap: 8,
          marginTop: 12,
          paddingTop: 12,
          borderTopWidth: 1,
          borderTopColor: palette.borderSubtle,
        }}
      >
        {roles.audience.length ? <Listeners ids={roles.audience} /> : null}
        {confirmEnd ? (
          <View
            accessibilityLabel={t`Close the stage`}
            style={{ flexBasis: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 }}
          >
            <AText variant="small" color={palette.fg2} style={{ flexShrink: 1 }}>
              {t`Everyone leaves the stage.`}
            </AText>
            <PillButton tone="text" size="sm" label={t`Cancel`} onPress={() => setConfirmEnd(false)} />
            <PillButton
              tone="danger"
              size="sm"
              label={t`Close the stage`}
              disabled={busy}
              testID="stage-end-confirm"
              onPress={() =>
                void act(async () => {
                  keep(await endStage(client, channel));
                  setConfirmEnd(false);
                })
              }
            />
          </View>
        ) : (
          <View style={{ flexBasis: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            {/* away from the main button: it ends the stage for all */}
            {facts?.mayClose ? <Action tone="text" label={t`Close the stage`} testID="stage-end" onPress={() => setConfirmEnd(true)} /> : null}
            {roles.mine === "hand" ? (
              <Action label={t`Put hand down`} disabled={busy} testID="stage-lower-hand" onPress={() => void act(async () => keep(await lowerHand(client, channel)))} />
            ) : null}
            {roles.mine === "speaker" ? (
              <Action label={t`Back to listeners`} disabled={busy} testID="stage-stop-speaking" onPress={() => void act(async () => keep(await moveToAudience(client, channel)))} />
            ) : null}
            {roles.mine === "audience" && !moderator ? (
              <Action
                tone="primary"
                icon="hand-waving"
                label={t`Ask to speak`}
                disabled={busy}
                testID="stage-raise-hand"
                onPress={() => void act(async () => keep(await raiseHand(client, channel)))}
              />
            ) : null}
            {moderator && roles.mine !== "speaker" ? (
              <Action
                tone="primary"
                icon="microphone"
                label={t`Speak`}
                disabled={busy}
                testID="stage-speak"
                onPress={() => void act(async () => keep(await inviteToSpeak(client, channel, "@me")))}
              />
            ) : null}
          </View>
        )}
      </View>
      {error ? (
        <View style={{ marginTop: 8 }}>
          <Note alert size={13}>
            {error}
          </Note>
        </View>
      ) : null}
    </View>
  );
}

/** "·" between the kicker's parts, in the muted colour */
function Dot() {
  const { palette } = useTheme();
  return (
    <AText variant="caption" color={palette.muted} aria-hidden>
      ·
    </AText>
  );
}

/** One of the foot's actions: they share the row on a phone (web Actions: flex 1, 44 px) */
function Action(props: ComponentProps<typeof PillButton>) {
  return (
    <View style={{ flexGrow: 1 }}>
      <PillButton {...props} fill />
    </View>
  );
}

/** Who is listening: up to five faces, each over the last with a ring in the box colour, then +n */
function Listeners({ ids }: { ids: string[] }) {
  const { palette } = useTheme();
  const client = useClient();
  const more = ids.length - LISTENER_FACES;
  return (
    <View aria-hidden style={{ flexDirection: "row", alignItems: "center", paddingStart: 6 }}>
      {ids.slice(0, LISTENER_FACES).map((id) => (
        <View key={id} style={{ marginStart: -6, borderRadius: radius.full, borderWidth: 2, borderColor: palette.field }}>
          <UserAvatar user={client.users.get(id)} size={24} />
        </View>
      ))}
      {more > 0 ? (
        <AText variant="caption" weight="semibold" color={palette.fg2} style={{ marginStart: 6, fontVariant: ["tabular-nums"] }}>
          {`+${more}`}
        </AText>
      ) : null}
    </View>
  );
}

/** A speaker as a chip: face 24, name 14/500, a small text button inside (web Speaker) */
function Speaker({ id, name, children }: { id: string; name: string; children?: ReactNode }) {
  const { palette } = useTheme();
  const client = useClient();
  return (
    <View
      testID={`stage-speaker-${id}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        maxWidth: "100%",
        minHeight: 32,
        paddingVertical: 4,
        paddingStart: 4,
        paddingEnd: children ? 0 : 12,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: palette.borderSubtle,
        backgroundColor: palette.field,
      }}
    >
      <UserAvatar user={client.users.get(id)} size={24} />
      <AText autoDir variant="label" weight="medium" color={palette.fg} style={{ flexShrink: 1 }} numberOfLines={1}>
        {name}
      </AText>
      {children}
    </View>
  );
}

/** Someone asking to speak: the warning colour, quietly (web Hand: 10 % fill, 24 % border) */
function Hand({ id, name, children }: { id: string; name: string; children?: ReactNode }) {
  const { palette } = useTheme();
  const client = useClient();
  return (
    <View
      testID={`stage-hand-${id}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 8,
        minHeight: 40,
        paddingVertical: 4,
        paddingStart: 10,
        paddingEnd: 6,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: tint(palette.warningText, "3D"),
        backgroundColor: tint(palette.warningText, "1A"),
      }}
    >
      <Icon name="hand-waving" size="menu" color={palette.warningText} />
      <UserAvatar user={client.users.get(id)} size={24} />
      <AText autoDir variant="label" weight="medium" color={palette.fg} style={{ flex: 1, minWidth: 80 }} numberOfLines={1}>
        {name}
      </AText>
      {children}
    </View>
  );
}

/** A hex colour at an alpha (two hex digits); other colour forms stay as they are */
function tint(colour: string, alpha: string): string {
  return /^#[0-9a-f]{6}$/i.test(colour) ? `${colour}${alpha}` : colour;
}

import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { inputDirStyle } from "@/ui/kit/bidi";
import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, Sheet } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { Icon, type IconName } from "@/ui/Icon";
import { ControlRow, Toggle } from "@/ui/settings/parts";

import { ROOM_LIMIT_MAX, type RoomInfo, stepLimit } from "../logic";
import { canLetIn, type FoundState, foundState, isRoomMuted, type RoomChannel, roomActions, roomGuests, roomRemoved, roomRole } from "../roomAccess";
import { Note, PillButton, SheetTitle } from "./parts";
import { radius } from "@/theme/tokens";

/** People shown for one search (web RoomControlsPanel RESULTS) */
const RESULTS = 6;
/** Typing pause before the search runs */
const SEARCH_DELAY = 250;

/**
 * The controls of a temporary room, for its owner or a moderator (web:
 * RoomControlsModal + RoomControlsPanel): name, size, locked, hidden; the
 * people inside (mute here, remove, hand over); a live search to let
 * someone in; the people let in (take back) and the people removed (let
 * in again). Nobody else gets it: the server refuses every control.
 */
export function RoomControlsSheet({
  channel,
  info,
  visible,
  onClose,
  onChanged,
}: {
  channel: Channel;
  info: RoomInfo;
  visible: boolean;
  onClose: () => void;
  /** Locked, hidden or the owner changed: read the room again */
  onChanged: () => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const self = useSelfId();
  const [name, setName] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const asked = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const owner = info.temporaryFor;
  const role = roomRole(channel as unknown as RoomChannel, info, self);
  const fields = useFields(
    channel,
    (c) => {
      const room = c as unknown as RoomChannel;
      const inCall = [...c.voiceParticipants.keys()];
      return {
        name: c.name ?? "",
        limit: c.voice?.maxUsers ?? 0,
        inside: inCall.filter((id) => id !== self && !client.users.get(id)?.bot),
        muted: inCall.filter((id) => isRoomMuted(room, id)),
        // let in and not inside (web: guests)
        guests: roomGuests(room, info).filter((id) => !c.voiceParticipants.has(id)),
        removed: roomRemoved(room, info),
        found: found.map((id) => ({ id, state: foundState(room, info, id, (c.server?.channels ?? []) as unknown as RoomChannel[]) })),
      };
    },
    [self, info.temporaryFor, found.join(",")],
  );

  const serverId = channel.serverId;
  const nameOf = (id: string) => client.serverMembers.getByKey({ server: serverId, user: id })?.displayName ?? client.users.get(id)?.displayName ?? client.users.get(id)?.username ?? t`Someone`;
  const limit = fields?.limit ?? 0;
  const shownName = name ?? fields?.name ?? "";
  const actions = roomActions(client.api, channel.id);

  async function run(action: () => Promise<unknown>, done?: string) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await action();
      if (done) setNotice(done);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPending(false);
    }
  }

  const editRoom = (data: { locked?: boolean; hidden?: boolean; owner?: string }) =>
    run(async () => {
      await actions.edit(data);
      onChanged();
    });

  const letIn = (id: string) => void run(() => actions.letIn(id), t`${nameOf(id)} can join now.`);

  // live search: runs after a short pause, and only the latest answer counts (web)
  async function search(text: string) {
    const ask = ++asked.current;
    if (!text) {
      setFound([]);
      setSearched(false);
      setSearching(false);
      return;
    }
    const server = channel.server;
    if (!server) return;
    setSearching(true);
    try {
      const result = await server.queryMembersExperimental(text);
      if (ask !== asked.current) return;
      setFound(
        result.members
          .map((member) => member.id.user)
          .filter((id) => id !== self && !client.users.get(id)?.bot)
          .slice(0, RESULTS),
      );
      setSearched(true);
    } catch (err) {
      if (ask === asked.current) setError(describeError(err));
    } finally {
      if (ask === asked.current) setSearching(false);
    }
  }
  const typed = (text: string) => {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void search(text.trim()), SEARCH_DELAY);
  };

  const field = {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.card,
    paddingHorizontal: 12,
    backgroundColor: palette.field,
    color: palette.fg,
    fontSize: 16,
    fontFamily: fontFamily(i18n.locale),
  };

  const inside = fields?.inside ?? [];
  const guests = fields?.guests ?? [];
  const removed = fields?.removed ?? [];
  const muted = new Set(fields?.muted ?? []);

  return (
    <Sheet visible={visible} onClose={onClose} testID="room-controls-sheet">
      <SheetTitle>{role === "moderator" ? t`Moderate room` : t`Your room`}</SheetTitle>
      {role === "moderator" ? (
        <Note>{t`You are moderating ${nameOf(owner ?? "")}'s room.`}</Note>
      ) : (
        <Note>{t`This room is yours while you are in it. It is removed when everyone has left.`}</Note>
      )}

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <TextInput
          testID="room-name"
          value={shownName}
          onChangeText={setName}
          maxLength={32}
          accessibilityLabel={t`Room name`}
          placeholder={t`Room name`}
          placeholderTextColor={palette.muted}
          style={[field, inputDirStyle(shownName)]}
        />
        <PillButton
          tone="primary"
          label={t`Save`}
          testID="room-rename"
          disabled={pending || !shownName.trim() || shownName.trim() === fields?.name}
          onPress={() =>
            void run(async () => {
              await channel.edit({ name: shownName.trim() });
              setName(null);
            })
          }
        />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <AText variant="bodyLarge" weight="medium" color={palette.fg} style={{ flex: 1 }}>
          {t`People at most`}
        </AText>
        <Step icon="minus" label={t`Fewer people`} testID="room-limit-less" disabled={pending || limit === 0} onPress={() => void run(() => channel.edit({ voice: { max_users: stepLimit(limit, -1) } } as never))} />
        <AText testID="room-limit" accessibilityLiveRegion="polite" variant="bodyLarge" weight="semibold" color={palette.fg} style={{ minWidth: 72, textAlign: "center" }}>
          {limit ? String(limit) : t`No limit`}
        </AText>
        <Step icon="plus" label={t`More people`} testID="room-limit-more" disabled={pending || limit >= ROOM_LIMIT_MAX} onPress={() => void run(() => channel.edit({ voice: { max_users: stepLimit(limit, 1) } } as never))} />
      </View>

      <RowGroup>
        <ControlRow
          first
          icon="lock-simple"
          title={t`Locked`}
          description={t`Only the people you let in can join. People already inside stay.`}
          control={<Toggle testID="room-lock" label={t`Locked`} value={info.locked} disabled={pending} onChange={(v) => void editRoom({ locked: v })} />}
        />
        <ControlRow
          icon="eye-slash"
          title={t`Hidden`}
          description={t`Only the people you let in can see the room.`}
          control={<Toggle testID="room-hide" label={t`Hidden`} value={info.hidden} disabled={pending} onChange={(v) => void editRoom({ hidden: v })} />}
        />
      </RowGroup>

      {inside.length ? (
        <View style={{ gap: 6 }}>
          <GroupTitle>{t`In the room`}</GroupTitle>
          {inside.map((id) => (
            <Person key={id} testID={`room-person-${id}`} name={nameOf(id)} tags={[...(id === owner ? [t`Owner`] : []), ...(muted.has(id) ? [t`Muted here`] : [])]}>
              {id !== owner ? (
                <>
                  <IconAction
                    icon={muted.has(id) ? "microphone-slash" : "microphone"}
                    label={muted.has(id) ? t`Unmute ${nameOf(id)} in this room` : t`Mute ${nameOf(id)} in this room`}
                    selected={muted.has(id)}
                    testID={`room-mute-${id}`}
                    disabled={pending}
                    onPress={() => void run(() => (muted.has(id) ? actions.unmute(id) : actions.mute(id)))}
                  />
                  <IconAction
                    icon="user-minus"
                    danger
                    label={t`Remove ${nameOf(id)} from the room`}
                    testID={`room-remove-${id}`}
                    disabled={pending}
                    onPress={() => void run(() => actions.remove(id), t`${nameOf(id)} was removed and can't come back until you let them in.`)}
                  />
                  <IconAction
                    icon="crown"
                    label={t`Hand over the room`}
                    testID={`room-give-${id}`}
                    disabled={pending}
                    onPress={() =>
                      void editRoom({ owner: id }).then(() => {
                        onClose();
                      })
                    }
                  />
                </>
              ) : null}
            </Person>
          ))}
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <GroupTitle>{t`Let someone in`}</GroupTitle>
        <TextInput
          testID="room-find"
          value={query}
          onChangeText={typed}
          onSubmitEditing={() => {
            clearTimeout(timer.current);
            void search(query.trim());
          }}
          maxLength={64}
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel={t`Find a member of this server`}
          placeholder={t`Find a member of this server`}
          placeholderTextColor={palette.muted}
          returnKeyType="search"
          style={[field, { flex: undefined }, inputDirStyle(query)]}
        />
        <Note size={13}>{t`The people you let in can join and see the room while it is locked or hidden.`}</Note>
        {(fields?.found ?? []).map(({ id, state }) => (
          <Person key={id} testID={`room-found-${id}`} name={nameOf(id)} tags={foundTag(state, t)}>
            {canLetIn(state) ? (
              <PillButton
                tone="primary"
                label={state.kind === "removed" ? t`Let in again` : t`Let in`}
                testID={`room-let-in-${id}`}
                disabled={pending}
                onPress={() => letIn(id)}
              />
            ) : null}
          </Person>
        ))}
        {searching && !found.length ? <Note>{t`Searching…`}</Note> : null}
        {searched && !searching && !found.length ? <Note>{t`Nobody in this server by that name.`}</Note> : null}
      </View>

      {guests.length ? (
        <View style={{ gap: 6 }}>
          <GroupTitle>{t`People you let in`}</GroupTitle>
          {guests.map((id) => (
            <Person key={id} name={nameOf(id)}>
              <PillButton label={t`Take back`} disabled={pending} testID={`room-guest-remove-${id}`} onPress={() => void run(() => actions.takeBack(id))} />
            </Person>
          ))}
        </View>
      ) : null}

      {removed.length ? (
        <View style={{ gap: 6 }}>
          <GroupTitle>{t`Removed from the room`}</GroupTitle>
          {removed.map((id) => (
            <Person key={id} name={nameOf(id)}>
              <PillButton label={t`Let in again`} disabled={pending} testID={`room-removed-let-in-${id}`} onPress={() => letIn(id)} />
            </Person>
          ))}
        </View>
      ) : null}

      <View style={{ paddingBottom: 8 }}>
        {error ? <Note alert>{error}</Note> : notice ? <Note>{notice}</Note> : null}
      </View>
    </Sheet>
  );
}

/** What a person found by the search is, seen from this room (web FoundNote) */
function foundTag(state: FoundState, t: ReturnType<typeof useLingui>["t"]): string[] {
  switch (state.kind) {
    case "owner":
      return [t`Owner`];
    case "here":
      return [t`In the room`];
    case "letIn":
      return [t`Can join`];
    case "removed":
      return [t`Removed`];
    case "elsewhere":
      return state.room ? [t`In ${state.room}`] : [];
    default:
      return [];
  }
}

function GroupTitle({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText variant="small" weight="semibold" color={palette.muted} accessibilityRole="header">
      {children}
    </AText>
  );
}

function IconAction({ icon, label, onPress, disabled, selected, danger, testID }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; danger?: boolean; testID: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.card,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.tonalHover : palette.tonal,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size="menu" color={danger || selected ? palette.danger : palette.fg} />
    </Pressable>
  );
}

function Person({ name, tags = [], testID, children }: { name: string; tags?: string[]; testID?: string; children?: React.ReactNode }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AText autoDir variant="bodyTight" weight="medium" color={palette.fg} numberOfLines={1}>
          {name}
        </AText>
        {tags.length ? (
          <AText variant="small" color={palette.muted} numberOfLines={1}>
            {tags.join(" · ")}
          </AText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Step({ icon, label, onPress, disabled, testID }: { icon: "minus" | "plus"; label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.card,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.tonalHover : palette.tonal,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size="menu" color={palette.fg} />
    </Pressable>
  );
}

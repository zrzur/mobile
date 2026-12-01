import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable } from "react-native";

import { describeError } from "@/auth/errorText";
import { forgetMediaPlayers, setAlwaysLoadMediaPlayers, usePlayerConsent } from "@/chat/rich/playerConsent";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";

import { directMessagesFriendsOnly } from "../accountLogic";
import { InlineError, SettingsPage, SettingsSection, Toggle } from "../parts";
import { PickerSheet } from "../server/controls";
import { AccountRow, RowButton } from "./Account";
import {
  type DmPrivacy,
  type FriendRequestPrivacy,
  type GroupPrivacy,
  PRIVACY_DEFAULTS,
  type Privacy,
  type PrivacyAudience,
  hasNewerPrivacy,
  optimisticPrivacy,
} from "./privacyModel";

type Picking = "dm" | "friends" | "groups" | "profile" | "mutuals" | null;

/** A select under a row's text (web FloatingSelect on a phone) */
function SelectBox({ label, value, onPress, disabled, testID }: { label: string; value: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="combobox"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        borderRadius: radius.md,
        backgroundColor: palette.frame,
        borderWidth: 1,
        borderColor: palette.fieldBorder,
        paddingStart: 12,
        paddingEnd: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <AText variant="bodyTight" color={palette.fg} style={{ flex: 1 }} numberOfLines={1}>
        {value}
      </AText>
      <Icon name="caret-down" size="md" color={palette.muted} />
    </Pressable>
  );
}

/**
 * Privacy (web user/Privacy.tsx): who can reach you and who sees what of
 * you. Every setting is enforced by the server; this page only reads and
 * changes them. Under 18, or without a stated age, the server keeps some of
 * them narrower and the wider choices are not offered. SDK 2.1.0 doesn't
 * know the newer fields, so they are typed in privacyModel.ts.
 */
export function PrivacyPage() {
  const { t } = useLingui();
  const client = useClient();
  // the same choice the chat's embeds read (src/chat/rich/playerConsent)
  const players = usePlayerConsent();
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [band, setBand] = useState<string>();
  const [error, setError] = useState<string>();
  const [picking, setPicking] = useState<Picking>(null);

  useEffect(() => {
    let alive = true;
    client.users
      .fetchPrivacy()
      .then((p) => alive && setPrivacy({ ...PRIVACY_DEFAULTS, ...(p as Partial<Privacy>) }))
      .catch(() => alive && setUnavailable(true));
    client.account
      .fetchAge()
      .then((a) => alive && setBand(a?.band))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client]);

  const current = privacy ?? PRIVACY_DEFAULTS;
  const disabled = unavailable || !privacy;
  const newer = hasNewerPrivacy(privacy);
  const young = directMessagesFriendsOnly(band);
  // the private account decides every row while it is on
  const locked = !!current.private_account;
  const lockedText = t`Set by your private account.`;
  const notYet = !newer && !disabled ? t`Not available on this server yet.` : undefined;
  const activityFeature = !!(client.configuration?.features as { rich_presence?: boolean } | undefined)?.rich_presence;

  const change = async (update: Partial<Privacy>) => {
    const before = privacy;
    if (!before) return;
    setError(undefined);
    setPrivacy(optimisticPrivacy(before, update));
    try {
      // the server answers with every setting as it is enforced
      const saved = await client.users.editPrivacy(update as never);
      setPrivacy({ ...PRIVACY_DEFAULTS, ...(saved as Partial<Privacy>) });
    } catch (err) {
      setPrivacy(before);
      setError(describeError(err));
    }
  };

  const dmOptions: { value: DmPrivacy; label: string }[] = [
    ...(young
      ? []
      : [
          { value: "Everyone" as const, label: t`Everyone` },
          { value: "Mutual" as const, label: t`Friends and server members` },
        ]),
    { value: "Friends", label: t`Friends only` },
  ];
  const friendOptions: { value: FriendRequestPrivacy; label: string }[] = [
    ...(young ? [] : [{ value: "Everyone" as const, label: t`Everyone` }]),
    { value: "Mutual", label: t`Server and group members` },
    { value: "Nobody", label: t`Nobody` },
  ];
  const groupOptions: { value: GroupPrivacy; label: string }[] = [
    { value: "Everyone", label: t`Everyone` },
    { value: "Friends", label: t`Friends only` },
    { value: "Nobody", label: t`Nobody` },
  ];
  const audienceOptions: { value: PrivacyAudience; label: string }[] = [
    { value: "Mutual", label: t`Friends and server members` },
    { value: "Friends", label: t`Friends only` },
    { value: "Nobody", label: t`Only you` },
  ];
  const labelOf = <T extends string>(options: { value: T; label: string }[], value: T) => options.find((o) => o.value === value)?.label ?? value;

  const dmValue = current.direct_messages ?? "Mutual";
  const friendValue = current.friend_requests ?? "Everyone";
  const groupValue = current.group_invites ?? "Friends";
  const profileValue = current.profile ?? "Mutual";
  const mutualsValue = current.mutuals ?? "Mutual";
  const togglePrivate = () => void change({ private_account: !current.private_account });
  const toggleRequests = () => void change({ message_requests_off: !current.message_requests_off });

  return (
    <SettingsPage title={t`Privacy`} testID="settings-privacy">
      <SettingsSection
        title=""
        description={unavailable ? t`These settings aren't available right now.` : young ? t`Under 18 or without a stated age, some choices stay narrower.` : undefined}
      >
        <RowGroup>
          <AccountRow
            first
            icon="lock-simple"
            title={t`Private account`}
            description={notYet ?? t`Only friends see your profile, badges, look, online status and activity. Others see your name and picture only.`}
            controls={<Toggle label={t`Private account`} value={locked} disabled={disabled || !newer} onChange={togglePrivate} testID="privacy-private-account" />}
          />
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Who can reach you`}>
        <RowGroup>
          <AccountRow
            first
            icon="chat-circle"
            title={t`Direct messages`}
            description={locked ? lockedText : young ? t`Under 18: friends only.` : t`Anyone you write to first can always reply.`}
            below={<SelectBox label={t`Direct messages`} value={labelOf(dmOptions, dmValue)} disabled={disabled || locked} onPress={() => setPicking("dm")} testID="privacy-dm" />}
          />
          <AccountRow
            icon="tray"
            title={t`Message requests`}
            description={locked ? lockedText : young ? t`Under 18: always on.` : t`First messages from non-friends wait for your OK.`}
            controls={<Toggle label={t`Message requests`} value={!current.message_requests_off} disabled={disabled || young || locked} onChange={toggleRequests} testID="privacy-message-requests" />}
          />
          <AccountRow
            icon="user-plus"
            title={t`Friend requests`}
            description={locked ? lockedText : (notYet ?? (young ? t`Under 18: server and group members only.` : undefined))}
            below={
              <SelectBox label={t`Friend requests`} value={labelOf(friendOptions, friendValue)} disabled={disabled || !newer || locked} onPress={() => setPicking("friends")} testID="privacy-friend-requests" />
            }
          />
          <AccountRow
            icon="users-three"
            title={t`Group chats`}
            description={locked ? lockedText : undefined}
            below={<SelectBox label={t`Group chats`} value={labelOf(groupOptions, groupValue)} disabled={disabled || locked} onPress={() => setPicking("groups")} testID="privacy-groups" />}
          />
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Who can see you`}>
        <RowGroup>
          <AccountRow
            first
            icon="identification-card"
            title={t`Profile`}
            description={locked ? lockedText : (notYet ?? t`About, banner, links and sections.`)}
            below={<SelectBox label={t`Profile`} value={labelOf(audienceOptions, profileValue)} disabled={disabled || !newer || locked} onPress={() => setPicking("profile")} testID="privacy-profile" />}
          />
          <AccountRow
            icon="users"
            title={t`What you have in common`}
            description={locked ? lockedText : (notYet ?? t`Shared friends, servers and groups.`)}
            below={
              <SelectBox label={t`What you have in common`} value={labelOf(audienceOptions, mutualsValue)} disabled={disabled || !newer || locked} onPress={() => setPicking("mutuals")} testID="privacy-mutuals" />
            }
          />
          {activityFeature ? (
            <AccountRow
              icon="waveform"
              title={t`Activity`}
              description={
                locked ? lockedText : current.share_activity ? (young ? t`Shared with your friends only.` : t`Shared with friends and server members.`) : t`Not shared.`
              }
              onPress={() => router.push({ pathname: "/user-settings/[section]", params: { section: "activity" } })}
              testID="privacy-activity"
            />
          ) : null}
          <AccountRow icon="eye-slash" title={t`Online status`} description={locked ? lockedText : t`To look offline, set your status to Invisible.`} />
        </RowGroup>
        <InlineError message={error} />
      </SettingsSection>

      <SettingsSection title={t`Media from other sites`}>
        <RowGroup>
          <AccountRow
            first
            icon="play"
            title={t`Always load media players from other sites`}
            description={t`Players load right away, and their sites see your IP address.`}
            controls={<Toggle label={t`Always load media players from other sites`} value={players.always} onChange={setAlwaysLoadMediaPlayers} testID="privacy-media-players" />}
          />
          {players.allowed.length > 0 ? (
            <AccountRow
              icon="shield"
              title={t`Sites you allowed`}
              description={players.allowed.join(" · ")}
              controls={<RowButton kind="outlined" label={t`Forget`} onPress={forgetMediaPlayers} testID="privacy-forget-players" />}
            />
          ) : null}
        </RowGroup>
      </SettingsSection>

      <PickerSheet visible={picking === "dm"} title={t`Direct messages`} options={dmOptions} value={dmValue} onPick={(v) => void change({ direct_messages: v })} onClose={() => setPicking(null)} />
      <PickerSheet
        visible={picking === "friends"}
        title={t`Friend requests`}
        options={friendOptions}
        value={friendValue}
        onPick={(v) => void change({ friend_requests: v })}
        onClose={() => setPicking(null)}
      />
      <PickerSheet visible={picking === "groups"} title={t`Group chats`} options={groupOptions} value={groupValue} onPick={(v) => void change({ group_invites: v })} onClose={() => setPicking(null)} />
      <PickerSheet visible={picking === "profile"} title={t`Profile`} options={audienceOptions} value={profileValue} onPick={(v) => void change({ profile: v })} onClose={() => setPicking(null)} />
      <PickerSheet
        visible={picking === "mutuals"}
        title={t`What you have in common`}
        options={audienceOptions}
        value={mutualsValue}
        onPick={(v) => void change({ mutuals: v })}
        onClose={() => setPicking(null)}
      />
    </SettingsPage>
  );
}

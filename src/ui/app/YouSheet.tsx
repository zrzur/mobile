import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import type { User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";

import { useFullProfile } from "@/ui/profile/data";
import { Gradient, ProfileAvatar, useProfileInkFor } from "@/ui/profile/parts";
import { StyledName } from "@/ui/designs/parts";
import type { UserStyle } from "@/ui/designs/style";

import { savedRemindersEnabled } from "@/chat/keep";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { openMyEvents } from "@/ui/events/MyEventsScreen";
import { useBillingAvailable } from "@/ui/inbox/InboxPage";
import { startDesigns } from "@/ui/designs/hooks";
import { eventsEnabled } from "@/ui/server/home";

import { presenceColour } from "../Avatar";
import { Icon } from "../Icon";
import { Button } from "../kit/Button";
import { AText } from "../kit/Text";
import { GroupRow, RowGroup, Sheet } from "./parts";
import { radius } from "@/theme/tokens";
import { userTag } from "@/ui/settings/accountLogic";

const STATUSES = ["Online", "Idle", "Busy", "Invisible"] as const;

/**
 * Your profile at the top of the sheet, edge to edge (web You.tsx phone:
 * Card data-flat, Profile.Banner and Profile.Identity at "card" size): the
 * banner in the profile's colours with the avatar over its edge (a tap opens
 * profile settings), your name in its style, username#tag, status, and the
 * accent Edit profile button.
 */
function YouHeader({ user, name, username, tag, status, onEdit }: { user: User; name: string; username: string; tag: string; status?: string; onEdit: () => void }) {
  const { t } = useLingui();
  const look = useFields(user, (u) => ({ theme: u.style?.theme, style: u.style as UserStyle | undefined, avatar: u.animatedAvatarURL, presence: u.presence as string, decoration: u.style?.decoration }));
  const profile = useFullProfile(user.id, true);
  const ink = useProfileInkFor(look?.theme);
  const banner = profile.data?.bannerURL;
  return (
    <View testID="you-profile" style={{ marginHorizontal: -16, backgroundColor: ink.themed ? ink.surface : "transparent" }}>
      {ink.themed && ink.top && ink.bottom ? <Gradient from={ink.top} to={ink.bottom} /> : null}
      {/* above the body, so the half of the avatar hanging over it still takes the tap */}
      <View style={{ aspectRatio: 3, zIndex: 1 }}>
        <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, overflow: "hidden", backgroundColor: ink.bannerBg }}>
          {!banner && ink.bannerTo ? <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal /> : null}
          {banner ? <Image source={{ uri: banner }} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
        </View>
        <Pressable
          testID="you-avatar"
          accessibilityRole="button"
          accessibilityLabel={t`Edit profile`}
          onPress={onEdit}
          style={{ position: "absolute", start: 16, bottom: -AVATAR_RING / 2, width: AVATAR_RING, height: AVATAR_RING, borderRadius: radius.full, backgroundColor: ink.ring, alignItems: "center", justifyContent: "center" }}
        >
          <ProfileAvatar url={look?.avatar} name={name} size={AVATAR_RING - 8} decoration={look?.decoration} presence={look?.presence} />
        </Pressable>
      </View>
      <View style={{ paddingTop: AVATAR_RING / 2 + 4, paddingHorizontal: 16, paddingBottom: 16, gap: 14 }}>
        <View style={{ gap: 2 }}>
          <StyledName text={name} style={look?.style} variant="headingTight" color={ink.ink} />
          <AText autoDir variant="label" color={ink.ink} numberOfLines={1}>
            {username}
            {userTag({ username, discriminator: tag }) ? <AText variant="label" color={ink.muted}>{userTag({ username, discriminator: tag })}</AText> : null}
          </AText>
          {status ? (
            <AText autoDir variant="label" color={ink.ink2} numberOfLines={2}>
              {status}
            </AText>
          ) : null}
        </View>
        <Button testID="you-edit-profile" label={t`Edit profile`} icon="pencil-simple" onPress={onEdit} fill />
      </View>
    </View>
  );
}

/** The avatar's ring (web Profile.Banner at card size) */
const AVATAR_RING = 80;

/**
 * The "You" sheet (web: You.tsx, phone design pack of 2026-11-17): the
 * profile on top, then groups of rows with bare icons and the value at
 * the end: Status and Edit status; Friends, My events, Designs, Saved
 * notes, Saved messages, Reminders and Zrzur Feather (each only where the
 * server has it); Settings. A row that leads away closes the sheet.
 */
export function YouSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const billing = useBillingAvailable(client);
  const lists = savedRemindersEnabled(client);
  const events = eventsEnabled(client);
  const [statusOpen, setStatusOpen] = useState(false);
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({
    name: u.displayName ?? u.username,
    username: u.username,
    tag: u.discriminator,
    presence: u.presence,
    status: u.status?.text,
  }));
  const friends = useSolid(useCallback(() => client.users.filter((u) => u.relationship === "Friend").length, [client]));

  const label: Record<string, string> = {
    Online: t`Online`,
    Idle: t`Idle`,
    Busy: t`Do not disturb`,
    Invisible: t`Invisible`,
    Focus: t`Focus`,
  };

  const go = (path: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(path);
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="you-sheet">
      {self && me ? <YouHeader user={self} name={me.name} username={me.username} tag={me.tag} status={me.status ?? undefined} onEdit={() => go("/settings-profile")} /> : null}

      <RowGroup>
        <GroupRow
          first
          leading={<View style={{ width: 12, height: 12, borderRadius: radius.full, backgroundColor: presenceColour(palette, me?.presence ?? "Online") }} />}
          label={t`Status`}
          value={label[me?.presence ?? "Online"] ?? t`Online`}
          end={statusOpen ? "caret-up" : "caret-down"}
          onPress={() => setStatusOpen((v) => !v)}
          testID="you-status"
        />
        {statusOpen
          ? STATUSES.map((p) => (
              <Pressable
                key={p}
                accessibilityRole="radio"
                accessibilityState={{ checked: me?.presence === p }}
                onPress={async () => {
                  setStatusOpen(false);
                  await self?.edit({ status: { ...(self.status ?? {}), presence: p } } as never);
                }}
                // web inner rows: indented, the status dot in a 22 px slot, a plain check, no hairlines
                style={({ pressed }) => ({
                  minHeight: 48,
                  paddingStart: 28,
                  paddingEnd: 14,
                  gap: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: pressed ? palette.navSelected : "transparent",
                })}
              >
                <View style={{ width: 22, alignItems: "center", justifyContent: "center" }}>
                  <View style={{ width: 12, height: 12, borderRadius: radius.full, backgroundColor: presenceColour(palette, p) }} />
                </View>
                <AText variant="bodyTight" weight="medium" color={palette.fg} style={{ flex: 1 }}>
                  {label[p]}
                </AText>
                {me?.presence === p ? <Icon name="check" size="menu" color={palette.accentText} /> : null}
              </Pressable>
            ))
          : null}
        <GroupRow icon="chat-circle" label={t`Edit status`} chevron onPress={() => go("/settings-status")} />
      </RowGroup>

      <RowGroup>
        <GroupRow first icon="users" label={t`Friends`} value={friends ? String(friends) : undefined} chevron onPress={() => go("/friends")} testID="you-friends" />
        {events ? (
          <GroupRow
            icon="calendar"
            label={t`My events`}
            chevron
            testID="you-my-events"
            onPress={() => {
              onClose();
              openMyEvents();
            }}
          />
        ) : null}
        <GroupRow
          icon="palette"
          label={t`Designs`}
          chevron
          testID="you-designs"
          onPress={() => {
            // the wall's first page is asked for while the screen slides in
            startDesigns(client);
            go("/designs" as never);
          }}
        />
        <GroupRow icon="notebook" label={t`Saved notes`} chevron onPress={() => go("/saved-notes")} testID="you-saved" />
        {lists ? <GroupRow icon="bookmark-simple" label={t`Saved messages`} chevron onPress={() => go("/saved")} testID="you-saved-messages" /> : null}
        {lists ? <GroupRow icon="clock" label={t`Reminders`} chevron onPress={() => go("/reminders")} testID="you-reminders" /> : null}
        {billing ? (
          <GroupRow
            icon="sparkle"
            label={t`Zrzur Feather`}
            chevron
            onPress={() => go({ pathname: "/user-settings/[section]", params: { section: "plus" } })}
            testID="you-feather"
          />
        ) : null}
      </RowGroup>

      <RowGroup>
        <GroupRow first icon="gear-six" label={t`Settings`} chevron onPress={() => go("/settings")} testID="you-settings" />
      </RowGroup>
    </Sheet>
  );
}

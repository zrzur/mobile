import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";

import { useFullProfile } from "@/ui/profile/data";
import { BadgeMark, BotLabel, Gradient, useProfileInkFor } from "@/ui/profile/parts";
import { Decorated, InkName } from "@/ui/designs/parts";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { profileBadgeIds, statusLine } from "@/ui/profile/logic";
import { along } from "@/ui/profile/theme";
import { profileNameInk } from "@/chat/nameInk";
import { emojiUrl } from "@/chat/emojiUrl";
import { useCdn } from "@/ui/invite/media";
import { useBadgeText } from "@/ui/settings/user/profile-badge-text";
import { nameFontStyle } from "@/ui/settings/user/profile-look";
import { copyToClipboard } from "@/ui/kit/share";
import { SheetModal } from "@/ui/kit/Sheet";
import { useAdvancedPrefs } from "@/ui/settings/user/advancedPrefs";
import { useLayoutKind } from "./useWide";

import { savedRemindersEnabled } from "@/chat/keep";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelf } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { showError } from "@/ui/kit/toast";
import { openMyEvents } from "@/ui/events/MyEventsScreen";
import { startDesigns } from "@/ui/designs/hooks";
import { eventsEnabled } from "@/ui/server/home";
import { useBillingShown } from "@/ui/settings/user/billing";

import { Avatar, PresenceMark } from "../Avatar";
import { Icon } from "../Icon";
import { Button } from "../kit/Button";
import { AText } from "../kit/Text";
import { glassInk } from "./glass";
import { GroupRow, RowGroup } from "./parts";
import { radius } from "@/theme/tokens";
import { userHandle, userTag } from "@/ui/settings/accountLogic";
import { ON_PHONE } from "@/ui/phoneScope";

const STATUSES = ["Online", "Idle", "Busy", "Invisible"] as const;

const CUSTOM_EMOJI = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/**
 * Your profile at the top of the sheet, edge to edge (web You.tsx phone:
 * Card data-flat, Profile.Banner and Profile.Identity at "card" size): the
 * banner (a third of the width) with the 80 px avatar in its 88 px ring over
 * the edge, wearing its decoration (a tap opens profile settings); your
 * status as dark glass beside it; then the name in its style with your
 * badges at the end of its line, "username#tag • pronouns", and the accent
 * Edit profile button. The card is flat on the sheet (no surface of its own).
 */
function YouHeader({ user, onEdit }: { user: User; onEdit: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const cdn = useCdn();
  const badgeText = useBadgeText();
  const [badge, setBadge] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // "Show name styles" off: the name plain (web nameView plain)
  const { nameStyles } = useAdvancedPrefs();
  const f = useFields(user, (u) => ({
    name: u.displayName ?? u.username,
    username: u.username,
    discriminator: u.discriminator,
    pronouns: u.pronouns || undefined,
    theme: u.style?.theme,
    style: userStyleOf(u),
    avatar: u.animatedAvatarURL,
    presence: u.presence as string,
    official: !!u.official,
    bot: !!u.bot,
    officialBot: !!u.officialBot,
    verifiedBot: !!u.verifiedBot,
    badges: u.badges ?? 0,
    emoji: u.statusEmoji,
    status: u.status?.text?.trim() || undefined,
  }));
  const profile = useFullProfile(user.id, true);
  const ink = useProfileInkFor(f?.theme);
  if (!f) return null;
  const banner = profile.data?.bannerURL;
  const badges = profileBadgeIds(f.badges, f.bot);
  // the name as a profile draws it (web profileNameStyle)
  const look = profileNameInk(nameStyles ? f.style : undefined, { themed: ink.themed && ink.top && ink.bottom ? along(ink.top, ink.bottom) : undefined, ink: ink.ink, dark: palette.dark });
  const decoration = f.style ? decorationUrl(f.style, cdn) : undefined;
  // web ProfileBanner Bubble: the emoji (a custom one as its picture) and the words
  const custom = f.emoji && CUSTOM_EMOJI.test(f.emoji) ? emojiUrl(cdn, f.emoji) : undefined;
  const words = statusLine(custom ? undefined : f.emoji, f.status);
  const tag = userTag(f);
  const shown = badge ? badgeText(badge) : null;
  const copy = async () => {
    await copyToClipboard(userHandle(f));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View testID="you-profile" style={{ marginHorizontal: -16, marginTop: -16 }}>
      {/* a themed profile's colours are painted behind the whole sheet (YouSheet), not this card only */}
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
          style={{ position: "absolute", start: INSET, bottom: -AVATAR_RING / 2, width: AVATAR_RING, height: AVATAR_RING, borderRadius: radius.full, backgroundColor: ink.ring, alignItems: "center", justifyContent: "center" }}
        >
          <Decorated size={AVATAR} art={decoration} still={f.style ? decorationUrl(f.style, cdn, false) : undefined}>
            <Avatar url={f.avatar} name={f.name} size={AVATAR} presence={f.official ? undefined : ((f.presence ?? "Invisible") as never)} ring={ink.ring} />
          </Decorated>
        </Pressable>
      </View>
      {/* web Edge: from after the ring, 8 px down; the status bubble rides up over the banner's edge */}
      <View style={{ zIndex: 2, paddingTop: 8, paddingStart: INSET + AVATAR_RING + 8, paddingEnd: INSET, minHeight: AVATAR_RING / 2 + 8 }}>
        {words || custom ? (
          <View
            testID="you-status-bubble"
            style={{ alignSelf: "flex-start", maxWidth: "100%", marginTop: -24, flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassFill }}
          >
            {custom ? <Image source={{ uri: custom }} style={{ width: 16, height: 16 }} contentFit="contain" cachePolicy="memory-disk" accessibilityIgnoresInvertColors /> : null}
            {words ? (
              <AText autoDir variant="caption" color={palette.onOverlay} numberOfLines={1} style={{ flexShrink: 1, textShadowColor: palette.glassTextShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>
                {words}
              </AText>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* web CardBody: 4 16 16, 14 apart */}
      <View style={{ paddingTop: 4, paddingHorizontal: INSET, paddingBottom: 16, gap: 14 }}>
        <View style={{ gap: 4, minWidth: 0 }}>
          {/* the name, then the badges at the far end of its line (on the next when it is long) */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4, minWidth: 0, paddingBottom: badges.length ? 8 : 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 }}>
              <InkName
                under={look.under}
                gradient={look.colours}
                autoDir
                testID="you-name"
                variant="subheadingTight"
                weight="bold"
                color={look.color}
                numberOfLines={1}
                accessibilityRole="header"
                style={[{ flexShrink: 1, letterSpacing: -0.18 }, nameFontStyle(nameStyles ? f.style?.name_font : undefined), look.effect]}
              >
                {f.name}
              </InkName>
              {f.official ? (
                <View accessible accessibilityRole="image" accessibilityLabel={t`Official`}>
                  <Icon name="shield-check" size="menu" color={ink.themed ? ink.ink : palette.accentText} />
                </View>
              ) : null}
              {f.bot ? <BotLabel official={f.officialBot} verified={f.verifiedBot} /> : null}
            </View>
            {badges.length ? (
              // web BadgeList on a phone: 20 px pins, each in a 44 px target, the row pulled 12 px out
              <View testID="you-badge-row" accessibilityRole="list" accessibilityLabel={t`Profile badges`} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", marginStart: "auto", margin: -12 }}>
                {badges.map((id) => (
                  <Pressable
                    key={id}
                    testID={`you-badge-${id}`}
                    accessibilityRole="button"
                    accessibilityLabel={badgeText(id).name}
                    accessibilityState={{ expanded: badge === id }}
                    onPress={() => setBadge(badge === id ? null : id)}
                    style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
                  >
                    <BadgeMark id={id} size={20} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
          {/* web Meta: username#tag (tap to copy) • pronouns, 13/20 */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
            <Pressable
              testID="you-username"
              accessibilityRole="button"
              accessibilityLabel={t`Copy username`}
              accessibilityHint={copied ? t`Copied!` : undefined}
              onPress={() => void copy()}
              // a 44 px target that keeps the 20 px line where it is
              style={{ minHeight: 44, marginVertical: -12, justifyContent: "center", flexShrink: 1 }}
            >
              <AText autoDir variant="smallLoose" color={ink.ink} numberOfLines={1}>
                {f.username}
                {tag ? (
                  <AText variant="smallLoose" color={ink.muted}>
                    {tag}
                  </AText>
                ) : null}
              </AText>
            </Pressable>
            {copied ? (
              <AText variant="caption" color={ink.muted} accessibilityLiveRegion="polite">
                {t`Copied!`}
              </AText>
            ) : null}
            {f.pronouns ? (
              <>
                <AText variant="caption" color={ink.muted} accessibilityElementsHidden importantForAccessibility="no">
                  •
                </AText>
                <AText autoDir variant="smallLoose" color={ink.ink2} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {f.pronouns}
                </AText>
              </>
            ) : null}
          </View>
          {shown ? (
            <View testID="you-badge-tip" style={{ marginTop: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.chip, gap: 2 }} accessibilityLiveRegion="polite">
              <AText variant="smallLoose" weight="semibold" color={ink.ink}>
                {shown.name}
              </AText>
              {shown.description ? (
                <AText variant="caption" color={ink.ink2}>
                  {shown.description}
                </AText>
              ) : null}
            </View>
          ) : null}
        </View>
        <Button testID="you-edit-profile" label={t`Edit profile`} icon="pencil-simple" onPress={onEdit} fill />
      </View>
    </View>
  );
}

/** The avatar and its ring (web Profile.Banner at card size: 80 in 88), 16 px from the side */
const AVATAR = 80;
const AVATAR_RING = 88;
const INSET = 16;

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
  // Zrzur Plus only when you hold something to see (web billingShown)
  const billing = useBillingShown(client);
  // the server's features arrive after the sheet can open: read them as they come
  const lists = useSolid(useCallback(() => client.ready() && savedRemindersEnabled(client), [client]));
  const events = eventsEnabled(client);
  const [statusOpen, setStatusOpen] = useState(false);
  const self = useSelf();
  const me = useFields(self, (u) => ({ presence: u.presence }));
  const phone = useLayoutKind() === "phone";
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const friends = useSolid(useCallback(() => client.users.filter((u) => u.relationship === "Friend").length, [client]));
  // a themed profile paints the whole sheet in its colours, top to bottom (owner, 2026-12-01: the
  // green stopped under the card); the rows keep their own fill on it
  const theme = useFields(self, (u) => ({ theme: u.style?.theme }));
  const ink = useProfileInkFor(theme?.theme);
  const painted = ink.themed && ink.top && ink.bottom;
  // the status bubble's dark glass on any profile colour (owner, 2026-12-01)
  const rowInk = painted ? glassInk(palette) : undefined;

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
    // web Dialog on a phone: the sheet fills the screen below a 48 px strip under the status bar, whatever
    // its content; the profile's banner takes the sheet's top corners (data-sheet-edge: no padding)
    <SheetModal
      visible={visible}
      onClose={onClose}
      testID="you-sheet"
      handleOnly
      maxShare={1}
      panelStyle={[
        // a fine light edge so a dark banner does not melt into the dimmed page behind the sheet
        phone
          ? { height: windowHeight - insets.top - 48, overflow: "hidden", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderBottomWidth: 0, borderColor: palette.borderSoft }
          : undefined,
        painted ? { backgroundColor: ink.surface } : undefined,
      ]}
    >
      {painted ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}>
          <Gradient from={ink.top!} to={ink.bottom!} />
        </View>
      ) : null}
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}>
      {self ? <YouHeader user={self} onEdit={() => go("/settings-profile")} /> : null}

      <RowGroup ink={rowInk}>
        <GroupRow
          first
          leading={<PresenceMark presence={me?.presence ?? "Online"} size={12} ring={palette.field} />}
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
                onPress={() => {
                  setStatusOpen(false);
                  // only the presence, as the web does: resending the cached text could fail (expired, emoji no longer usable) or undo a newer status
                  void self?.edit({ status: { presence: p } } as never).catch(showError);
                }}
                // web inner rows: indented, the status dot in a 22 px slot, no hairlines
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
                  {/* web UserStatus at 12 px: the same shapes as on an avatar */}
                  <PresenceMark presence={p} size={12} ring={palette.field} />
                </View>
                {/* the status in use: its name in the accent (no check mark) */}
                <AText variant="bodyTight" weight={me?.presence === p ? "semibold" : "medium"} color={me?.presence === p ? palette.accentText : palette.fg} style={{ flex: 1 }}>
                  {label[p]}
                </AText>
              </Pressable>
            ))
          : null}
        <GroupRow icon="chat-circle" label={t`Edit status`} chevron onPress={() => go("/settings-status")} />
      </RowGroup>

      <RowGroup ink={rowInk}>
        <GroupRow first icon="users" label={t`Friends`} value={friends ? String(friends) : undefined} chevron
          onPress={() => {
            // Friends is a tab: switch to it, as its tab does (no second copy in the history)
            onClose();
            router.replace("/friends");
          }}
          testID="you-friends"
        />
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
        {ON_PHONE.designs ? (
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
        ) : null}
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

      <RowGroup ink={rowInk}>
        <GroupRow first icon="gear-six" label={t`Settings`} chevron onPress={() => go("/settings")} testID="you-settings" />
      </RowGroup>
      </ScrollView>
    </SheetModal>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { ServerMember, User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, TextInput, useWindowDimensions, View } from "react-native";

import { useWide } from "@/ui/app/useWide";
import { inputDirStyle, isolateWithin } from "@/ui/kit/bidi";
import { describeError } from "@/auth/errorText";
import { useFields } from "@/client/hooks";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Icon, type IconName } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { PressScale } from "@/ui/kit/Press";
import { useBadgeText } from "@/ui/settings/user/profile-badge-text";
import { nameFontStyle } from "@/ui/settings/user/profile-look";

import { useFullProfile, useTargetMember, useTargetUser, useTargetUserLoad } from "./data";
import { customStatusEmoji, StatusText } from "./StatusText";
import { actionsRoom, leadIconOnly, nameRowBadges, plainFacts, profileBadgeIds, profileLocked, statusLine } from "./logic";
import { BadgeMark, BotLabel, EdgeButton, Gradient, InkProvider, ProfileAvatar, ProfileBackdrop, ProfileButton, useInk, useProfileInkFor } from "./parts";
import { ProfileBody } from "./ProfileSections";
import { usePublicBot } from "./BotSections";
import { FrameArt, ProfileEffect, useDesignMotion, useEffectUrl, useFrameUrl } from "./ProfileFrame";
import { frameRoom, framedCardWidth } from "./frame";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { openLayer } from "./store";
import { AttachmentViewer } from "@/ui/viewer/AttachmentViewer";
import { along } from "./theme";
import { profileNameInk } from "@/chat/nameInk";
import { copyToClipboard } from "@/ui/kit/share";
import { radius } from "@/theme/tokens";
import { userHandle, userTag } from "@/ui/settings/accountLogic";
import { InkName } from "@/ui/designs/parts";
import { ServerTag } from "@/ui/tags/ServerTag";
import { TeamTag } from "@/ui/teams/TeamTag";

const RING = 92;
const AVATAR = 84;
const INSET = 16;
const RTL_FIRST = /^[^A-Za-z֐-ࣿ]*[֐-ࣿ]/;

export type Facts = {
  id: string;
  name: string;
  username: string;
  discriminator: string;
  pronouns?: string;
  avatar?: string;
  presence?: string;
  status: string;
  /** the status's custom emoji (its picture beside the words) */
  statusCustom?: string;
  relationship: string;
  self: boolean;
  bot: boolean;
  officialBot: boolean;
  verifiedBot: boolean;
  official: boolean;
  badges: number;
  theme?: string[];
  font?: string;
  colours?: string[];
  effect?: string;
  profileEffect?: string;
  profileEffectFile?: string;
  decoration?: string;
  decorationFile?: string;
};

/** The row's first, filled button: words and icon, or the icon alone when space is short */
function LeadButton({ label, icon, iconOnly, busy, onPress, testID }: { label: string; icon: IconName; iconOnly: boolean; busy?: boolean; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  if (!iconOnly) return <Button testID={testID} label={label} icon={icon} status={busy ? "submitting" : "ready"} onPress={onPress} />;
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy }}
      onPress={busy ? undefined : onPress}
      style={{ width: 44, height: 44 }}
    >
      {({ pressed }) => (
        <View style={{ flex: 1, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? palette.accentPressed : palette.accent }}>
          {busy ? <ActivityIndicator size={16} color={palette.onAccent} accessibilityElementsHidden /> : <Icon name={icon} size="menu" color={palette.onAccent} />}
        </View>
      )}
    </PressScale>
  );
}

/**
 * Message (the one filled action, the kit Button), the answer to a request,
 * add friend, More. One line beside the avatar: with three buttons or more
 * the ones after the first show their icon alone (web ProfileActions,
 * phone), and the first shows its icon alone too when its words would not
 * fit `room`.
 */
function Actions({ user, f, room, onLeave, onMore, onEdit }: { user: User; f: Facts; room: number; onLeave: () => void; onMore: () => void; onEdit: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const ink = useInk();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [natural, setNatural] = useState(0);
  const run = (action: () => Promise<unknown>) => {
    setError(undefined);
    action().catch((err) => setError(describeError(err)));
  };
  const openDm = async () => {
    setBusy(true);
    try {
      const dm = await user.openDM();
      onLeave();
      router.push({ pathname: "/channel/[id]", params: { id: dm.id } });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const buttons: { key: string; label: string; icon?: string; onPress: () => void }[] = [];
  if (!f.self) {
    if (f.relationship === "Incoming") {
      buttons.push({ key: "accept", label: t`Accept request`, icon: "check", onPress: () => run(() => user.addFriend()) });
      buttons.push({ key: "ignore", label: t`Ignore`, onPress: () => run(() => user.removeFriend()) });
    }
    if (f.relationship === "Outgoing") buttons.push({ key: "cancel", label: t`Cancel request`, onPress: () => run(() => user.removeFriend()) });
  }
  // a public bot: Add bot leads, Message turns tonal beside it (web ProfilePrimaryActions)
  const { bot: publicBot } = usePublicBot(f.bot ? user.id : undefined);
  const message = !f.self && f.relationship !== "Blocked";
  const addFriend = !f.self && !f.bot && f.relationship === "None";
  const count = buttons.length + (message ? 1 : 0) + (addFriend ? 1 : 0) + (publicBot ? 1 : 0) + (f.self ? 1 : 0) + (f.self ? 0 : 1);
  const addBot = () => {
    onLeave();
    router.push({ pathname: "/bot/[id]", params: { id: user.id } });
  };
  // the filled button that leads the row
  const lead: { key: string; label: string; icon: IconName; onPress: () => void; busy?: boolean } | undefined = publicBot
    ? { key: "add-bot", label: t`Add bot`, icon: "plus", onPress: addBot }
    : f.self
      ? { key: "edit", label: t`Edit profile`, icon: "pencil-simple", onPress: onEdit }
      : message
        ? { key: "message", label: t`Message`, icon: "chat-circle", onPress: () => void openDm(), busy }
        : undefined;
  // with four buttons or more the row wraps (a request to answer has words only)
  const wraps = count >= 4;
  const leadAlone = !!lead && !wraps && leadIconOnly(natural, count - 1, room);
  return (
    <View style={{ gap: 4, maxWidth: "100%", marginStart: "auto" }}>
      {lead ? (
        // the lead button as wide as its words, out of sight: whether they fit
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, end: 0, width: 600, flexDirection: "row", justifyContent: "flex-end", opacity: 0 }}>
          <View onLayout={(e) => setNatural(Math.ceil(e.nativeEvent.layout.width))}>
            <Button label={lead.label} icon={lead.icon} />
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: wraps ? "wrap" : "nowrap", gap: 8, alignItems: "center", justifyContent: "flex-end" }}>
        {lead ? <LeadButton testID={`profile-${lead.key}`} label={lead.label} icon={lead.icon} iconOnly={leadAlone} busy={lead.busy} onPress={lead.onPress} /> : null}
        {message && publicBot ? <ProfileButton testID="profile-message" label={t`Message`} icon="chat-circle" iconOnly={count >= 3} busy={busy} onPress={() => void openDm()} /> : null}
        {buttons.map((b, i) => (
          <ProfileButton
            key={b.key}
            testID={`profile-${b.key}`}
            label={b.label}
            icon={b.icon as never}
            iconOnly={count >= 3 && (!!lead || i > 0) && !!b.icon}
            onPress={b.onPress}
          />
        ))}
        {addFriend ? <EdgeButton testID="profile-add-friend" icon="user-plus" label={t`Add friend`} onPress={() => run(() => user.addFriend())} /> : null}
        {f.self ? null : <EdgeButton testID="profile-more" icon="dots-three" label={t`More`} onPress={onMore} />}
      </View>
      {error ? (
        <AText variant="caption" color={ink.themed ? ink.ink : palette.danger} accessibilityLiveRegion="polite">
          {error}
        </AText>
      ) : null}
    </View>
  );
}

/** Banner 3:1 with the avatar across its edge, the status beside it, actions at the end */
function Header({ user, member, f, bannerURL, width, bannerHeight, onLeave, onMore, onEdit }: { user: User; member?: ServerMember; f: Facts; bannerURL?: string; width: number; bannerHeight: number; onLeave: () => void; onMore: () => void; onEdit: () => void }) {
  const ink = useInk();
  const { palette } = useTheme();
  const m = useFields(member, (x) => ({ avatar: x.avatarURL }));
  const { t } = useLingui();
  const cdn = useCdn();
  const motion = useDesignMotion();
  const height = bannerHeight;
  const avatar = m?.avatar ?? f.avatar;
  // their decoration, moving as on the web's profile (AvatarDecoration live)
  const worn = { decoration: f.decoration, decoration_file: f.decorationFile };
  const decoration = f.decoration ? decorationUrl(worn, cdn, motion) : undefined;
  const decorationStill = f.decoration ? decorationUrl(worn, cdn, false) : undefined;
  // a tap on the picture or the banner shows it full screen (web: the image viewer)
  const [viewing, setViewing] = useState<"avatar" | "banner" | null>(null);
  const shown = viewing === "banner" ? bannerURL : viewing === "avatar" ? avatar : undefined;
  return (
    <View>
      {shown ? <AttachmentViewer items={[{ id: shown, url: shown, kind: "image", name: viewing === "banner" ? t`Profile banner` : t`Avatar` }]} index={0} onClose={() => setViewing(null)} /> : null}
      <Pressable
        testID="profile-banner"
        accessibilityRole={bannerURL ? "imagebutton" : undefined}
        accessibilityLabel={bannerURL ? t`Profile banner` : undefined}
        disabled={!bannerURL}
        onPress={() => setViewing("banner")}
        style={{ height, overflow: "hidden", backgroundColor: ink.bannerBg }}
      >
        {!bannerURL && ink.bannerTo ? <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal /> : null}
        {bannerURL ? <Image source={{ uri: bannerURL }} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
      </Pressable>
      <View
        style={{
          position: "absolute",
          start: INSET,
          top: height - RING / 2,
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          backgroundColor: ink.ring,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Pressable testID="profile-avatar" accessibilityRole={avatar ? "imagebutton" : undefined} accessibilityLabel={avatar ? t`Avatar` : undefined} disabled={!avatar} onPress={() => setViewing("avatar")}>
          <ProfileAvatar url={avatar} name={f.name} size={AVATAR} decorationUri={decoration} decorationStill={decorationStill} presence={f.official ? undefined : f.presence} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 8, paddingTop: 8, paddingStart: INSET + RING + 8, paddingEnd: INSET, minHeight: RING / 2 + 8 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: f.status || f.statusCustom ? 120 : 0, minWidth: f.status || f.statusCustom ? 120 : 0 }}>
          {f.status || f.statusCustom ? (
            // dark glass across the banner's edge, the same on every profile (web ProfileBanner Bubble)
            <View testID="profile-status-bubble" style={{ alignSelf: "flex-start", maxWidth: "100%", marginTop: -24, paddingVertical: 4, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassFill }}>
              {/* dir="auto": the status's own letters decide its direction */}
              <StatusText
                custom={f.statusCustom}
                variant="caption"
                color={palette.onOverlay}
                numberOfLines={1}
                style={{ writingDirection: RTL_FIRST.test(f.status) ? "rtl" : "ltr", textShadowColor: palette.glassTextShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}
              >
                {f.status}
              </StatusText>
            </View>
          ) : null}
        </View>
        <Actions user={user} f={f} room={actionsRoom(width)} onLeave={onLeave} onMore={onMore} onEdit={onEdit} />
      </View>
    </View>
  );
}

/**
 * Name (+ official mark, Bot) with every badge at its line's end, then
 * username#tag to copy • pronouns. The card's name is 18 px and a tap on it
 * opens the full profile (web UserCard).
 */
export function Identity({ f, memberName, memberPronouns, card, onOpenFull, teamUser }: { f: Facts; memberName?: string; memberPronouns?: string; card?: boolean; onOpenFull?: () => void; teamUser?: string }) {
  const { t } = useLingui();
  const ink = useInk();
  const { palette } = useTheme();
  const badgeText = useBadgeText();
  const [copied, setCopied] = useState(false);
  const [badge, setBadge] = useState<string | null>(null);
  const name = memberName ?? f.name;
  const pronouns = memberPronouns ?? f.pronouns;
  const badges = nameRowBadges(profileBadgeIds(f.badges, f.bot), "full");
  // their colours and effect as the profile draws them (web profileNameStyle)
  const look = profileNameInk({ name_colour: f.colours, name_effect: f.effect }, { themed: ink.themed && ink.top && ink.bottom ? along(ink.top, ink.bottom) : undefined, ink: ink.ink, dark: palette.dark });
  const copy = async () => {
    await copyToClipboard(userHandle(f));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const shown = badge ? badgeText(badge) : null;
  return (
    <View style={{ gap: 4, minWidth: 0 }}>
      {/* the badges sit on the name's line at its far end; a long name sends them to the next line (web ProfileIdentity NameRow) */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: 4, columnGap: 8, minWidth: 0, paddingBottom: badges.length ? 8 : 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0, flexShrink: 1 }}>
          {/* the team tag before the name (proposal 0008); not on a private profile */}
          {teamUser ? <TeamTag userId={teamUser} /> : null}
          {onOpenFull ? (
            <Pressable testID="profile-name-open" accessibilityRole="button" accessibilityLabel={name} accessibilityHint={t`View full profile`} onPress={onOpenFull} hitSlop={{ top: 10, bottom: 10 }} style={{ flexShrink: 1, minWidth: 0 }}>
              <InkName gradient={look.colours} autoDir testID="profile-name" variant={card ? "subheadingTight" : "titleTight"} weight="bold" color={look.color} numberOfLines={1} accessibilityRole="header" style={[{ letterSpacing: -0.2 }, nameFontStyle(f.font), look.effect]}>
                {name}
              </InkName>
            </Pressable>
          ) : (
            <InkName gradient={look.colours} autoDir testID="profile-name" variant={card ? "subheadingTight" : "titleTight"} weight="bold" color={look.color} numberOfLines={1} accessibilityRole="header" style={[{ flexShrink: 1, letterSpacing: -0.2 }, nameFontStyle(f.font), look.effect]}>
              {name}
            </InkName>
          )}
          {f.official ? (
            <View accessible accessibilityRole="image" accessibilityLabel={t`Official`}>
              <Icon name="shield-check" size="menu" color={ink.themed ? ink.ink : palette.accentText} />
            </View>
          ) : null}
          {f.bot ? <BotLabel official={f.officialBot} verified={f.verifiedBot} /> : null}
        </View>
        {badges.length ? (
          <View style={{ marginStart: "auto", flexShrink: 0 }}>
            <View testID="profile-badge-row" accessibilityRole="list" accessibilityLabel={t`Profile badges`} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", marginHorizontal: -12 }}>
              {badges.map((id) => (
                <Pressable
                  key={id}
                  testID={`profile-badge-${id}`}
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
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
        <Pressable
          testID="profile-username"
          accessibilityRole="button"
          accessibilityLabel={t`Copy username`}
          accessibilityHint={copied ? t`Copied!` : undefined}
          onPress={() => void copy()}
          // a 44 px target that keeps the 20 px line where it is (web phone)
          style={{ minHeight: 44, marginVertical: -12, justifyContent: "center", flexShrink: 1 }}
        >
          <AText autoDir variant="smallLoose" color={ink.ink} numberOfLines={1}>
            {f.username}
            {userTag(f) ? (
              <AText variant="smallLoose" color={ink.muted}>
                {userTag(f)}
              </AText>
            ) : null}
          </AText>
        </Pressable>
        {copied ? (
          <AText variant="caption" color={ink.muted} accessibilityLiveRegion="polite">
            {t`Copied!`}
          </AText>
        ) : null}
        {pronouns ? (
          <>
            <AText variant="captionLoose" color={ink.muted} accessibilityElementsHidden importantForAccessibility="no">
              •
            </AText>
            <AText autoDir variant="smallLoose" color={ink.ink2} numberOfLines={1} style={{ flexShrink: 1 }}>
              {pronouns}
            </AText>
          </>
        ) : null}
        {/* the server tag they wear, on the username's line (web ProfileIdentity) */}
        <View style={{ marginStart: 4 }}>
          <ServerTag userId={f.id} />
        </View>
      </View>
      {shown ? (
        <View testID="profile-badge-tip" style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.chip, gap: 2 }} accessibilityLiveRegion="polite">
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
  );
}

/** "Message @name" box at the foot: sends straight into the DM and opens it (web ProfileMessage) */
export function MessageBox({ user, name, onLeave }: { user: User; name: string; onLeave: () => void }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const { palette } = useTheme();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [focused, setFocused] = useState(false);
  const send = async () => {
    const content = value.trim();
    if (!content || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const channel = await user.openDM();
      await channel.sendMessage(content);
      setValue("");
      onLeave();
      router.push({ pathname: "/channel/[id]", params: { id: channel.id } });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const placeholder = isolateWithin(t`Message @${name}`, `@${name}`);
  const ready = !!value.trim() && !busy;
  return (
    <View style={{ gap: 4 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 44,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: focused ? (ink.themed ? ink.ink : palette.focus) : ink.line,
          backgroundColor: ink.chip,
        }}
      >
        <TextInput
          disableFullscreenUI
          testID="profile-message-input"
          value={value}
          editable={!busy}
          maxLength={2000}
          onChangeText={setValue}
          placeholder={placeholder}
          accessibilityLabel={placeholder}
          placeholderTextColor={ink.muted}
          selectionColor={ink.themed ? ink.ink : palette.accent}
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flex: 1,
            minWidth: 0,
            height: 44,
            marginVertical: -1,
            paddingVertical: 0,
            paddingStart: 12,
            paddingEnd: 4,
            fontSize: 16,
            color: ink.ink,
            fontFamily: fontFamily(i18n.locale),
            ...inputDirStyle(value),
          }}
        />
        <Pressable
          testID="profile-message-send"
          accessibilityRole="button"
          accessibilityLabel={t`Send`}
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={() => void send()}
          style={{ width: 44, height: 44, marginVertical: -1, marginEnd: -1, alignItems: "center", justifyContent: "center", opacity: ready ? 1 : 0.4 }}
        >
          <Icon name="paper-plane-tilt" size="menu" color={ready ? (ink.themed ? ink.ink : palette.accentText) : ink.muted} />
        </Pressable>
      </View>
      {error ? (
        <AText variant="caption" color={ink.themed ? ink.ink : palette.danger} accessibilityLiveRegion="polite">
          {error}
        </AText>
      ) : null}
    </View>
  );
}

/** The person's ID as one small line; a press copies it */
function ProfileId({ id }: { id: string }) {
  const { t } = useLingui();
  const ink = useInk();
  const [copied, setCopied] = useState(false);
  return (
    <Pressable
      testID="profile-user-id"
      accessibilityRole="button"
      accessibilityLabel={t`Copy user ID`}
      onPress={async () => {
        await copyToClipboard(id);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      style={{ alignSelf: "flex-start", maxWidth: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, minHeight: 44 }}
    >
      <AText variant="caption" color={ink.muted}>
        {t`User ID`}
      </AText>
      <AText variant="caption" color={ink.muted} style={{ fontFamily: "monospace", writingDirection: "ltr" }}>
        {id}
      </AText>
      <Icon name="copy" size="xs" color={ink.muted} />
      {copied ? (
        <AText variant="caption" color={ink.muted} accessibilityLiveRegion="polite">
          {t`Copied!`}
        </AText>
      ) : null}
    </Pressable>
  );
}

/** What a profile draws of a person, read live and as plain values (the full profile and the card) */
export function useProfileFacts(user: User | undefined): Facts | undefined {
  return useFields(user, (u) => ({
    id: u.id,
    name: u.displayName,
    username: u.username,
    discriminator: u.discriminator,
    pronouns: u.pronouns,
    avatar: u.animatedAvatarURL,
    presence: u.presence as string,
    status: statusLine(u.statusEmoji, u.status?.text),
    statusCustom: customStatusEmoji(u.statusEmoji),
    relationship: u.relationship,
    // relationship is live; u.self compares with client.user, which is unset
    // when the profile opens before the gateway is ready (cold start, deep link)
    self: u.relationship === "User" || u.self,
    bot: !!u.bot,
    officialBot: u.officialBot,
    verifiedBot: u.verifiedBot,
    official: u.official,
    badges: u.badges,
    theme: u.style?.theme,
    font: u.style?.name_font,
    colours: u.style?.name_colour,
    effect: userStyleOf(u).name_effect,
    profileEffect: userStyleOf(u).effect,
    profileEffectFile: userStyleOf(u).effect_file,
    decoration: userStyleOf(u).decoration,
    decorationFile: userStyleOf(u).decoration_file,
  }));
}

/**
 * The frame a person wears on their profile, as this viewer sees it (its
 * still under reduced motion), or none. The sheet asks too: a framed profile
 * stands in from the screen's edges.
 */
export function useProfileFrame(userId: string): { frame: string; url: string } | undefined {
  const user = useTargetUser(userId);
  const style = useFields(user, (u) => {
    const s = userStyleOf(u);
    return { frame: s.profile_frame, file: s.profile_frame_file };
  });
  const url = useFrameUrl(style?.frame, style?.file);
  return url && style?.frame ? { frame: style.frame, url } : undefined;
}

/**
 * The full profile (web UserProfileModal, which a phone opens on every tap
 * of a name): banner, avatar, actions, name, sections, roles in this
 * server, in common, note, then the message box and the ID. A themed
 * profile is drawn on its own gradient behind the scroller.
 */
export function ProfileView({
  userId,
  serverId,
  width,
  onLeave,
  wrap,
}: {
  userId: string;
  serverId?: string;
  width: number;
  /** close whatever shows the profile (a sheet, a page) */
  onLeave: () => void;
  /** the scroller around the content (sheet or page); its background stays clear */
  wrap: (children: React.ReactNode, surface: string) => React.ReactNode;
}) {
  const { user, gone } = useTargetUserLoad(userId);
  const member = useTargetMember(serverId, userId);
  const facts = useProfileFacts(user);
  const mf = useFields(member, (m) => ({ name: m.displayName, pronouns: m.pronouns }));
  const profile = useFullProfile(userId, !!user);
  // a private profile: the plain picture, the name and the username only (web profileLocked)
  const locked = !!facts && profileLocked(facts.self, profile.data);
  const f = facts && locked ? plainFacts(facts) : facts;
  const ink = useProfileInkFor(f?.theme);
  // a frame stands the profile in from the edges as a card, drawn round it (web UserProfile
  // data-framed). Wide screens only: on a phone the profile fills its sheet in the card's
  // colour, without the frame's art (owner, 2026-12-01)
  const wideLayout = useWide();
  const anyFrame = useProfileFrame(userId);
  const frame = wideLayout && !locked ? anyFrame : undefined;
  const card = frame ? framedCardWidth(width) : width;
  const room = frameRoom(frame?.frame, card);
  // 3:1 of the screen's width on a phone, even in a framed card (web
  // --banner-height: 100vw / 3); the 460 px dialog's is 152. A phone on its side: a fifth of
  // the screen's height, so the name and the buttons are in view without scrolling
  const screenHeight = useWindowDimensions().height;
  const bannerHeight = Math.min(152, Math.round(width / 3), Math.round(screenHeight / 5));
  const [cardHeight, setCardHeight] = useState(0);
  const effect = useEffectUrl(f?.profileEffect, f?.profileEffectFile);
  const surface = (children: React.ReactNode) => {
    const body = (
      /* profile-themed: drawn in the owner's colours (the design audit reads them as user content) */
      <View testID={ink.themed ? "profile-themed" : undefined} style={{ flex: 1, backgroundColor: ink.surface }}>
        <ProfileBackdrop />
        {wrap(children, "transparent")}
        {/* over the whole profile, once as it opens (web ProfileEffect) */}
        <ProfileEffect url={effect} />
      </View>
    );
    return (
      <InkProvider ink={ink}>
        {frame ? (
          <View testID="profile-framed" style={{ flex: 1, alignItems: "center", paddingTop: room.top, paddingBottom: room.bottom }}>
            <View style={{ width: card, flex: 1 }} onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}>
              <View style={{ flex: 1, borderRadius: radius.lg, overflow: "hidden" }}>{body}</View>
              {cardHeight ? <FrameArt url={frame.url} width={card} height={cardHeight} /> : null}
            </View>
          </View>
        ) : (
          body
        )}
      </InkProvider>
    );
  };
  // a deleted account still listed somewhere: say so, never a skeleton for ever
  if (gone) return surface(<GoneHead bannerHeight={bannerHeight} />);
  if (!user || !f) return surface(<LoadingHead bannerHeight={bannerHeight} />);
  const name = mf?.name ?? f.name;
  // your own profile: this server's identity, or the Profile settings page
  const edit = () => {
    if (member) openLayer(userId, serverId, "identity");
    else {
      onLeave();
      router.push({ pathname: "/user-settings/[section]", params: { section: "profile" } });
    }
  };
  return surface(
    <>
      <Header user={user} member={member} f={f} bannerURL={locked ? undefined : profile.data?.bannerURL} width={card} bannerHeight={bannerHeight} onLeave={onLeave} onMore={() => openLayer(userId, serverId, "menu")} onEdit={edit} />
      <View style={{ gap: 12, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Identity f={f} memberName={mf?.name} memberPronouns={locked ? undefined : mf?.pronouns} teamUser={locked ? undefined : userId} />
        <ProfileBody user={user} member={member} profile={profile.data} state={profile.state} self={f.self} onLeave={onLeave} onRetry={profile.reload} />
      </View>
      <View testID="profile-full-foot" style={{ gap: 8, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 16, borderTopWidth: 1, borderTopColor: ink.line }}>
        {!f.self && f.relationship !== "Blocked" ? <MessageBox user={user} name={name} onLeave={onLeave} /> : null}
        <ProfileId id={user.id} />
      </View>
    </>,
  );
}

/** A deleted account: the same head with a question mark, "Unknown user" and why */
function GoneHead({ bannerHeight: height }: { bannerHeight: number }) {
  const ink = useInk();
  const { t } = useLingui();
  return (
    <View testID="profile-gone">
      <View style={{ height, backgroundColor: ink.bannerBg, overflow: "hidden" }}>{ink.bannerTo ? <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal /> : null}</View>
      <View style={{ position: "absolute", start: INSET, top: height - RING / 2, width: RING, height: RING, borderRadius: RING / 2, backgroundColor: ink.ring, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: ink.chip, alignItems: "center", justifyContent: "center" }}>
          <Icon name="question" size="hero" color={ink.muted} />
        </View>
      </View>
      <View style={{ padding: 16, paddingTop: RING / 2 + 16, gap: 6 }}>
        <AText variant="title" weight="bold" color={ink.ink} accessibilityRole="header">
          {t`Unknown user`}
        </AText>
        <AText variant="label" color={ink.muted}>
          {t`This account no longer exists.`}
        </AText>
      </View>
    </View>
  );
}

/** Placeholder while the person loads: the banner, the ring, two bars */
function LoadingHead({ bannerHeight: height }: { bannerHeight: number }) {
  const ink = useInk();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ height, backgroundColor: ink.bannerBg, overflow: "hidden" }}>{ink.bannerTo ? <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal /> : null}</View>
      <View style={{ position: "absolute", start: INSET, top: height - RING / 2, width: RING, height: RING, borderRadius: RING / 2, backgroundColor: ink.ring, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: ink.chip }} />
      </View>
      <View style={{ padding: 16, paddingTop: RING / 2 + 16, gap: 12 }}>
        <View style={{ width: "50%", height: 24, borderRadius: radius.row, backgroundColor: ink.chip }} />
        <View style={{ width: "32%", height: 16, borderRadius: radius.row, backgroundColor: ink.chip }} />
      </View>
    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { Server, User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useServer, useServerIds } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { HeaderButton, RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { IconButton } from "@/ui/kit/IconButton";

import {
  InlineError,
  SaveBar,
  SettingsPage,
  SettingsSection,
  SmallButton,
  Toggle,
} from "../parts";
import { DesignPickerSheet, useDesignName } from "./lookShelf";
import { isCommunityRef } from "./profile-catalog";
import { pickImage, ServerIdentitySheet } from "./profile-identity";
import { useLookLabels } from "./profile-labels";
import { BadgesTab } from "./profile-badges";
import {
  type LookStyle,
  type ProfileOriginal,
  type SectionRow,
  MAX_LINKS,
  buildUserEdit,
  cleanLinks,
  cleanStyle,
  colourKind,
  humanSize,
  initialSections,
  isDirty,
  linkHost,
  linkProblem,
  moveSection,
  sameStyle,
  mergeStyle,
  sectionsBody,
} from "./profile-logic";
import { ProfilePreview } from "./profile-preview";
import { userStyleOf } from "@/ui/designs/style";
import { DecoratedAvatar, NameStyleSheet, ThemeEditor } from "./profile-look";
import {
  NavRow,
  Note,
  TabsBar,
  TextButton,
  Toast,
  useLoad,
  useToast,
} from "./profile-parts";
import { radius } from "@/theme/tokens";
import { userHandle, userTag } from "@/ui/settings/accountLogic";

type Tab = "profile" | "badges";
type Picked = { uri: string; name: string; type: string };

/** Profile (web settings › Profile): tabs Profile | Badges */
export function ProfilePage({ tab }: { tab: Tab }) {
  const [current, setCurrent] = useState<Tab>(tab);
  return current === "badges" ? (
    <BadgesPage onTab={setCurrent} />
  ) : (
    <ProfileTab onTab={setCurrent} />
  );
}

function Tabs({ value, onTab }: { value: Tab; onTab: (tab: Tab) => void }) {
  const { t } = useLingui();
  return (
    <TabsBar
      label={t`Profile`}
      value={value}
      onChange={onTab}
      tabs={[
        { id: "profile", title: t`Edit profile` },
        { id: "badges", title: t`Badges` },
      ]}
    />
  );
}

function BadgesPage({ onTab }: { onTab: (tab: Tab) => void }) {
  const { t } = useLingui();
  return (
    <SettingsPage title={t`Profile`} testID="settings-badges">
      <Tabs value="badges" onTab={onTab} />
      <BadgesTab />
    </SettingsPage>
  );
}

type OwnProfile = {
  content: string;
  bannerURL?: string;
  links: string[];
  sections?: string[];
  hiddenSections: string[];
  creator: boolean;
};

/** The signed-in user, live */
function useSelf(): User | undefined {
  const client = useClient();
  return useSolid(
    useCallback(() => (client.ready() ? client.user : undefined), [client]),
  );
}

function ProfileTab({ onTab }: { onTab: (tab: Tab) => void }) {
  const { t } = useLingui();
  const client = useClient();
  const self = useSelf();
  const labels = useLookLabels();
  const me = useFields(self, (u) => ({
    username: u.username,
    displayName: u.displayName !== u.username ? u.displayName : "",
    pronouns: u.pronouns ?? "",
    // the picture as the profile shows it (a GIF plays), as on the web
    avatar: u.avatar ? u.animatedAvatarURL : undefined,
    fallbackAvatar: u.avatarURL,
    discriminator: u.discriminator,
    bot: !!u.bot,
    style: JSON.stringify(
      cleanStyle(u.style as Record<string, unknown> | undefined),
    ),
    full: JSON.stringify(userStyleOf(u)),
  }));
  const fetchProfile = useCallback(async (): Promise<OwnProfile | null> => {
    if (!self) return null;
    const p = await self.fetchProfile();
    return {
      content: p.content ?? "",
      bannerURL: p.animatedBannerURL ?? p.bannerURL,
      links: p.links ?? [],
      sections: p.sections,
      hiddenSections: p.hiddenSections ?? [],
      creator: !!p.creator,
    };
  }, [self]);
  const loaded = useLoad(fetchProfile);
  const profile = loaded.data ?? null;
  const profileError = loaded.error;
  const loadProfile = loaded.reload;

  // the form: null = untouched (shows the saved value)
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [pronouns, setPronouns] = useState<string | null>(null);
  const [bio, setBio] = useState<string | null>(null);
  const [style, setStyle] = useState<LookStyle | null>(null);
  const [avatar, setAvatar] = useState<Picked | null | undefined>(undefined);
  const [banner, setBanner] = useState<Picked | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [sheet, setSheet] = useState<
    "decoration" | "name" | "nameplate" | "effect" | null
  >(null);
  const [identity, setIdentity] = useState<Server | null>(null);
  const [toast, showToast] = useToast();
  // the names of the creators' designs worn in the look being edited (before the early return: hooks)
  const named: LookStyle =
    style ?? (me ? (JSON.parse(me.style) as LookStyle) : {});
  const decorationName = useDesignName(named.decoration);
  const nameplateName = useDesignName(named.nameplate);
  const effectName = useDesignName(named.effect);

  if (!me || !self) return null;

  const savedStyle: LookStyle = JSON.parse(me.style);
  const original: ProfileOriginal = {
    displayName: me.displayName,
    pronouns: me.pronouns,
    bio: profile?.content ?? "",
    style: savedStyle,
  };
  const draft = {
    displayName: displayName ?? original.displayName,
    pronouns: pronouns ?? original.pronouns,
    bio: bio ?? original.bio,
    style: style ?? savedStyle,
  };
  const look = draft.style;
  const dirty = isDirty(original, {
    ...draft,
    avatar: avatar === undefined ? undefined : avatar === null ? null : "new",
    banner: banner === undefined ? undefined : banner === null ? null : "new",
  });

  const reset = () => {
    setDisplayName(null);
    setPronouns(null);
    setBio(null);
    setStyle(null);
    setAvatar(undefined);
    setBanner(undefined);
    setError(undefined);
  };

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const avatarId = avatar
        ? await client.uploadFile("avatars", avatar as unknown as File)
        : avatar;
      const bannerId = banner
        ? await client.uploadFile("backgrounds", banner as unknown as File)
        : banner;
      const body = buildUserEdit(original, {
        ...draft,
        avatar: avatarId,
        banner: bannerId,
      });
      // the style is one object on the server: keep what this page does not edit
      if (body.style)
        body.style = mergeStyle(JSON.parse(me.full), savedStyle, draft.style);
      if (Object.keys(body).length) await self.edit(body as never);
      reset();
      await loadProfile();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  const setLook = (change: Partial<LookStyle>) => {
    const next = { ...look, ...change };
    for (const key of Object.keys(change) as (keyof LookStyle)[])
      if (change[key] === undefined) delete next[key];
    setStyle(sameStyle(next, savedStyle) ? null : next);
  };

  const limits = client.limits?.file_upload_size_limits;
  const avatarSize = humanSize(limits?.avatars ?? 0);
  const bannerSize = humanSize(limits?.backgrounds ?? 0);
  const avatarUrl =
    avatar === null ? undefined : avatar ? avatar.uri : me.avatar;
  const bannerUrl =
    banner === null ? undefined : banner ? banner.uri : profile?.bannerURL;
  const shownName = draft.displayName.trim() || me.username;
  const fontLabel = !look.name_font
    ? t`Default font`
    : labels.font(look.name_font);
  const kind = colourKind(look.name_colour);
  const colourLabel =
    kind === "gradient"
      ? t`Gradient`
      : kind === "solid"
        ? t`Solid colour`
        : t`No colour`;
  const handle = userHandle(me);

  const pickAvatar = async () => {
    const picked = await pickImage([1, 1]);
    if (picked) setAvatar(picked);
  };
  const pickBanner = async () => {
    const picked = await pickImage([17, 6]);
    if (picked) setBanner(picked);
  };

  /** the whole gallery of one kind, on the Designs page (web LookShelf openDesigns) */
  const seeAll = (kind: "decorations" | "nameplates" | "effects") => {
    setSheet(null);
    router.push(`/designs/${kind}` as never);
  };
  /** a design's name ("A creator's design" until it is known); an old built-in one counts as none */
  const designLabel = (
    ref: string | undefined,
    name: string | undefined,
    none: string,
  ) => (isCommunityRef(ref) ? (name ?? t`A creator's design`) : none);

  return (
    <SettingsPage
      title={t`Profile`}
      testID="settings-profile"
      footer={
        <>
          <SaveBar
            dirty={dirty}
            saving={saving}
            error={error}
            onReset={reset}
            onSave={() => void save()}
          />
          <Toast text={toast} testID="profile-toast" />
        </>
      }
    >
      <Tabs value="profile" onTab={onTab} />

      <SettingsSection title={t`Images`}>
        <RowGroup>
          {/* web MediaRow: tap the picture to change it, the bin beside it removes it */}
          <MediaRow
            first
            title={t`Avatar`}
            lines={[t`512 × 512 px · up to ${avatarSize}`]}
            slot={
              <ImageSlot
                url={avatarUrl}
                round
                label={t`Change avatar`}
                onPress={() => void pickAvatar()}
                testID="profile-avatar-change"
              />
            }
            remove={
              avatarUrl ? (
                <HeaderButton
                  icon="trash"
                  size={18}
                  label={t`Remove avatar`}
                  onPress={() => setAvatar(null)}
                  testID="profile-avatar-remove"
                />
              ) : null
            }
          />
          <MediaRow
            title={t`Banner`}
            lines={[
              t`680 × 240 px · up to ${bannerSize}`,
              t`A GIF or animated WebP plays.`,
            ]}
            slot={
              <ImageSlot
                url={bannerUrl}
                label={t`Change banner`}
                onPress={() => void pickBanner()}
                testID="profile-banner-change"
              />
            }
            remove={
              bannerUrl ? (
                <HeaderButton
                  icon="trash"
                  size={18}
                  label={t`Remove banner`}
                  onPress={() => setBanner(null)}
                  testID="profile-banner-remove"
                />
              ) : null
            }
          />
        </RowGroup>
      </SettingsSection>

      {!me.bot ? (
        <SettingsSection title={t`Look`}>
          <RowGroup>
            <NavRow
              first
              leading={
                <DecoratedAvatar
                  url={avatarUrl ?? me.fallbackAvatar}
                  name={shownName}
                  size={26}
                  decoration={look.decoration}
                  file={look.decoration_file}
                />
              }
              title={t`Avatar decoration`}
              description={designLabel(
                look.decoration,
                decorationName,
                t`None`,
              )}
              onPress={() => setSheet("decoration")}
              testID="profile-decoration"
            />
            <NavRow
              icon="text-aa"
              title={t`Name style`}
              description={`${fontLabel} · ${colourLabel}`}
              onPress={() => setSheet("name")}
              testID="profile-name-style"
            />
            <NavRow
              icon="identification-card"
              title={t`Nameplate`}
              description={designLabel(look.nameplate, nameplateName, t`None`)}
              onPress={() => setSheet("nameplate")}
              testID="profile-nameplate"
            />
            <NavRow
              icon="sparkle"
              title={t`Profile effect`}
              description={designLabel(look.effect, effectName, t`No effect`)}
              onPress={() => setSheet("effect")}
              testID="profile-effect"
            />
          </RowGroup>
        </SettingsSection>
      ) : null}

      {!me.bot ? (
        <SettingsSection title={t`Profile theme`}>
          <ThemeEditor
            value={look.theme}
            onChange={(theme) => setLook({ theme })}
          />
        </SettingsSection>
      ) : null}

      <SettingsSection title={t`About`}>
        <View style={{ gap: 16 }}>
          <TextField
            label={t`Display name`}
            value={draft.displayName}
            onChangeText={setDisplayName}
            placeholder={me.username}
            maxLength={32}
            helper={`${draft.displayName.length}/32 · ${t`Shown instead of your username. Leave empty to use your username.`}`}
            testID="profile-display-name"
          />
          <TextField
            label={t`Pronouns`}
            value={draft.pronouns}
            onChangeText={setPronouns}
            placeholder={t`e.g. she/her, they/them`}
            maxLength={24}
            helper={`${draft.pronouns.length}/24`}
            testID="profile-pronouns"
          />
          <TextField
            label={t`Bio`}
            value={draft.bio}
            onChangeText={setBio}
            placeholder={t`Something cool about me...`}
            helper={t`Markdown and emoji are supported.`}
            multiline
            maxLength={2000}
            style={{ minHeight: 96, textAlignVertical: "top" }}
            testID="profile-bio"
          />
        </View>
      </SettingsSection>

      {!me.bot ? (
        <RowGroup>
          <NavRow
            first
            icon="at"
            title={t`Username`}
            description={(() => {
              const handleText = handle;
              return t`${handleText}. Change it in My Account.`;
            })()}
            onPress={() =>
              router.push({
                pathname: "/user-settings/[section]",
                params: { section: "account" },
              })
            }
            testID="profile-username"
          />
        </RowGroup>
      ) : null}

      {/* the live preview (web: a column beside the form; on a phone it follows the form) */}
      <ProfilePreview
        look={{ ...JSON.parse(me.full), ...look }}
        name={shownName}
        username={me.username}
        tag={userTag(me)}
        pronouns={draft.pronouns.trim()}
        bio={draft.bio.trim()}
        avatarUrl={avatarUrl ?? me.fallbackAvatar}
        bannerUrl={bannerUrl}
      />

      {profileError ? (
        <InlineError message={describeError(profileError)} />
      ) : null}
      {profile ? (
        <SectionsBlock
          key={`s-${(profile.sections ?? []).join(",")}-${profile.hiddenSections.join(",")}`}
          self={self}
          profile={profile}
          onSaved={(text) => {
            showToast(text);
            void loadProfile();
          }}
        />
      ) : null}
      {profile ? (
        <LinksBlock
          key={`l-${profile.links.join(",")}`}
          self={self}
          links={profile.links}
          onSaved={(text) => {
            showToast(text);
            void loadProfile();
          }}
        />
      ) : null}

      <ServerProfiles onOpen={setIdentity} />

      {sheet === "decoration" ? (
        <DesignPickerSheet
          kind="decorations"
          testID="decoration-dialog"
          title={t`Change avatar decoration`}
          description={t`A frame around your avatar, made by Zrzur's creators. All of them are free.`}
          searchLabel={t`Search decorations`}
          noneLabel={t`None`}
          emptyText={t`No decorations match your search.`}
          value={look.decoration}
          file={look.decoration_file}
          avatarUrl={avatarUrl ?? me.fallbackAvatar}
          name={shownName}
          onSeeAll={() => seeAll("decorations")}
          onApply={({ ref, file }) => {
            setLook({ decoration: ref, decoration_file: file });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "nameplate" ? (
        <DesignPickerSheet
          kind="nameplates"
          testID="nameplate-dialog"
          title={t`Change nameplate`}
          description={t`A background behind your name in member lists. All of them are free.`}
          searchLabel={t`Search nameplates`}
          noneLabel={t`None`}
          emptyText={t`No nameplates match your search.`}
          value={look.nameplate}
          file={look.nameplate_file}
          avatarUrl={avatarUrl ?? me.fallbackAvatar}
          name={shownName}
          onSeeAll={() => seeAll("nameplates")}
          onApply={({ ref, file }) => {
            setLook({ nameplate: ref, nameplate_file: file });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "effect" ? (
        <DesignPickerSheet
          kind="effects"
          testID="effect-dialog"
          title={t`Profile effect`}
          searchLabel={t`Search effects`}
          noneLabel={t`No effect`}
          emptyText={t`No effects match your search.`}
          note={t`Plays once when someone opens your profile, for up to 4 seconds.`}
          value={look.effect}
          file={look.effect_file}
          avatarUrl={avatarUrl ?? me.fallbackAvatar}
          name={shownName}
          onSeeAll={() => seeAll("effects")}
          onApply={({ ref, file }) => {
            setLook({ effect: ref, effect_file: file });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === "name" ? (
        <NameStyleSheet
          name={shownName}
          font={look.name_font}
          colours={look.name_colour}
          effect={look.name_effect}
          onApply={(font, colours, effect) => {
            setLook({
              name_font: font,
              name_colour: colours,
              name_effect: effect,
            });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {identity ? (
        <ServerIdentitySheet
          server={identity}
          onClose={() => setIdentity(null)}
        />
      ) : null}
    </SettingsPage>
  );
}

/** Profile sections: what shows and in which order (own save) */
function SectionsBlock({
  self,
  profile,
  onSaved,
}: {
  self: User;
  profile: OwnProfile;
  onSaved: (toast: string) => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const start = initialSections(
    profile.sections,
    profile.hiddenSections,
    profile.creator,
  );
  const [rows, setRows] = useState<SectionRow[]>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [announce, setAnnounce] = useState("");
  const dirty = JSON.stringify(rows) !== JSON.stringify(start);

  const names: Record<string, string> = {
    about: t`About me`,
    links: t`Links`,
    creations: t`Their creations`,
    wearing: t`Wearing`,
    member_since: t`Member since`,
    connections: t`Connections`,
    games: t`Games`,
  };

  const move = (index: number, by: -1 | 1) => {
    const next = moveSection(rows, index, by);
    setRows(next);
    const label = names[rows[index].id];
    const n = index + by + 1;
    setAnnounce(t`${label}: position ${n}`);
  };

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await self.edit({
        profile: sectionsBody(rows, profile.hiddenSections),
      } as never);
      onSaved(t`Saved`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection
      title={t`Profile sections`}
      description={t`Choose what shows on your profile and in what order. Hidden sections are not sent to anyone.`}
    >
      <View style={{ gap: 8 }}>
        <RowGroup>
          {rows.map((row, i) => {
            const label = names[row.id];
            return (
              // web: the switch first, the name, then the move arrows
              <View
                key={row.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  minHeight: 52,
                  paddingStart: 8,
                  paddingEnd: 4,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: palette.borderSubtle,
                }}
              >
                <Toggle
                  label={label}
                  value={row.shown}
                  onChange={(shown) =>
                    setRows(
                      rows.map((r) => (r.id === row.id ? { ...r, shown } : r)),
                    )
                  }
                  testID={`section-${row.id}`}
                />
                <AText
                  variant="label"
                  weight="medium"
                  color={row.shown ? palette.fg : palette.muted}
                  style={{ flex: 1 }}
                  numberOfLines={1}
                >
                  {label}
                </AText>
                <IconButton
                  icon="caret-up"
                  size="menu"
                  color={palette.fg2}
                  label={t`Move ${label} up`}
                  disabled={i === 0}
                  onPress={() => move(i, -1)}
                />
                <IconButton
                  icon="caret-down"
                  size="menu"
                  color={palette.fg2}
                  label={t`Move ${label} down`}
                  disabled={i === rows.length - 1}
                  onPress={() => move(i, 1)}
                />
              </View>
            );
          })}
        </RowGroup>
        <AText
          variant="tiny"
          color="transparent"
          accessibilityLiveRegion="polite"
          style={{ height: 1, opacity: 0 }}
        >
          {announce}
        </AText>
        <Note>{t`Roles, mutual servers and the message box keep their place.`}</Note>
        <InlineError message={error} />
        {dirty ? (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 8,
            }}
          >
            <TextButton label={t`Reset`} onPress={() => setRows(start)} />
            <Button
              label={t`Save changes`}
              size="sm"
              status={busy ? "submitting" : "ready"}
              onPress={() => void save()}
              testID="sections-save"
            />
          </View>
        ) : null}
      </View>
    </SettingsSection>
  );
}

/** Links on the profile, up to five https:// addresses (own save) */
function LinksBlock({
  self,
  links,
  onSaved,
}: {
  self: User;
  links: string[];
  onSaved: (toast: string) => void;
}) {
  const { t } = useLingui();
  const [list, setList] = useState<string[]>(links);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const dirty =
    JSON.stringify(cleanLinks(list)) !== JSON.stringify(cleanLinks(links)) ||
    list.length !== links.length;
  const problems = list.map(linkProblem);

  const save = async () => {
    setTried(true);
    if (problems.some(Boolean)) return;
    setBusy(true);
    setError(undefined);
    try {
      await self.edit({ profile: { links: cleanLinks(list) } } as never);
      onSaved(t`Saved`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection
      title={t`Links`}
      description={t`Up to ${MAX_LINKS} links, starting with https://. People see the real site address and a warning before they leave Zrzur. Others can see this.`}
    >
      <View style={{ gap: 12 }}>
        {list.length === 0 ? <Note>{t`No links yet.`}</Note> : null}
        {list.map((value, i) => {
          const n = i + 1;
          const problem = tried ? problems[i] : undefined;
          return (
            <View
              key={i}
              style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}
            >
              <View style={{ flex: 1 }}>
                <TextField
                  label={t`Link ${n}`}
                  value={value}
                  onChangeText={(v) =>
                    setList(list.map((l, j) => (j === i ? v : l)))
                  }
                  placeholder="https://"
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={256}
                  style={{ writingDirection: "ltr", textAlign: "left" }}
                  helper={problem ? undefined : linkHost(value)}
                  error={
                    problem === "https"
                      ? t`Links must start with https://`
                      : problem === "host"
                        ? t`Use a real site address, such as https://example.com`
                        : undefined
                  }
                  testID={`profile-link-${n}`}
                />
              </View>
              <View style={{ marginTop: 28 }}>
                <IconButton
                  icon="trash"
                  size="menu"
                  label={t`Remove link ${n}`}
                  onPress={() => setList(list.filter((_, j) => j !== i))}
                />
              </View>
            </View>
          );
        })}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          {list.length < MAX_LINKS ? (
            <SmallButton
              label={t`Add link`}
              onPress={() => setList([...list, ""])}
              testID="profile-link-add"
            />
          ) : (
            <View />
          )}
          {dirty ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <TextButton
                label={t`Reset`}
                onPress={() => {
                  setList(links);
                  setTried(false);
                }}
              />
              <Button
                label={t`Save changes`}
                size="sm"
                status={busy ? "submitting" : "ready"}
                onPress={() => void save()}
                testID="links-save"
              />
            </View>
          ) : null}
        </View>
        <InlineError message={error} />
      </View>
    </SettingsSection>
  );
}

/** Server profiles: one row per joined server, opens the identity dialog */
function ServerProfiles({ onOpen }: { onOpen: (server: Server) => void }) {
  const { t } = useLingui();
  const ids = useServerIds();
  return (
    <SettingsSection
      title={t`Server profiles`}
      description={t`Use a different nickname or avatar in a specific server.`}
    >
      <RowGroup>
        {ids.length ? (
          ids.map((id, i) => (
            <ServerRow key={id} id={id} first={i === 0} onOpen={onOpen} />
          ))
        ) : (
          <View style={{ padding: 16, gap: 2 }}>
            <EmptyRowTitle
              title={t`You're not in any servers yet`}
              text={t`Server profiles appear here once you join one.`}
            />
          </View>
        )}
      </RowGroup>
    </SettingsSection>
  );
}

function EmptyRowTitle({ title, text }: { title: string; text: string }) {
  const { palette } = useTheme();
  return (
    <>
      <AText variant="label" weight="semibold" color={palette.fg}>
        {title}
      </AText>
      <AText variant="small" color={palette.muted}>
        {text}
      </AText>
    </>
  );
}

function ServerRow({
  id,
  first,
  onOpen,
}: {
  id: string;
  first: boolean;
  onOpen: (server: Server) => void;
}) {
  const server = useServer(id);
  const s = useFields(server, (v) => ({ name: v.name, icon: v.iconURL }));
  if (!server || !s) return null;
  return (
    <NavRow
      first={first}
      leading={<Avatar url={s.icon} name={s.name} size={24} square />}
      title={s.name}
      onPress={() => onOpen(server)}
      testID={`server-profile-${id}`}
    />
  );
}

/** One picture row (web MediaRow): the picture and its bin, then what it should be */
function MediaRow({
  first,
  title,
  lines,
  slot,
  remove,
}: {
  first?: boolean;
  title: string;
  lines: string[];
  slot: React.ReactNode;
  remove: React.ReactNode;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 16,
        padding: 14,
      }}
    >
      {first ? null : (
        <View
          style={{
            position: "absolute",
            top: 0,
            start: 16,
            end: 16,
            height: 1,
            backgroundColor: palette.borderSubtle,
          }}
        />
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {slot}
        {remove}
      </View>
      <View
        style={{
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 180,
          minWidth: 0,
          gap: 2,
        }}
      >
        <AText variant="label" weight="medium" color={palette.fg}>
          {title}
        </AText>
        {lines.map((line) => (
          <AText key={line} variant="small" color={palette.muted}>
            {line}
          </AText>
        ))}
      </View>
    </View>
  );
}

/**
 * The picture you have, 72 px round or a 56 px banner (web FileInput
 * ImagePreview): the field's fill and a strong edge, dashed with an upload
 * mark while empty; a picture that fails to load shows the mark too.
 */
function ImageSlot({
  url,
  round,
  label,
  onPress,
  testID,
}: {
  url?: string;
  round?: boolean;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { palette } = useTheme();
  const [failed, setFailed] = useState<string>();
  const shown = url && failed !== url ? url : undefined;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: round ? 72 : Math.round((56 * 680) / 240),
        height: round ? 72 : 56,
        borderRadius: round ? radius.full : radius.md,
        overflow: "hidden",
        borderWidth: 1,
        borderStyle: shown ? "solid" : "dashed",
        borderColor: palette.borderStrong,
        backgroundColor: palette.field,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {shown ? (
        <Image
          source={{ uri: shown }}
          key={shown}
          recyclingKey={shown}
          cachePolicy="memory-disk"
          contentFit="cover"
          transition={120}
          onError={() => setFailed(shown)}
          accessibilityIgnoresInvertColors
          style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}
        />
      ) : (
        <Icon name="upload-simple" size="lg" color={palette.muted} />
      )}
    </Pressable>
  );
}

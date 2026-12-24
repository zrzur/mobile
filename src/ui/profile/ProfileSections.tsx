import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { ServerMember, User } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image } from "expo-image";
import { Pressable, Text, TextInput, type TextInputInstance, View } from "react-native";

import { longDate } from "@/chat/time";
import { formatTimestamp } from "@/chat/format/timestamps";
import { type Inline, parseMessage } from "@/chat/markdown";
import { directionText } from "@/chat/paragraphs";
import { openLink } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { secureStorage } from "@/lib/secureStorage";
import { useSolid } from "@/sdk/bridge";
import { fontFamily, lineHeightFor } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Logo } from "@/ui/Logo";

import type { FullProfile, ProfileConnection, ProfileGames } from "./data";
import { type Mutual, interestsAt, linkDomain, linkName, mutualFor, safeProfileLinks, serviceUrl, visibleSections } from "./logic";
import { Chip, ChipText, ProfileButton, Section, useInk } from "./parts";
import { ProfileTournaments, useProfileTournaments } from "@/ui/tournaments/ProfileTournaments";
import { BotAbout, BotCommands } from "./BotSections";
import { CommunityCreations, ProfileWearing } from "./ProfileTiles";
import { ProfileActivity, useActivities } from "./ProfileActivity";
import { ProfileTeams, useProfileTeams } from "@/ui/teams/ProfileTeams";
import { AchievementStrip, SteamGamesSheet, SteamTile } from "./SteamGames";
import { ACHIEVEMENTS_SHOWN, serviceImage, splitBattleTag, steamProfileUrl } from "./steam";
import { useFormScope } from "@/ui/kit/keyboard";
import { IconButton } from "@/ui/kit/IconButton";
import { copyToClipboard } from "@/ui/kit/share";
import { openLayer, openProfile } from "./store";
import { MAX_NOTE, loadNote, localNoteKey, saveNote, writeLocalNote } from "./noteSync";
import { inputDirStyle, isolate, paragraphDirStyle } from "@/ui/kit/bidi";
import { radius } from "@/theme/tokens";

const HEX = /^#[0-9a-f]{6}$/i;

/** Placeholder bars while the profile loads (web ProfileSkeleton) */
export function ProfileSkeleton() {
  const ink = useInk();
  const bar = (width: number | `${number}%`, height = 16) => <View style={{ width, height, borderRadius: radius.row, backgroundColor: ink.chip }} />;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 12 }}>
      {bar("40%")}
      {bar("100%")}
      {bar("72%")}
      {bar("100%", 120)}
      {bar("100%")}
    </View>
  );
}

/** Member since: on Zrzur, and on this server when opened from one */
function Joined({ user, member, first }: { user: User; member?: ServerMember; first: boolean }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const f = useFields(user, (u) => ({ since: u.createdAt.getTime() }));
  const m = useFields(member, (x) => ({ joined: x.joinedAt.getTime(), server: x.server?.name ?? "", icon: x.server?.iconURL }));
  if (!f) return null;
  const since = longDate(new Date(f.since), i18n.locale);
  const joined = m ? longDate(new Date(m.joined), i18n.locale) : "";
  const server = m?.server ?? "";
  return (
    <Section first={first} label={t`Member since`}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
          <View style={{ marginTop: 2 }}>
            <Logo size={16} color={ink.ink2} />
          </View>
          <AText variant="smallLoose" color={ink.ink2} style={{ flex: 1 }}>
            {t`Zrzur since ${since}`}
          </AText>
        </View>
        {m && server ? (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <View style={{ marginTop: 2 }}>
              <Avatar url={m.icon} name={server} size={16} square />
            </View>
            <AText variant="smallLoose" color={ink.ink2} style={{ flex: 1 }}>
              {t`in ${server} since ${joined}`}
            </AText>
          </View>
        ) : null}
      </View>
    </Section>
  );
}

const BIO_LINES = 4;

/**
 * The bio's words in the profile's ink (web ProfileBio: 13/20, secondary,
 * links underlined). One text block, so a clamp ends on a whole line with "…".
 */
export function BioText({ content, lines, onLayout }: { content: string; lines?: number; onLayout?: (height: number) => void }) {
  const { i18n } = useLingui();
  const ink = useInk();
  const { palette } = useTheme();
  const client = useClient();
  const cdn = client.configuration?.features?.autumn?.url?.replace(/\/$/, "");
  const blocks = parseMessage(content);
  const inline = (pieces: Inline[], key: string): React.ReactNode[] =>
    pieces.map((p, i) => {
      const k = `${key}-${i}`;
      switch (p.t) {
        case "text":
          return p.v;
        case "bold":
          return (
            <Text key={k} style={{ fontFamily: fontFamily(i18n.locale, "bold") }}>
              {inline(p.c, k)}
            </Text>
          );
        case "italic":
          return (
            <Text key={k} style={{ fontStyle: "italic" }}>
              {inline(p.c, k)}
            </Text>
          );
        case "underline":
        case "strike":
          return (
            <Text key={k} style={{ textDecorationLine: p.t === "underline" ? "underline" : "line-through" }}>
              {inline(p.c, k)}
            </Text>
          );
        case "spoiler":
          return (
            <Text key={k} style={{ color: ink.muted }}>
              {inline(p.c, k)}
            </Text>
          );
        case "code":
          return (
            <Text key={k} style={{ fontFamily: "monospace", backgroundColor: ink.chip, color: ink.ink }}>
              {` ${p.v} `}
            </Text>
          );
        case "user": {
          const user = client.users.get(p.id);
          return (
            <Text key={k} accessibilityRole="button" onPress={() => openProfile(p.id)} style={{ color: ink.themed ? ink.ink : palette.accentText, fontFamily: fontFamily(i18n.locale, "semibold") }}>
              {isolate(`@${user?.displayName ?? user?.username ?? "…"}`)}
            </Text>
          );
        }
        case "role":
          return `@…`;
        // as the web's bio: plain words, no ping and no command run from a profile
        case "everyone":
          return "@everyone";
        case "here":
          return "@here";
        case "command":
          return isolate(`/${p.name}`);
        case "time":
          return isolate(formatTimestamp(p.seconds, p.format, i18n.locale));
        case "channel": {
          const channel = client.channels.get(p.id);
          return `#${channel?.name ?? "…"}`;
        }
        case "emoji":
          return cdn ? <Image key={k} source={{ uri: `${cdn}/emojis/${p.id}` }} style={{ width: 18, height: 18 }} cachePolicy="memory-disk" contentFit="contain" /> : `:${p.id}:`;
        case "link":
          return (
            <Text key={k} accessibilityRole="link" onPress={() => openLink(p.url, p.label ?? p.url)} style={{ color: ink.link, textDecorationLine: "underline" }}>
              {isolate(p.label ?? p.url)}
            </Text>
          );
      }
    });
  const body: React.ReactNode[] = [];
  blocks.forEach((b, i) => {
    if (i) body.push("\n");
    body.push(b.t === "codeblock" ? <Text key={`c${i}`} style={{ fontFamily: "monospace" }}>{b.v}</Text> : inline(b.c, `b${i}`));
  });
  // dir="auto": the bio's own first letter decides its direction and its side (one block, so a clamp ends on a whole line)
  const own = paragraphDirStyle(blocks.map((b) => (b.t === "codeblock" ? "" : directionText(b.c))).join(" "));
  return (
    <AText
      variant="smallLoose"
      color={ink.ink2}
      numberOfLines={lines}
      onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.height) : undefined}
      style={own}
    >
      {body}
    </AText>
  );
}

/** About me: four whole lines ending in "…", then Show more / Show less */
function Bio({ content, first }: { content?: string; first: boolean }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  if (!content) return null;
  const line = lineHeightFor(i18n.locale, 20, 13);
  return (
    <Section first={first} title={t`About me`}>
      <View testID="profile-bio">
        <BioText content={content} lines={open ? undefined : BIO_LINES} />
        {/* the whole text, unseen, tells whether it runs past four lines */}
        {!long ? (
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, start: 0, end: 0, opacity: 0 }}>
            <BioText content={content} onLayout={(h) => h > line * BIO_LINES + 1 && setLong(true)} />
          </View>
        ) : null}
      </View>
      {long ? (
        <Pressable
          testID="profile-bio-more"
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginVertical: -12 }}
        >
          <AText variant="smallLoose" weight="semibold" color={ink.ink}>
            {open ? t`Show less` : t`Show more`}
          </AText>
        </Pressable>
      ) : null}
    </Section>
  );
}

/** Links as compact chips: a known site's name, or the site itself */
function Links({ links, first }: { links: string[]; first: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const safe = safeProfileLinks(links);
  if (!safe.length) return null;
  return (
    <Section first={first} title={t`Links`}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {safe.map((l, i) => (
          <Chip key={`${l.href}-${i}`} testID="profile-link" label={l.href} onPress={() => openLink(l.href)} leading={<Icon name="link" size="sm" color={ink.ink} />}>
            <ChipText strong>{linkName(l.host)}</ChipText>
            {safe.length === 1 && linkName(l.host) !== linkDomain(l.host) ? (
              <AText variant="caption" color={ink.ink2} numberOfLines={1}>
                {linkDomain(l.host)}
              </AText>
            ) : null}
          </Chip>
        ))}
      </View>
    </Section>
  );
}

const SERVICE_NAMES: Record<string, string> = {
  twitch: "Twitch",
  github: "GitHub",
  battlenet: "Battle.net",
  steam: "Steam",
  spotify: "Spotify",
  xbox: "Xbox",
  playstation: "PlayStation",
  bluesky: "Bluesky",
};

/** A linked account as the profile sends it (web linkedServices ProfileConnection) */
type Connection = ProfileConnection & { avatar_url?: string; real_name?: string; bio?: string };

/** Rows before "Show all" (web FIRST_GAMES, FIRST_REPOS) */
const FIRST_ROWS = 3;

/** The panel round one Interests tab (web ProfileCard `panel`) */
function Panel({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const ink = useInk();
  return (
    <View testID={testID} style={{ gap: 12, minWidth: 0, padding: 12, borderRadius: radius.md, backgroundColor: ink.chip }}>
      {children}
    </View>
  );
}

/** A small plain line in the panel (web panelParts Plain, 13/20) */
function Plain({ children }: { children: string }) {
  const ink = useInk();
  return (
    <AText variant="smallLoose" color={ink.ink2}>
      {children}
    </AText>
  );
}

/** Head of a panel: picture, name (opens the service), facts, then what sits at the end */
function PanelHead({ leading, name, nameLabel, href, facts, end, ltr }: { leading: React.ReactNode; name: React.ReactNode; nameLabel: string; href?: string; facts: string; end?: React.ReactNode; ltr?: boolean }) {
  const ink = useInk();
  const title = (
    <AText autoDir={!ltr} variant="bodyTight" weight="semibold" color={ink.ink} numberOfLines={1} style={ltr ? { writingDirection: "ltr" } : undefined}>
      {name}
    </AText>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
      {leading}
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
        {href ? (
          // a 44 px target that keeps the line where it was (web NameLink _phone)
          <Pressable accessibilityRole="link" accessibilityLabel={nameLabel} onPress={() => openLink(href)} style={{ maxWidth: "100%", minHeight: 44, marginVertical: -12, justifyContent: "center" }}>
            {title}
          </Pressable>
        ) : (
          title
        )}
        <AText variant="caption" color={ink.ink2}>
          {facts}
        </AText>
      </View>
      {end}
    </View>
  );
}

/** One row of a panel: its picture, the name, a small fact at the end */
function PanelRow({ leading, name, end, href, mono }: { leading?: React.ReactNode; name: string; end?: string; href?: string; mono?: boolean }) {
  const ink = useInk();
  const text = (
    <AText autoDir={!mono} variant="smallLoose" color={ink.ink} numberOfLines={1} style={mono ? { fontFamily: "monospace", writingDirection: "ltr" } : undefined}>
      {name}
    </AText>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 24, minWidth: 0 }}>
      {leading}
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
        {href ? (
          <Pressable accessibilityRole="link" onPress={() => openLink(href)} style={{ maxWidth: "100%", minHeight: 44, marginVertical: -10, justifyContent: "center" }}>
            {text}
          </Pressable>
        ) : (
          text
        )}
      </View>
      {end ? (
        <AText autoDir variant="caption" color={ink.ink2} numberOfLines={1} style={{ flexShrink: 0, maxWidth: "45%", fontVariant: ["tabular-nums"] }}>
          {end}
        </AText>
      ) : null}
    </View>
  );
}

/** Show all N / Show more under the rows (web panelParts More) */
function MoreButton({ label, expanded, onPress, testID }: { label: string; expanded: boolean; onPress: () => void; testID?: string }) {
  const ink = useInk();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginVertical: -10 }}>
      <AText variant="smallLoose" weight="semibold" color={ink.ink}>
        {label}
      </AText>
    </Pressable>
  );
}

/**
 * Games from a linked Steam account (web ProfileGamesPanel): who, how many
 * games and hours, View (the games sheet), the most played games with their
 * pictures and hours, and the latest achievements behind Show more. A
 * private account shows one plain line, without its name or link.
 */
function SteamPanel({ games }: { games: ProfileGames }) {
  const { t, i18n } = useLingui();
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState(false);
  const number = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);
  const list = games.games ?? [];
  const shown = all ? list : list.slice(0, FIRST_ROWS);
  const strip = (games.achievements ?? []).slice(0, ACHIEVEMENTS_SHOWN);
  const link = steamProfileUrl(games.profile_url);
  if (games.private)
    return (
      <Panel testID="profile-games">
        <Plain>{t`This Steam account is private.`}</Plain>
      </Panel>
    );
  const facts = [...(games.game_count !== undefined ? [t`${number(games.game_count ?? 0)} games`, t`${number(games.total_hours ?? 0)} h`] : []), t`From Steam`].join(" · ");
  return (
    <Panel testID="profile-games">
      <PanelHead
        leading={<SteamTile name={games.display_name} size={36} round />}
        name={games.display_name}
        nameLabel={t`Open Steam profile`}
        href={link}
        facts={facts}
        end={
          <Chip testID="profile-interest-view" label={t`View`} onPress={() => setSheet(true)}>
            <ChipText>{t`View`}</ChipText>
          </Chip>
        }
      />
      {shown.length ? (
        <View style={{ gap: 4 }}>
          {shown.map((g) => (
            <PanelRow key={g.appid} leading={<SteamTile url={g.icon_url} name={g.name} size={24} />} name={g.name} end={t`${number(g.hours)} h`} />
          ))}
        </View>
      ) : !strip.length ? (
        <Plain>{t`No games to show.`}</Plain>
      ) : null}
      {list.length > FIRST_ROWS || strip.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
          {list.length > FIRST_ROWS ? <MoreButton label={all ? t`Show less` : t`Show all ${list.length}`} expanded={all} onPress={() => setAll((v) => !v)} /> : null}
          {strip.length ? <MoreButton testID="profile-games-more" label={more ? t`Show less` : t`Show more`} expanded={more} onPress={() => setMore((v) => !v)} /> : null}
        </View>
      ) : null}
      {more && strip.length ? <AchievementStrip achievements={strip} /> : null}
      <SteamGamesSheet games={games} visible={sheet} onClose={() => setSheet(false)} />
    </Panel>
  );
}

/** "Live now": the live colour, outlined, never a filled action (web Live) */
function LiveMark() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const ink = useInk();
  const colour = ink.themed ? ink.ink : palette.onlineText;
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, borderRadius: radius.full, borderWidth: 1, borderColor: colour }}>
      <View style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: colour }} />
      <AText variant="caption" weight="medium" color={colour}>
        {t`Live now`}
      </AText>
    </View>
  );
}

/**
 * A linked Twitch, GitHub, Battle.net, Spotify, Xbox, PlayStation or Bluesky account, built like the Games
 * panel (web ProfileConnectionPanel): picture, name that opens the service,
 * facts ending in its source, View, then its rows.
 */
function ServicePanel({ connection }: { connection: Connection }) {
  const { t } = useLingui();
  const client = useClient();
  const ink = useInk();
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const service = connection.service;
  const name = SERVICE_NAMES[service] ?? service;
  const url = serviceUrl(service, connection.profile_url);

  if (service === "battlenet") {
    const tag = splitBattleTag(connection.display_name);
    const copy = async () => {
      await copyToClipboard(connection.display_name);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };
    return (
      <Panel testID="profile-battlenet">
        <PanelHead
          leading={
            <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
              <Icon name="identification-badge" size="lg" color={ink.ink} />
            </View>
          }
          ltr
          name={
            <>
              {tag.name}
              <AText variant="bodyTight" weight="medium" color={ink.ink2}>
                {tag.number}
              </AText>
            </>
          }
          nameLabel={connection.display_name}
          facts={t`From Battle.net`}
          end={
            <IconButton icon={copied ? "check" : "copy"} size="md" color={ink.ink} label={copied ? t`Copied` : t`Copy BattleTag`} onPress={() => void copy()} />
          }
        />
        {copied ? (
          <AText variant="caption" color={ink.ink2} accessibilityLiveRegion="polite">
            {t`Copied`}
          </AText>
        ) : null}
      </Panel>
    );
  }

  const facts =
    service === "github"
      ? [connection.followers !== undefined ? t`${plural(connection.followers, { one: "# follower", other: "# followers" })}` : "", connection.public_repos !== undefined ? t`${plural(connection.public_repos, { one: "# repository", other: "# repositories" })}` : "", t`From GitHub`]
      : service === "twitch"
        ? [connection.kind === "partner" ? t`Partner` : connection.kind === "affiliate" ? t`Affiliate` : "", t`From Twitch`]
        : // Spotify, Xbox, PlayStation, Bluesky: the name and where it is from (web ServiceHead)
          [t`From ${name}`];
  const repos = connection.repos ?? [];
  const shown = all ? repos : repos.slice(0, FIRST_ROWS);
  return (
    <Panel testID={`profile-${service}`}>
      <PanelHead
        leading={<SteamTile src={serviceImage((u) => client.proxyFile(u), service, connection.avatar_url)} name={connection.display_name} size={36} round />}
        name={connection.display_name}
        nameLabel={t`Open on ${name}`}
        href={url}
        facts={facts.filter(Boolean).join(" · ")}
        end={
          url ? (
            <Chip testID="profile-interest-view" label={t`View on ${name}`} onPress={() => openLink(url)}>
              <ChipText>{t`View`}</ChipText>
            </Chip>
          ) : undefined
        }
      />
      {connection.bio ? (
        <AText autoDir variant="smallLoose" color={ink.ink2} numberOfLines={2}>
          {connection.bio}
        </AText>
      ) : null}
      {service === "twitch" ? (
        connection.live ? (
          <View style={{ gap: 4, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: ink.line }}>
            <LiveMark />
            {connection.live_title ? (
              <AText autoDir variant="smallLoose" color={ink.ink} numberOfLines={1}>
                {connection.live_title}
              </AText>
            ) : null}
            {connection.game ? (
              <AText autoDir variant="caption" color={ink.ink2}>
                {connection.game}
              </AText>
            ) : null}
          </View>
        ) : connection.game ? (
          <PanelRow name={t`Last stream`} end={connection.game} />
        ) : null
      ) : null}
      {shown.length ? (
        <View style={{ gap: 4 }}>
          {shown.map((r) => (
            <PanelRow
              key={r.id}
              mono
              leading={
                <View style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="code" size="xs" color={ink.ink2} />
                </View>
              }
              name={r.name}
              href={serviceUrl("github", r.url)}
              end={[r.language, t`${plural(r.stars, { one: "# star", other: "# stars" })}`].filter(Boolean).join(" · ")}
            />
          ))}
        </View>
      ) : null}
      {repos.length > FIRST_ROWS ? <MoreButton label={all ? t`Show less` : t`Show all ${repos.length}`} expanded={all} onPress={() => setAll((v) => !v)} /> : null}
    </Panel>
  );
}

/** Games and linked accounts as tabs, one per service (web ProfileInterests) */
function Interests({ profile, first }: { profile: FullProfile; first: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const items = [...(profile.games ? [{ id: "games", label: t`Games` }] : []), ...profile.connections.map((c) => ({ id: c.service as string, label: SERVICE_NAMES[c.service] ?? c.service }))];
  const [picked, setPicked] = useState<string | null>(null);
  if (!items.length) return null;
  const current = items.find((i) => i.id === picked)?.id ?? items[0].id;
  const connection = profile.connections.find((c) => c.service === current);
  return (
    <Section first={first} title={t`Interests`}>
      {items.length > 1 ? (
        <View accessibilityRole="tablist" accessibilityLabel={t`Interests`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {items.map((i) => (
            <Pressable
              key={i.id}
              testID={`profile-interest-${i.id}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: current === i.id }}
              onPress={() => setPicked(i.id)}
              // the open tab is turned round: ink on the surface (web ProfileInterests Tabs)
              style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: radius.row, justifyContent: "center", borderWidth: 1, borderColor: current === i.id ? "transparent" : ink.line, backgroundColor: current === i.id ? ink.ink : "transparent" }}
            >
              <AText variant="caption" weight="medium" color={current === i.id ? ink.ring : ink.ink}>
                {i.label}
              </AText>
            </Pressable>
          ))}
        </View>
      ) : null}
      {current === "games" && profile.games ? <SteamPanel key="games" games={profile.games} /> : connection ? <ServicePanel key={current} connection={connection as Connection} /> : null}
    </Section>
  );
}

/**
 * Server roles as chips with their colour. The card says only "Roles" and,
 * for someone who may change them, ends the row with a + that opens the
 * role picker (web ProfileRoles: shown then even with no role yet).
 */
function Roles({ member, first, card }: { member?: ServerMember; first: boolean; card?: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const f = useFields(member, (m) => {
    const server = m.server;
    const mine = server?.member;
    return {
      server: server?.name ?? "",
      roles: m.orderedRoles.filter((r) => (server ? server.roles.has(r.id) : true)).map((r) => ({ id: r.id, name: r.name, colour: r.colour })),
      // web roleAccess canEditRoles: the owner, or Assign Roles for yourself and those below you
      editable: !!server && (!!server.owner?.self || (server.havePermission("AssignRoles") && (!!m.user?.self || (!!mine && m.inferiorTo(mine))))),
    };
  });
  const add = card && f?.editable && member;
  if (!f || (!f.roles.length && !add)) return null;
  const server = f.server;
  return (
    <Section first={first} title={server && !card ? t`Roles in ${server}` : t`Roles`}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {[...f.roles].reverse().map((r) => (
          <Chip key={r.id} leading={<View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: r.colour && HEX.test(r.colour) ? r.colour : ink.ink2 }} />}>
            <ChipText>{r.name}</ChipText>
          </Chip>
        ))}
        {add ? (
          <Pressable
            testID="profile-add-role"
            accessibilityRole="button"
            accessibilityLabel={t`Add role`}
            onPress={() => openLayer(member.id.user, member.id.server, "roles")}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={({ pressed }) => ({ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: radius.row, borderWidth: 1, borderColor: ink.line, backgroundColor: pressed ? ink.chipPressed : ink.chip })}
          >
            <Icon name="plus" size="sm" color={ink.ink} />
          </Pressable>
        ) : null}
      </View>
    </Section>
  );
}

/** Servers and friends in common: a summary line, then the chips */
function Mutuals({ user, onLeave, first }: { user: User; onLeave: () => void; first: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const client = useClient();
  const selfId = useSelfId();
  const [mutual, setMutual] = useState<{ for: string; list: Mutual | null } | null>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    let alive = true;
    void mutualFor(() => user.fetchMutual(), selfId ?? "", user.id, Date.now()).then((list) => alive && setMutual({ for: user.id, list }));
    return () => {
      alive = false;
    };
  }, [user, selfId]);
  const ids = mutual?.for === user.id ? mutual.list : null;
  const servers = useSolid(
    useCallback(
      () =>
        JSON.stringify(
          (ids?.servers ?? [])
            .map((id) => client.servers.get(id))
            .filter((s) => !!s)
            .map((s) => ({ id: s!.id, name: s!.name, icon: s!.iconURL })),
        ),
      [client, ids],
    ),
  );
  const friends = useSolid(
    useCallback(
      () =>
        JSON.stringify(
          (ids?.users ?? [])
            .map((id) => client.users.get(id))
            .filter((u) => !!u)
            .map((u) => ({ id: u!.id, name: u!.displayName, avatar: u!.avatarURL })),
        ),
      [client, ids],
    ),
  );
  if (!ids) return null;
  const s = JSON.parse(servers) as { id: string; name: string; icon?: string }[];
  const f = JSON.parse(friends) as { id: string; name: string; avatar?: string }[];
  const count = (text: string) => (
    <Pressable testID="profile-mutual-open" accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setOpened(true)} style={{ minHeight: 44, justifyContent: "center", marginVertical: -12 }}>
      <AText variant="smallLoose" weight="medium" color={ink.ink} style={{ textDecorationLine: "underline" }}>
        {text}
      </AText>
    </Pressable>
  );
  return (
    <Section first={first} title={t`In common`} label={t`Servers and friends in common`}>
      {!s.length && !f.length ? (
        <AText testID="mutual-none" variant="smallLoose" color={ink.ink2}>
          {t`No servers or friends in common.`}
        </AText>
      ) : !opened ? (
        <View testID="mutual-summary" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {s.length ? (
            <>
              <View style={{ flexDirection: "row", paddingStart: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {s.slice(0, 3).map((x) => (
                  <View key={x.id} style={{ marginStart: -8, borderRadius: radius.row, borderWidth: 2, borderColor: ink.ring }}>
                    <Avatar url={x.icon} name={x.name} size={20} square />
                  </View>
                ))}
              </View>
              {count(t`Servers: ${s.length}`)}
            </>
          ) : null}
          {s.length && f.length ? (
            <AText variant="smallLoose" color={ink.muted} accessibilityElementsHidden>
              ·
            </AText>
          ) : null}
          {f.length ? count(t`Friends: ${f.length}`) : null}
        </View>
      ) : (
        <>
          {s.length ? (
            <View testID="mutual-servers" style={{ gap: 4 }}>
              <AText variant="caption" weight="medium" color={ink.muted}>
                {t`Servers`}
              </AText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {s.map((x) => (
                  <Chip
                    key={x.id}
                    label={x.name}
                    onPress={() => {
                      onLeave();
                      router.push({ pathname: "/server/[id]", params: { id: x.id } });
                    }}
                    leading={<Avatar url={x.icon} name={x.name} size={16} square />}
                  >
                    <ChipText>{x.name}</ChipText>
                  </Chip>
                ))}
              </View>
            </View>
          ) : null}
          {f.length ? (
            <View testID="mutual-friends" style={{ gap: 4 }}>
              <AText variant="caption" weight="medium" color={ink.muted}>
                {t`Friends`}
              </AText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {f.map((x) => (
                  <Chip key={x.id} label={x.name} onPress={() => openProfile(x.id)} leading={<Avatar url={x.avatar} name={x.name} size={16} />}>
                    <ChipText>{x.name}</ChipText>
                  </Chip>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
    </Section>
  );
}

/** Pause in typing before the note is saved, in ms (web ProfileNote) */
const SAVE_AFTER_MS = 700;

/**
 * A note about someone for your eyes only, kept with the account so it is the
 * same on every device (Zrzur 26.5, `noteSync`); on a server without notes it
 * stays on this phone, as the line under the field then says.
 */
function Note({ userId, first }: { userId: string; first: boolean }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const { palette } = useTheme();
  const client = useClient();
  const selfId = useSelfId();
  const key = localNoteKey(selfId, userId);
  const [value, setValue] = useState<{ key: string; text: string } | null>(null);
  const [synced, setSynced] = useState(true);
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** what the account has, to skip saving the same text twice */
  const saved = useRef("");
  /** the text waiting to be saved, for the save on close */
  const pending = useRef<{ userId: string; text: string } | null>(null);
  // the profile sheet's scroll view (KeyboardScrollView) brings the field above the keyboard
  const field = useRef<TextInputInstance | null>(null);
  const reveal = useFormScope()?.reveal;
  useEffect(() => {
    let alive = true;
    void loadNote(client.api, secureStorage, selfId, userId).then((answer) => {
      if (!alive) return;
      saved.current = answer.note;
      setSynced(answer.synced);
      setFailed(false);
      setValue({ key, text: answer.note });
    });
    return () => {
      alive = false;
    };
  }, [client, selfId, userId, key]);
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    if (!next || next.text.trim() === saved.current.trim()) return;
    try {
      saved.current = await saveNote(client.api, next.userId, next.text);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client]);
  // closing the profile saves what was typed last
  useEffect(() => () => void (pending.current ? flush() : undefined), [flush]);
  const write = (text: string) => {
    setValue({ key, text });
    if (!synced) {
      void writeLocalNote(secureStorage, key, text);
      return;
    }
    pending.current = { userId, text };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  };
  const text = value?.key === key ? value.text : "";
  return (
    <Section first={first} title={t`Note`}>
      <TextInput
        disableFullscreenUI
        ref={field}
        testID="profile-note"
        multiline
        maxLength={MAX_NOTE}
        value={text}
        editable={value?.key === key}
        onChangeText={write}
        accessibilityLabel={t`Note`}
        placeholder={t`Add a note`}
        placeholderTextColor={ink.muted}
        selectionColor={palette.accent}
        onFocus={() => {
          setFocused(true);
          reveal?.(field);
        }}
        onBlur={() => {
          setFocused(false);
          void flush();
        }}
        style={{
          minHeight: 64,
          paddingVertical: 8,
          paddingHorizontal: 12,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: focused ? (ink.themed ? ink.ink : palette.focus) : ink.line,
          backgroundColor: ink.chip,
          color: ink.ink,
          fontSize: 16,
          lineHeight: 22,
          textAlignVertical: "top",
          fontFamily: fontFamily(i18n.locale),
          ...inputDirStyle(text),
        }}
      />
      <AText variant="caption" color={failed ? palette.danger : ink.muted} accessibilityRole={failed ? "alert" : undefined}>
        {failed
          ? t`The note could not be saved. Try again in a moment.`
          : synced
            ? t`Only you can see this. It is kept with your account, on all your devices.`
            : t`Only you can see this. It stays on this device.`}
      </AText>
    </Section>
  );
}

/** "This account is private" in place of the profile (web ProfileSections PrivateNotice) */
function PrivateNotice() {
  const { t } = useLingui();
  const ink = useInk();
  return (
    <View testID="profile-private" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Icon name="lock-simple" size="lg" color={ink.ink2} />
      <View style={{ flex: 1, gap: 2 }}>
        <AText variant="label" weight="semibold" color={ink.ink}>
          {t`This account is private`}
        </AText>
        <AText variant="smallLoose" color={ink.ink2}>
          {t`Only their friends see more.`}
        </AText>
      </View>
    </View>
  );
}

/**
 * Everything below the name (web ProfileBody): the person's sections in
 * their order, then roles here, what you share, and (on the full profile)
 * your note. `card` draws it for the small card: no note, "Roles" alone.
 */
export function ProfileBody({
  user,
  member,
  profile,
  state,
  self,
  onLeave,
  onRetry,
  card,
}: {
  card?: boolean;
  user: User;
  member?: ServerMember;
  profile?: FullProfile;
  state: "loading" | "error" | "ready";
  self: boolean;
  onLeave: () => void;
  onRetry: () => void;
}) {
  const { t } = useLingui();
  const ink = useInk();
  const activities = useActivities(user);
  // proposal 0008: the teams they are in (people only; the server keeps to their privacy)
  const teams = useProfileTeams(user.id, !user.bot && state === "ready");
  // proposal 0006: trophies and tournaments played (the full profile, people only)
  const tournaments = useProfileTournaments(user.id, !card && !user.bot && state === "ready");
  if (state === "loading") return <ProfileSkeleton />;
  const sections = visibleSections(profile?.sections);
  const interests = interestsAt(sections);
  // the first drawn part has no line above it: track it while building
  const parts: { key: string; draw: (first: boolean) => React.ReactNode }[] = [];
  if (state === "error")
    parts.push({
      key: "error",
      draw: () => (
        <View testID="profile-load-error" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AText variant="smallLoose" color={ink.ink2} style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {t`Couldn't load this profile.`}
          </AText>
          <ProfileButton testID="profile-retry" label={t`Try again`} onPress={onRetry} />
        </View>
      ),
    });
  // a private account (or a profile kept to fewer people): the server sent
  // nothing of it, so say so instead of drawing empty parts; the note stays
  if (!self && profile?.private) {
    parts.push({ key: "private", draw: () => <PrivateNotice /> });
    if (!card) parts.push({ key: "note", draw: (first) => <Note userId={user.id} first={first} /> });
    return <View style={{ gap: 12 }}>{parts.map((p, i) => <View key={p.key}>{p.draw(i === 0)}</View>)}</View>;
  }
  // what they are doing right now, above everything else (web ProfileActivity)
  if (activities.length) parts.push({ key: "activity", draw: (first) => <ProfileActivity activities={activities} first={first} /> });
  // the person's sections in their order; Member since always goes last (web ProfileBody)
  for (const id of sections) {
    if (id === "about" && profile?.content) parts.push({ key: id, draw: (first) => <Bio content={profile.content} first={first} /> });
    else if (id === "links" && profile && safeProfileLinks(profile.links).length) parts.push({ key: id, draw: (first) => <Links links={profile.links} first={first} /> });
    else if (id === "creations" && profile?.creator) parts.push({ key: id, draw: (first) => <CommunityCreations user={user} banner={profile.bannerURL} first={first} onLeave={onLeave} /> });
    else if (id === "wearing" && profile?.creator) parts.push({ key: id, draw: (first) => <ProfileWearing user={user} banner={profile.bannerURL} first={first} onLeave={onLeave} /> });
    else if (id === interests && profile && (profile.games || profile.connections.length)) parts.push({ key: "interests", draw: (first) => <Interests profile={profile} first={first} /> });
  }
  if (tournaments) parts.push({ key: "tournaments", draw: (first) => <ProfileTournaments data={tournaments} first={first} /> });
  if (user.bot) parts.push({ key: "commands", draw: (first) => <BotCommands user={user} first={first} /> });
  if (member) parts.push({ key: "roles", draw: (first) => <Roles member={member} first={first} card={card} /> });
  if (teams) parts.push({ key: "teams", draw: (first) => <ProfileTeams data={teams} first={first} onLeave={onLeave} /> });
  if (!self) parts.push({ key: "mutual", draw: (first) => <Mutuals user={user} onLeave={onLeave} first={first} /> });
  // the facts about the account: what a bot is and who made it, then since when they are here
  if (user.bot) parts.push({ key: "bot", draw: (first) => <BotAbout user={user} first={first} /> });
  if (sections.includes("member_since")) parts.push({ key: "member_since", draw: (first) => <Joined user={user} member={member} first={first} /> });
  if (!self && !card) parts.push({ key: "note", draw: (first) => <Note userId={user.id} first={first} /> });
  return <View style={{ gap: 12 }}>{parts.map((p, i) => <View key={p.key}>{p.draw(i === 0)}</View>)}</View>;
}

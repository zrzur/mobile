import { useLingui } from "@lingui/react/macro";
import { memo, type ReactNode, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { AText } from "@/ui/kit";

import type { BuiltinCommand } from "../format/builtinCommands";
import { BuiltinMark, useBuiltinDetail } from "../Suggestions";

import { filterCommands } from "./logic";
import type { CommandsLoad } from "./store";
import { type ApplicationCommand, type CommandApplication, commandName, localized } from "./types";
import { radius } from "@/theme/tokens";

/** A bot's picture from the command list */
export function appAvatar(app: CommandApplication | undefined, base?: string) {
  const id = (app?.avatar as { _id?: string } | undefined)?._id;
  return id && base ? `${base.replace(/\/$/, "")}/avatars/${id}` : undefined;
}

/** Row and strip sizes (Discord's phone picker: 40 px pictures in 56 px rows, 36 px in the strip) */
const ROW_AVATAR = 40;
const STRIP_AVATAR = 36;

/**
 * The card above the message box while the text is `/` and a word (web:
 * CommandPicker; laid out as Discord's phone picker): with nothing typed
 * after `/`, the commands used most here come first ("Frequently used"),
 * then every command (the same name from two bots shows twice, each with
 * its bot), then the app's own (/shrug …). A strip of the bots' pictures
 * along the bottom shows one bot's commands only; the clock goes back to
 * all. A tap picks a command (the command bar opens over the box).
 */
export const CommandPicker = memo(function CommandPicker({
  load,
  query,
  mediaUrl,
  onPick,
  builtins = [],
  onPickBuiltin,
  frequent = [],
  nsfw,
  maxHeight = 300,
  avatarOf,
}: {
  load: CommandsLoad;
  query: string;
  /** The file server, for the bots' pictures */
  mediaUrl?: string;
  onPick: (command: ApplicationCommand) => void;
  /** the app's own commands matching the word, listed after the bots' (not under a bot's filter) */
  builtins?: BuiltinCommand[];
  onPickBuiltin?: (command: BuiltinCommand) => void;
  /** the commands this person used most here, most used first */
  frequent?: ApplicationCommand[];
  /** an NSFW channel also offers the bots' NSFW commands */
  nsfw?: boolean;
  /** about 45 % of the space above the keyboard; the list scrolls inside */
  maxHeight?: number;
  /** a bot's picture (its user's, with the default face) */
  avatarOf?: (app: CommandApplication | undefined) => string | undefined;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const builtinDetail = useBuiltinDetail();
  const [app, setApp] = useState<string>();
  const label = (c: ApplicationCommand) => commandName(c, i18n.locale);
  const usable = useMemo(() => (load.list?.commands ?? []).filter((c) => c.type === "ChatInput" && (nsfw || !c.nsfw)), [load.list, nsfw]);
  // bots that have at least one command here, in list order
  const apps = useMemo(() => {
    const ids = new Set(usable.map((c) => c.application_id));
    return (load.list?.applications ?? []).filter((a) => ids.has(a._id));
  }, [usable, load.list]);
  const list = useMemo(() => filterCommands(usable, query, label, app), [usable, query, app]); // eslint-disable-line react-hooks/exhaustive-deps
  const appOf = (id: string) => apps.find((a) => a._id === id);
  const picture = (a: CommandApplication | undefined) => avatarOf?.(a) ?? appAvatar(a, mediaUrl);
  const showFrequent = !app && !query && frequent.length > 0;
  // the strip earns its place with a second bot, or one bot beside the frequent list
  const showStrip = apps.length > 1 || (apps.length === 1 && frequent.length > 0);

  if (load.status === "none") return null;
  // nothing to offer: say so quietly only while loading or on failure
  if (load.status === "ready" && !usable.length) return null;

  const row = (c: ApplicationCommand, keyPrefix: string) => {
    const bot = appOf(c.application_id);
    return <CommandRow key={`${keyPrefix}${c._id}`} command={c} name={label(c)} description={localized(c.description ?? "", c.description_localizations, i18n.locale)} botName={bot?.display_name ?? bot?.username ?? ""} avatar={picture(bot)} onPress={() => onPick(c)} />;
  };

  return (
    <View
      testID="command-picker"
      accessibilityRole="list"
      accessibilityLabel={t`Commands`}
      style={{ maxHeight, borderRadius: radius.lg, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.popoverBorder, overflow: "hidden" }}
    >
      {load.status === "loading" ? (
        <AText variant="label" color={palette.muted} style={{ padding: 12 }}>
          {t`Loading the commands…`}
        </AText>
      ) : load.status === "error" ? (
        <Pressable accessibilityRole="button" onPress={load.retry} style={{ minHeight: 44, padding: 12, justifyContent: "center" }}>
          <AText variant="label" color={palette.muted}>
            {t`Couldn't load the commands.`}{" "}
            <AText variant="label" weight="semibold" color={palette.accentText}>
              {t`Try again`}
            </AText>
          </AText>
        </Pressable>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="always" bounces={false} showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingVertical: 4 }}>
            {showFrequent ? (
              <>
                <SectionTitle icon="clock" testID="command-frequent">
                  {t`Frequently used`}
                </SectionTitle>
                {frequent.map((c) => row(c, "frequent-"))}
              </>
            ) : null}
            <SectionTitle>{app ? (appOf(app)?.display_name ?? appOf(app)?.username ?? t`Commands`) : t`Commands`}</SectionTitle>
            {list.length === 0 && (app || !builtins.length) ? (
              <AText variant="label" color={palette.muted} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                {t`No commands match`}
              </AText>
            ) : (
              list.map((c) => row(c, ""))
            )}
            {/* the app's own commands, after the bots' (web entries: bots, then builtins) */}
            {!app
              ? builtins.map((command) => (
                  <Pressable
                    key={`builtin-${command.name}`}
                    testID={`command-builtin-${command.name}`}
                    accessibilityRole="button"
                    accessibilityLabel={`/${command.name}`}
                    accessibilityHint={builtinDetail(command)}
                    onPress={() => onPickBuiltin?.(command)}
                    style={({ pressed }) => rowStyle(pressed ? palette.navSelected : "transparent")}
                  >
                    <View style={{ width: ROW_AVATAR, alignItems: "center" }}>
                      <BuiltinMark command={command} />
                    </View>
                    <RowText name={command.name} description={builtinDetail(command)} />
                    <AText variant="caption" color={palette.muted}>
                      Zrzur
                    </AText>
                  </Pressable>
                ))
              : null}
          </ScrollView>
          {showStrip ? (
            // Discord: the apps along the bottom of the card, the clock first
            <ScrollView
              horizontal
              accessibilityRole="toolbar"
              accessibilityLabel={t`Filter commands by app`}
              keyboardShouldPersistTaps="always"
              showsHorizontalScrollIndicator={false}
              bounces={false}
              style={{ flexGrow: 0, flexShrink: 0, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}
              contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 4, gap: 4, alignItems: "center" }}
            >
              <StripButton label={frequent.length ? t`Frequently used` : t`All apps`} on={!app} onPress={() => setApp(undefined)} testID="command-app-frequent">
                <View style={{ width: STRIP_AVATAR, height: STRIP_AVATAR, borderRadius: radius.full, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="clock" size="lg" color={!app ? palette.fg : palette.iconMuted} />
                </View>
              </StripButton>
              {apps.map((a) => (
                <StripButton key={a._id} label={a.display_name ?? a.username} on={app === a._id} onPress={() => setApp(app === a._id ? undefined : a._id)} testID={`command-app-${a._id}`}>
                  <Avatar url={picture(a)} name={a.display_name ?? a.username} size={STRIP_AVATAR} />
                </StripButton>
              ))}
            </ScrollView>
          ) : null}
        </>
      )}
    </View>
  );
});

const rowStyle = (backgroundColor: string) => ({ minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, backgroundColor });

/** A section's small title; "Frequently used" carries the clock */
function SectionTitle({ icon, testID, children }: { icon?: "clock"; testID?: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>
      {icon ? <Icon name={icon} size="sm" color={palette.muted} /> : null}
      <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/** `/name` over its description; the slash a little apart from the name, as Discord draws it */
function RowText({ name, description }: { name: string; description?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <AText variant="bodyTight" weight="bold" color={palette.fg} numberOfLines={1} style={{ writingDirection: "ltr", textAlign: "left" }}>
        {`/ ${name}`}
      </AText>
      {description ? (
        <AText autoDir variant="small" color={palette.muted} numberOfLines={1}>
          {description}
        </AText>
      ) : null}
    </View>
  );
}

/** One bot command: its bot's picture, `/name` and description, the bot's name at the end */
const CommandRow = memo(function CommandRow({
  command,
  name,
  description,
  botName,
  avatar,
  onPress,
}: {
  command: ApplicationCommand;
  name: string;
  description: string;
  botName: string;
  avatar?: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={`command-${command.name}`}
      accessibilityRole="button"
      accessibilityLabel={`/${name}`}
      accessibilityHint={[description, botName].filter(Boolean).join(" · ") || undefined}
      onPress={onPress}
      style={({ pressed }) => rowStyle(pressed ? palette.navSelected : "transparent")}
    >
      <Avatar url={avatar} name={botName} size={ROW_AVATAR} />
      <RowText name={name} description={description} />
      {botName ? (
        <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} style={{ maxWidth: "32%", flexShrink: 0 }}>
          {botName}
        </AText>
      ) : null}
    </Pressable>
  );
});

/** One place on the strip: a 44 px tap box, lit when chosen */
function StripButton({ label, on, onPress, testID, children }: { label: string; on: boolean; onPress: () => void; testID?: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.card,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? palette.navSelected : pressed ? palette.navHover : "transparent",
      })}
    >
      {children}
    </Pressable>
  );
}

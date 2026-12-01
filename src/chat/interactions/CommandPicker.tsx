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
function appAvatar(app: CommandApplication | undefined, base?: string) {
  const id = (app?.avatar as { _id?: string } | undefined)?._id;
  return id && base ? `${base.replace(/\/$/, "")}/avatars/${id}` : undefined;
}

/**
 * The list above the message box while the text is `/` and a word (web:
 * CommandPicker): one box with the bots' commands (names starting with the
 * word first) and the app's own (/shrug …) after them; with several bots a
 * rail of their pictures at the start shows one bot's commands only, the
 * box titled with its name. A tap picks a command (its options open as a form).
 */
export const CommandPicker = memo(function CommandPicker({
  load,
  query,
  mediaUrl,
  onPick,
  builtins = [],
  onPickBuiltin,
}: {
  load: CommandsLoad;
  query: string;
  /** The file server, for the bots' pictures */
  mediaUrl?: string;
  onPick: (command: ApplicationCommand) => void;
  /** the app's own commands matching the word, listed after the bots' (not under a bot's filter) */
  builtins?: BuiltinCommand[];
  onPickBuiltin?: (command: BuiltinCommand) => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const builtinDetail = useBuiltinDetail();
  const [app, setApp] = useState<string>();
  const label = (c: ApplicationCommand) => commandName(c, i18n.locale);
  const apps = useMemo(() => load.list?.applications ?? [], [load.list]);
  const list = useMemo(() => (load.list ? filterCommands(load.list.commands, query, label, app) : []), [load.list, query, app]); // eslint-disable-line react-hooks/exhaustive-deps
  const appOf = (id: string) => apps.find((a) => a._id === id);

  if (load.status === "none") return null;
  // nothing to offer: say so quietly only while loading or on failure
  if (load.status === "ready" && !load.list?.commands.some((c) => c.type === "ChatInput")) return null;

  return (
    <View
      testID="command-picker"
      accessibilityRole="list"
      accessibilityLabel={t`Commands`}
      style={{ maxHeight: 300, borderRadius: radius.lg, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.popoverBorder, overflow: "hidden" }}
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
        <View style={{ flexDirection: "row", flexShrink: 1 }}>
          {apps.length > 1 ? (
            // web Rail: the bots' pictures down the start, All on top
            <ScrollView
              accessibilityRole="toolbar"
              accessibilityLabel={t`Filter commands by app`}
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              bounces={false}
              style={{ flexGrow: 0, borderEndWidth: 1, borderEndColor: palette.borderSubtle }}
              contentContainerStyle={{ padding: 6, gap: 4, alignItems: "center" }}
            >
              <RailButton label={t`All apps`} on={!app} onPress={() => setApp(undefined)} testID="command-app-all">
                <Icon name="squares-four" size="lg" color={!app ? palette.fg : palette.iconMuted} />
              </RailButton>
              {apps.map((a) => (
                <RailButton key={a._id} label={a.display_name ?? a.username} on={app === a._id} onPress={() => setApp(a._id)} testID={`command-app-${a._id}`}>
                  <Avatar url={appAvatar(a, mediaUrl)} name={a.display_name ?? a.username} size={28} />
                </RailButton>
              ))}
            </ScrollView>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="always" bounces={false} style={{ flex: 1 }}>
            <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 }} accessibilityRole="header">
              {app ? (appOf(app)?.display_name ?? appOf(app)?.username ?? t`Commands`) : t`Commands`}
            </AText>
            {list.length === 0 && (app || !builtins.length) ? (
              <AText variant="label" color={palette.muted} style={{ padding: 12 }}>
                {t`No commands match`}
              </AText>
            ) : (
              list.map((c) => {
                const bot = appOf(c.application_id);
                const botName = bot?.display_name ?? bot?.username ?? "";
                const description = localized(c.description ?? "", c.description_localizations, i18n.locale);
                return (
                  <Pressable
                    key={c._id}
                    testID={`command-${c.name}`}
                    accessibilityRole="button"
                    accessibilityLabel={`/${label(c)}`}
                    accessibilityHint={description || undefined}
                    onPress={() => onPick(c)}
                    style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 12, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? palette.navSelected : "transparent" })}
                  >
                    <Avatar url={appAvatar(bot, mediaUrl)} name={botName} size={28} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <AText variant="bodyTight" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1, writingDirection: "ltr" }}>
                          {`/${label(c)}`}
                        </AText>
                        <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                          {botName}
                        </AText>
                      </View>
                      {description ? (
                        <AText autoDir variant="small" color={palette.fg2} numberOfLines={1}>
                          {description}
                        </AText>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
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
                    style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 12, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? palette.navSelected : "transparent" })}
                  >
                    <BuiltinMark command={command} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <AText variant="bodyTight" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1, writingDirection: "ltr" }}>
                          {`/${command.name}`}
                        </AText>
                        <AText variant="caption" color={palette.muted} numberOfLines={1}>
                          Zrzur
                        </AText>
                      </View>
                      <AText autoDir variant="small" color={palette.fg2} numberOfLines={1}>
                        {builtinDetail(command)}
                      </AText>
                    </View>
                  </Pressable>
                ))
              : null}
          </ScrollView>
        </View>
      )}
    </View>
  );
});

/** One bot on the rail (web railButton: 36 px, 44 on a phone; lit when chosen) */
function RailButton({ label, on, onPress, testID, children }: { label: string; on: boolean; onPress: () => void; testID?: string; children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? palette.navSelected : pressed ? palette.navHover : "transparent",
      })}
    >
      {children}
    </Pressable>
  );
}

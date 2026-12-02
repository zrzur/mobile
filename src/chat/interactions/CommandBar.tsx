import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { Icon, type IconName } from "@/ui/Icon";
import { AText, haptics } from "@/ui/kit";

import { mentionChannel, mentionRole, mentionUser, rank } from "../autocomplete";

import { autocompleteLeaf, barState, type BoxEdit, chooseValue, collectTyped, commandStart, goToOption, spanOf, typedValue } from "./inlineCommand";
import { RE_CHANNEL_VALUE, RE_ROLE_VALUE, RE_USER_VALUE } from "./commandText";
import { type OptionResult, wrapOptions } from "./logic";
import { menuOptions } from "./SelectSheet";
import { AutocompleteTimeout, requestAutocomplete, runCommand } from "./store";
import { type ApplicationCommand, type CommandOption, localized, type OptionChoice, type OptionValue } from "./types";

type Item = { name: string; name_localizations?: Record<string, string> };

/** A value offered for the option the cursor is in */
type Suggestion = { key: string; label: string; detail?: string; insert: string; avatar?: string; icon?: IconName; colour?: string };

const NO_CHOICES: OptionChoice[] = [];

/** How many values are offered at once (a bot may list 25 choices) */
const LIMIT = 25;

/**
 * The bar over the message box while a command is filled in (web
 * CommandBar; drawn as Discord's phone bar): the bot's picture and
 * `/name`, then the options as chips (required ones, then "optional" and
 * the rest); the one the cursor is in is lit, filled ones are shaded, a
 * missing or wrong one turns red when Send is pressed. Under them, what the
 * current option (or the command) is for. Values are typed in the box as
 * `name:value`; above the bar, the values to pick from: the bot's choices,
 * its live suggestions (autocomplete), yes / no, or people, roles and
 * channels. Send runs the command (`runRef`).
 */
export function CommandBar({
  channel,
  command,
  avatar,
  botName,
  text,
  cursor,
  toWire,
  maxListHeight,
  onEdit,
  runRef,
  onDone,
  onCancel,
}: {
  channel: Channel;
  command: ApplicationCommand;
  avatar?: string;
  botName?: string;
  /** The box's text as shown (mentions as names) and its cursor */
  text: string;
  cursor: number;
  /** The shown text as sent (names back into mention codes) */
  toWire: (shown: string) => string;
  /** Room for the list of values above the bar */
  maxListHeight: number;
  /** Change the box: the text may hold mention codes, the box shows them as names */
  onEdit: (edit: BoxEdit) => void;
  /** Send runs this while the bar is shown */
  runRef: MutableRefObject<(() => void) | null>;
  /** The command went out */
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const label = useMemo(() => (o: Item) => localized(o.name, o.name_localizations, i18n.locale), [i18n.locale]);
  const describe = (o?: { description?: string; description_localizations?: Record<string, string> }) => (o?.description ? localized(o.description, o.description_localizations, i18n.locale) : "");

  const state = useMemo(() => barState(text, cursor, command, label), [text, cursor, command, label]);
  const { level, options, spans, current, here } = state;
  const required = options.filter((o) => o.required);
  const optional = options.filter((o) => !o.required);

  const [error, setError] = useState<string>();
  const [bad, setBad] = useState<string>();
  const [showMissing, setShowMissing] = useState(false);
  const [sending, setSending] = useState(false);
  // the bot's last answer: for which option and typed text, and what it said
  const [auto, setAuto] = useState<{ option?: string; typed?: string; state: "idle" | "empty" | "silent" | "failed"; choices: OptionChoice[] }>({ state: "idle", choices: [] });
  // suggestions are shown by name and sent as their value
  const autoValues = useRef(new Map<string, OptionValue>());

  // a new keystroke clears the last complaint (web: on text, setError(undefined))
  const [seenText, setSeenText] = useState(text);
  if (seenText !== text) {
    setSeenText(text);
    if (error) setError(undefined);
    if (bad) setBad(undefined);
  }

  const serverId = channel.serverId || undefined;
  const people = useMemo(() => menuOptions(client, { type: "UserSelect" }, serverId), [client, serverId]);
  const roles = useMemo(() => menuOptions(client, { type: "RoleSelect" }, serverId), [client, serverId]);
  const channelsFor = (o: CommandOption) => menuOptions(client, { type: "ChannelSelect", channel_types: o.channel_types }, serverId);

  /** Someone, a role or a channel found by the name typed (web byName) */
  const findId = (o: CommandOption, name: string) => {
    const lower = name.toLocaleLowerCase();
    const same = (list: { value: string; label: string; description?: string }[]) => list.find((x) => [x.label.replace(/^#/, ""), x.description].some((n) => n?.toLocaleLowerCase() === lower))?.value;
    if (o.type === "Channel") return same(channelsFor(o));
    return (o.type !== "Role" ? same(people) : undefined) ?? (o.type !== "User" ? same(roles) : undefined);
  };
  const resolve = (o: CommandOption, raw: string): OptionResult => typedValue(o, toWire(raw), { label, words: { yes: t`Yes`, no: t`No` }, autoValues: autoValues.current, findId });

  // ----- the values to pick for the option the cursor is in -----
  const typed = here?.value ?? "";
  const focusedAuto = current?.autocomplete ? current : undefined;
  // the last answer's choices stay up while a newer one is on its way (web)
  const autoChoices = focusedAuto && auto.option === focusedAuto.name ? auto.choices : NO_CHOICES;
  const autoState = !focusedAuto ? "idle" : auto.option === focusedAuto.name && auto.typed === typed ? auto.state : "loading";
  const suggestions = useMemo<Suggestion[]>(() => {
    if (!current || !here) return [];
    const sent = toWire(typed);
    // a mention picked already
    if (RE_USER_VALUE.test(sent) || RE_ROLE_VALUE.test(sent) || RE_CHANNEL_VALUE.test(sent)) return [];
    const q = typed.replace(/^[@#]/, "").toLocaleLowerCase();
    let list: Suggestion[] = [];
    if (current.choices?.length) {
      list = current.choices.map((c) => ({ key: String(c.value), label: label(c), insert: label(c) }));
    } else if (current.autocomplete) {
      // the bot filtered these already; once one is picked the list goes, so Send runs the command
      const shown = autoChoices.map((c) => ({ key: String(c.value), label: label(c), insert: label(c) }));
      return q && shown.some((s) => s.insert.toLocaleLowerCase() === typed.toLocaleLowerCase()) ? [] : shown.slice(0, 25);
    } else if (current.type === "Boolean") {
      list = [
        { key: "true", label: t`Yes`, insert: t`Yes` },
        { key: "false", label: t`No`, insert: t`No` },
      ];
    } else if (current.type === "Channel") {
      list = channelsFor(current).map((c) => ({ key: c.value, label: c.label, insert: mentionChannel(c.value), icon: "hash" as IconName }));
    } else if (current.type === "User" || current.type === "Mentionable") {
      list = people.map((p) => ({ key: p.value, label: p.label, detail: p.description, insert: mentionUser(p.value), avatar: p.avatar ?? "" }));
    }
    if (current.type === "Role" || current.type === "Mentionable") {
      list = list.concat(roles.map((r) => ({ key: r.value, label: `@${r.label}`, insert: mentionRole(r.value), icon: "at" as IconName, colour: r.colour && !r.colour.includes("gradient") ? r.colour : undefined })));
    }
    // a value that is already one of the choices is chosen
    if (q && list.some((s) => s.insert.toLocaleLowerCase() === typed.toLocaleLowerCase())) return [];
    return rank(list, q, (s) => [s.label.replace(/^[@#]/, ""), s.detail], LIMIT);
  }, [current, here, typed, autoChoices, people, roles, label, t, toWire]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- autocomplete: debounced, the newest request wins -----
  const latest = useRef({ options, spans, resolve, path: level.path });
  useEffect(() => {
    latest.current = { options, spans, resolve, path: level.path };
  });
  useEffect(() => {
    if (!focusedAuto) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const { options: all, spans: now, resolve: read, path } = latest.current;
      const leaf = autocompleteLeaf(all, now, label, read, focusedAuto, typed);
      requestAutocomplete(client, channel.id, command, wrapOptions(path, leaf), focusedAuto.name, controller.signal).then(
        (choices) => {
          if (controller.signal.aborted) return;
          for (const c of choices) autoValues.current.set(label(c), c.value);
          setAuto({ option: focusedAuto.name, typed, state: choices.length ? "idle" : "empty", choices });
        },
        (err) => {
          if (controller.signal.aborted) return;
          setAuto({ option: focusedAuto.name, typed, state: err instanceof AutocompleteTimeout ? "silent" : "failed", choices: [] });
        },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [focusedAuto, typed, client, channel.id, command, label]);

  // ----- editing the box -----
  const goTo = (o: CommandOption) => onEdit(goToOption(text, spanOf(spans, o, label), label(o)));
  const choose = (s: Suggestion) => {
    if (!here) return;
    haptics.selection();
    onEdit(chooseValue(text, state, label, here, s.insert));
  };
  const chooseSub = (sub: CommandOption) => {
    const start = commandStart(command, label, [...level.path.map(label), label(sub)]);
    onEdit({ text: start, cursor: start.length });
  };

  const problem = (o: CommandOption, kind: NonNullable<OptionResult["error"]>) => {
    const name = label(o);
    switch (kind) {
      case "missing":
        return t`Fill in "${name}".`;
      case "number":
        return t`"${name}" needs a number.`;
      case "choice":
        return t`Choose one of the listed values for "${name}".`;
      case "pick":
        return t`Choose "${name}" from the list.`;
      case "file":
        return t`Upload a file for "${name}".`;
    }
  };

  async function run() {
    if (sending) return;
    if (level.subs.length) {
      setError(t`Choose a sub-command first.`);
      haptics.error();
      return;
    }
    const result = collectTyped(options, spans, label, resolve);
    if (result.failed) {
      const { option, error: kind } = result.failed;
      setShowMissing(true);
      setBad(option.name);
      setError(problem(option, kind));
      haptics.error();
      goTo(option);
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await runCommand(client, channel.id, command, wrapOptions(level.path, result.options));
      setSending(false);
      onDone();
    } catch (err) {
      setSending(false);
      const type = (err as { type?: string } | null)?.type;
      // the server's own words for a value it refused (web describeError)
      setError(type === "FailedValidation" ? describeError(err) : t`The command could not be used.`);
      haptics.error();
    }
  }
  useEffect(() => {
    runRef.current = () => void run();
  });
  useEffect(
    () => () => {
      runRef.current = null;
    },
    [runRef],
  );

  const chip = (o: CommandOption) => {
    const name = label(o);
    const value = spanOf(spans, o, label)?.value;
    const active = current === o;
    const wrong = bad === o.name || (showMissing && !!o.required && !value);
    return (
      <Pressable
        key={o.name}
        testID={`command-option-${o.name}`}
        accessibilityRole="button"
        accessibilityLabel={value ? `${name}: ${value}` : name}
        accessibilityHint={describe(o) || undefined}
        accessibilityState={{ selected: active }}
        onPress={() => goTo(o)}
        hitSlop={{ top: 6, bottom: 6 }}
        style={({ pressed }) => ({
          minHeight: 32,
          paddingHorizontal: 12,
          borderRadius: radius.md,
          justifyContent: "center",
          borderWidth: 1,
          borderColor: active ? palette.accent : wrong ? palette.danger : value ? palette.tonal : palette.tonalBorder,
          backgroundColor: active ? (pressed ? palette.accentPressed : palette.accent) : value ? palette.tonal : pressed ? palette.navHover : "transparent",
        })}
      >
        <AText autoDir variant="labelTight" weight={active || value ? "semibold" : "medium"} color={active ? palette.onAccent : wrong ? palette.danger : value ? palette.fg : palette.fg2} numberOfLines={1}>
          {name}
        </AText>
      </Pressable>
    );
  };

  const card = { borderRadius: radius.lg, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.popoverBorder, overflow: "hidden" as const };
  const info = error ? error : sending ? t`Sending…` : describe(current) || describe(command);
  const autoLine =
    focusedAuto && !suggestions.length
      ? autoState === "loading"
        ? t`Asking the bot for suggestions…`
        : autoState === "empty"
          ? t`No suggestions match. You can still type a value.`
          : autoState === "silent"
            ? t`The bot did not answer. Type a value yourself.`
            : autoState === "failed"
              ? t`Couldn't get suggestions. Type a value yourself.`
              : undefined
      : undefined;

  return (
    <View style={{ gap: 8 }}>
      {level.subs.length ? (
        <View testID="command-subs" accessibilityRole="list" accessibilityLabel={t`Choose a sub-command`} style={[card, { maxHeight: maxListHeight }]}>
          <ScrollView keyboardShouldPersistTaps="always" bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
            <ListTitle>{t`Choose a sub-command`}</ListTitle>
            {level.subs.map((sub) => (
              <Pressable
                key={sub.name}
                testID={`command-sub-${sub.name}`}
                accessibilityRole="button"
                accessibilityLabel={label(sub)}
                accessibilityHint={describe(sub) || undefined}
                onPress={() => chooseSub(sub)}
                style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 16, paddingVertical: 6, justifyContent: "center", backgroundColor: pressed ? palette.navSelected : "transparent" })}
              >
                <AText autoDir variant="bodyTight" weight="semibold" color={palette.fg} numberOfLines={1}>
                  {label(sub)}
                </AText>
                {describe(sub) ? (
                  <AText autoDir variant="small" color={palette.muted} numberOfLines={1}>
                    {describe(sub)}
                  </AText>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : suggestions.length && current ? (
        <View testID="command-choices" accessibilityRole="list" accessibilityLabel={label(current)} style={[card, { maxHeight: maxListHeight }]}>
          <ScrollView keyboardShouldPersistTaps="always" bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
            <ListTitle>{label(current)}</ListTitle>
            {suggestions.map((s, i) => (
              <Pressable
                key={s.key}
                testID={`command-choice-${i}`}
                accessibilityRole="button"
                accessibilityLabel={s.label}
                accessibilityHint={s.detail}
                onPress={() => choose(s)}
                style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? palette.navSelected : "transparent" })}
              >
                {s.avatar !== undefined ? <Avatar url={s.avatar || undefined} name={s.label} size={24} /> : s.icon ? <Icon name={s.icon} size="lg" color={s.colour ?? palette.iconMuted} /> : null}
                <AText autoDir variant="bodyTight" weight="medium" color={s.colour ?? palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {s.label}
                </AText>
                {s.detail ? (
                  <AText autoDir variant="small" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {s.detail}
                  </AText>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : autoLine && current ? (
        <View testID="command-autocomplete" style={[card, { paddingHorizontal: 16, paddingVertical: 12 }]}>
          <AText variant="small" color={palette.muted} accessibilityLiveRegion="polite">
            {autoLine}
          </AText>
        </View>
      ) : null}

      <View testID="command-bar" accessibilityLabel={t`Command options`} style={card}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="always"
            showsHorizontalScrollIndicator={false}
            bounces={false}
            style={{ flex: 1 }}
            contentContainerStyle={{ alignItems: "center", gap: 8, paddingStart: 12, paddingEnd: 4, paddingVertical: 8 }}
          >
            <Avatar url={avatar} name={botName} size={28} />
            <AText variant="bodyTight" weight="bold" color={palette.fg} numberOfLines={1} style={{ writingDirection: "ltr" }}>
              {`/ ${[label(command), ...level.path.map(label)].join(" ")}`}
            </AText>
            {options.length ? <View style={{ width: 1, alignSelf: "stretch", marginVertical: 6, marginHorizontal: 2, backgroundColor: palette.borderSubtle }} /> : null}
            {required.map(chip)}
            {optional.length ? (
              <AText variant="caption" color={palette.muted} style={{ marginStart: required.length ? 4 : 0 }}>
                {t`optional`}
              </AText>
            ) : null}
            {optional.map(chip)}
          </ScrollView>
          <Pressable
            testID="command-bar-cancel"
            accessibilityRole="button"
            accessibilityLabel={t`Cancel`}
            onPress={onCancel}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="x" size="md" color={palette.iconMuted} />
          </Pressable>
        </View>
        {info ? (
          <AText
            testID="command-bar-info"
            autoDir
            variant="small"
            color={error ? palette.danger : palette.muted}
            numberOfLines={2}
            accessibilityLiveRegion="polite"
            accessibilityRole={error ? "alert" : undefined}
            style={{ paddingHorizontal: 12, paddingBottom: 10, marginTop: -2 }}
          >
            {info}
          </AText>
        ) : null}
      </View>
    </View>
  );
}

function ListTitle({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} accessibilityRole="header" style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
      {children}
    </AText>
  );
}

/**
 * Slash command options typed inline in the message box (web:
 * texteditor/commandText.ts, copied as is, and the CommandBar's `level`):
 * `/play game:Tic Tac Toe difficulty:hard`
 *
 * Each option starts with its name and a colon at the start of the text or
 * after white space, and its value runs to the next option. On the phone the
 * command bar above the box reads them (CommandBar.tsx); a command with a
 * file option opens its form with these filled in.
 */
import type { FieldValue } from "./logic";
import type { ApplicationCommand, CommandOption } from "./types";

export type OptionSpan = {
  /** Option name as typed */
  name: string;
  /** Start of `name:` */
  from: number;
  /** End of `name:` (just after the colon) */
  nameEnd: number;
  /** Start of the value (leading spaces skipped) */
  valueFrom: number;
  /** End of the value (trailing spaces skipped) */
  valueTo: number;
  /** Where this option's text ends: the next option, or the end of the text */
  end: number;
  /** Value without surrounding white space */
  value: string;
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Find the options in `text` after `prefix` (the end of `/command sub `)
 * @param text Whole message box text
 * @param prefix Where options may start
 * @param names Option names that may appear
 */
export function parseCommandOptions(text: string, prefix: number, names: string[]): OptionSpan[] {
  if (!names.length) return [];
  // longer names first, so `game` never shadows `game_mode`
  const alternatives = [...names]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|");
  const pattern = new RegExp(`(?<=^|\\s)(${alternatives}):`, "gu");

  const found: { name: string; from: number; nameEnd: number }[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(pattern)) {
    const from = match.index!;
    if (from < prefix) continue;
    // a name given twice: only the first counts, the rest is value text
    if (seen.has(match[1])) continue;
    seen.add(match[1]);
    found.push({ name: match[1], from, nameEnd: from + match[0].length });
  }

  return found.map((span, index) => {
    const end = found[index + 1]?.from ?? text.length;
    const raw = text.slice(span.nameEnd, end);
    const lead = raw.length - raw.trimStart().length;
    const value = raw.trim();
    return {
      ...span,
      end,
      value,
      valueFrom: span.nameEnd + lead,
      valueTo: span.nameEnd + lead + value.length,
    };
  });
}

/**
 * The option the cursor is in: from its name up to where the next one starts
 * @param spans Parsed options
 * @param cursor Cursor position
 */
export function spanAtCursor(spans: OptionSpan[], cursor: number): OptionSpan | undefined {
  return spans.find((span) => cursor > span.from && cursor <= span.end);
}

/** Mention forms the message box shows as pills */
export const RE_USER_VALUE = /^<@([0-9A-HJKMNP-TV-Z]{26})>$/;
export const RE_ROLE_VALUE = /^<%([0-9A-HJKMNP-TV-Z]{26})>$/;
export const RE_CHANNEL_VALUE = /^<#([0-9A-HJKMNP-TV-Z]{26})>$/;

const SUBCOMMAND_TYPES = ["SubCommand", "SubCommandGroup"];

/** What the command form starts with: the sub-command typed, and the option values */
export type CommandPrefill = { path: CommandOption[]; fields: Record<string, FieldValue> };

/**
 * A typed option value as the form holds it: a mention as the picked
 * person, role or channel, yes / no as the choice, a listed choice by its
 * name or value; anything else stays text and is checked on Run.
 */
export function fieldFromText(option: CommandOption, raw: string, label: (item: { name: string; name_localizations?: Record<string, string> }) => string, words: { yes: string; no: string }): FieldValue {
  const lower = raw.toLocaleLowerCase();
  if (option.choices?.length) {
    const choice = option.choices.find((c) => label(c).toLocaleLowerCase() === lower || String(c.value) === raw);
    return choice ? { value: choice.value, label: label(choice) } : { text: raw };
  }
  switch (option.type) {
    case "Boolean":
      if ([words.yes.toLocaleLowerCase(), "true", "yes"].includes(lower)) return { value: true };
      if ([words.no.toLocaleLowerCase(), "false", "no"].includes(lower)) return { value: false };
      return { text: raw };
    case "User":
    case "Role":
    case "Channel":
    case "Mentionable": {
      const id =
        (option.type === "User" || option.type === "Mentionable" ? RE_USER_VALUE.exec(raw)?.[1] : undefined) ??
        (option.type === "Role" || option.type === "Mentionable" ? RE_ROLE_VALUE.exec(raw)?.[1] : undefined) ??
        (option.type === "Channel" ? RE_CHANNEL_VALUE.exec(raw)?.[1] : undefined);
      return id ? { value: id } : { text: raw };
    }
    default:
      return { text: raw };
  }
}

/** Where a draft is in its command: the sub-commands typed, the options of that level, where they may start */
export type CommandLevel = {
  path: CommandOption[];
  /** The options to fill (none while a sub-command is still to be chosen) */
  options: CommandOption[];
  /** The sub-commands to choose from at this level */
  subs: CommandOption[];
  /** Where options may start: the end of `/command sub ` */
  prefix: number;
};

/**
 * The sub-command words after `/name` (web CommandBar `level`): each word
 * that names a sub-command of the level before goes into the path.
 */
export function commandLevel(
  text: string,
  command: ApplicationCommand,
  label: (item: { name: string; name_localizations?: Record<string, string> }) => string,
): CommandLevel {
  const typed = /^\/(\S+)/.exec(text)?.[1] ?? "";
  let options = command.options ?? [];
  const path: CommandOption[] = [];
  let end = typed.length + 1;
  const pattern = /\s+(\S+)/y;
  pattern.lastIndex = end;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const name = match[1];
    const sub = options.find((o) => SUBCOMMAND_TYPES.includes(o.type) && (label(o) === name || o.name === name));
    if (!sub) break;
    path.push(sub);
    options = sub.options ?? [];
    end = pattern.lastIndex;
  }
  const subs = options.filter((o) => SUBCOMMAND_TYPES.includes(o.type));
  return { path, options: subs.length ? [] : options, subs, prefix: end + 1 };
}

/**
 * The sub-command words after `/name` and the `option:value` pairs after
 * them (web CommandBar `level` + `parseCommandOptions`), for the form.
 * @param text The whole draft, starting with `/name`
 * @param command The command it names
 * @param label A name in the reader's language
 */
export function prefillCommand(
  text: string,
  command: ApplicationCommand,
  label: (item: { name: string; name_localizations?: Record<string, string> }) => string,
  words: { yes: string; no: string },
): CommandPrefill {
  const { path, options, subs, prefix } = commandLevel(text, command, label);
  if (subs.length) return { path, fields: {} };
  const byName = new Map<string, CommandOption>();
  for (const o of options) byName.set(o.name, o);
  // the reader's own name wins over the bot's when both are typed
  for (const o of options) byName.set(label(o), o);
  const fields: Record<string, FieldValue> = {};
  for (const span of parseCommandOptions(text, prefix, [...byName.keys()])) {
    const option = byName.get(span.name);
    if (!option || !span.value || fields[option.name]) continue;
    if (option.type === "Attachment") continue;
    fields[option.name] = fieldFromText(option, span.value, label, words);
  }
  return { path, fields };
}

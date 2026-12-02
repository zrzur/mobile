/**
 * The inline command bar's rules (web CommandPicker.tsx: `commandStart`, the
 * CommandBar's `goTo`, `fill`, `resolve`, `collect`) and the picker's
 * "Frequently used" ranking, kept pure so they can be tested. The options
 * are typed in the message box as `name:value` (commandText.ts reads them).
 */
import { type CommandLevel, commandLevel, fieldFromText, type OptionSpan, parseCommandOptions, spanAtCursor } from "./commandText";
import { type OptionResult, resolveOption } from "./logic";
import type { ApplicationCommand, CommandOption, DataOption, OptionValue } from "./types";

type Label = (item: { name: string; name_localizations?: Record<string, string> }) => string;

const SUBCOMMAND_TYPES = ["SubCommand", "SubCommandGroup"];
const PICK_TYPES = ["User", "Role", "Channel", "Mentionable"];

/** An edit of the box: the new text and where the cursor goes */
export type BoxEdit = { text: string; cursor: number };

/**
 * The text a picked command starts with, and its first required option
 * ready to fill (web commandStart): `/play game:`
 * @param path Sub-command names already chosen
 */
export function commandStart(command: ApplicationCommand, label: Label, path: string[] = []): string {
  let options = command.options ?? [];
  for (const name of path) options = options.find((o) => label(o) === name || o.name === name)?.options ?? [];
  const first = options.find((o) => o.required && !SUBCOMMAND_TYPES.includes(o.type));
  return `/${[label(command), ...path].join(" ")} ${first ? `${label(first)}:` : ""}`;
}

/** Whether the draft still names this command (`/name` alone or with a space after it) */
export function namesCommand(text: string, command: ApplicationCommand, label: Label): boolean {
  const word = /^\/(\S+)(?:\s|$)/.exec(text)?.[1];
  return !!word && (word === label(command) || word === command.name);
}

/** A command with a file option keeps the form sheet: a file can't be typed in the box */
export function needsForm(command: ApplicationCommand): boolean {
  const walk = (options: CommandOption[] | undefined): boolean => (options ?? []).some((o) => o.type === "Attachment" || walk(o.options));
  return walk(command.options);
}

/** What the bar shows for a draft: the level, its options (required first), where each is typed, the one at the cursor */
export type BarState = {
  level: CommandLevel;
  options: CommandOption[];
  spans: OptionSpan[];
  /** The option the cursor is in */
  current?: CommandOption;
  here?: OptionSpan;
};

export function barState(text: string, cursor: number, command: ApplicationCommand, label: Label): BarState {
  const level = commandLevel(text, command, label);
  const options = [...level.options.filter((o) => o.required), ...level.options.filter((o) => !o.required)];
  const spans = parseCommandOptions(text, level.prefix, options.map(label));
  const here = spanAtCursor(spans, cursor);
  const current = here ? options.find((o) => label(o) === here.name) : undefined;
  return { level, options, spans, current, here };
}

/** Where an option is typed, if it is */
export const spanOf = (spans: OptionSpan[], option: CommandOption, label: Label) => spans.find((s) => s.name === label(option));

/** The cursor into an option, or `name:` added at the end when it is not there yet (web goTo) */
export function goToOption(text: string, span: OptionSpan | undefined, name: string): BoxEdit {
  if (span) return { text, cursor: span.value ? span.valueTo : span.nameEnd };
  const gap = text.length && !/\s$/.test(text) ? " " : "";
  const next = `${text}${gap}${name}:`;
  return { text: next, cursor: next.length };
}

/** An option's value replaced, with a space after it (web fill) */
export function fillOption(text: string, span: OptionSpan, insert: string): BoxEdit {
  const from = span.value ? span.valueFrom : span.nameEnd;
  const to = span.value ? span.valueTo : span.nameEnd;
  const after = text.charAt(to);
  const gap = after && /\s/.test(after) ? "" : " ";
  // the cursor goes past the space, the one added or the one already there
  return { text: text.slice(0, from) + insert + gap + text.slice(to), cursor: from + insert.length + 1 };
}

/**
 * A suggestion picked for an option: its value written, then on to the next
 * required option that is still empty (Discord); with none left the cursor
 * stays after the value, ready to send.
 */
export function chooseValue(text: string, state: Pick<BarState, "level" | "options">, label: Label, span: OptionSpan, insert: string): BoxEdit {
  const filled = fillOption(text, span, insert);
  const spans = parseCommandOptions(filled.text, state.level.prefix, state.options.map(label));
  const next = state.options.find((o) => o.required && label(o) !== span.name && !spanOf(spans, o, label)?.value);
  return next ? goToOption(filled.text, spanOf(spans, next, label), label(next)) : filled;
}

/** What turns typed text into option values */
export type TypedContext = {
  label: Label;
  /** "Yes" / "No" in the reader's language */
  words: { yes: string; no: string };
  /** Autocomplete choices seen, by their shown name */
  autoValues?: ReadonlyMap<string, OptionValue>;
  /** A person, role or channel found by its name (web byName), for a name typed without picking */
  findId?: (option: CommandOption, name: string) => string | undefined;
};

/**
 * The value of one typed option, or why it is not valid (web resolve): a
 * suggestion the bot gave, a listed choice, yes / no, a mention or a name
 * for people, roles and channels, a number within its bounds, else text.
 * `raw` has mentions as their codes (`<@id>`), not the names the box shows.
 */
export function typedValue(option: CommandOption, raw: string, ctx: TypedContext): OptionResult {
  const text = raw.trim();
  if (!text) return option.required ? { error: "missing" } : {};
  if (option.autocomplete && ctx.autoValues?.has(text)) return { value: ctx.autoValues.get(text) };
  const field = fieldFromText(option, text, ctx.label, ctx.words);
  if (field.value === undefined && PICK_TYPES.includes(option.type)) {
    const id = ctx.findId?.(option, text.replace(/^[@#]/, ""));
    if (id) return { value: id };
  }
  return resolveOption(option, field);
}

/**
 * All typed option values, or the first option that is missing or invalid;
 * `lenient` skips those instead (web collect)
 * @param raw An option's typed text as sent (mentions as codes)
 */
export function collectTyped(
  options: CommandOption[],
  spans: OptionSpan[],
  label: Label,
  resolve: (option: CommandOption, raw: string) => OptionResult,
  lenient = false,
): { options: DataOption[]; failed?: { option: CommandOption; error: NonNullable<OptionResult["error"]> } } {
  const out: DataOption[] = [];
  for (const option of options) {
    const result = resolve(option, spanOf(spans, option, label)?.value ?? "");
    if (result.error) {
      if (lenient) continue;
      return { options: [], failed: { option, error: result.error } };
    }
    if (result.value !== undefined) out.push({ name: option.name, type: option.type, value: result.value });
  }
  return { options: out };
}

/**
 * The options sent with an autocomplete request (web CommandBar): the others
 * that hold a valid value, then the focused one with its typed text.
 */
export function autocompleteLeaf(
  options: CommandOption[],
  spans: OptionSpan[],
  label: Label,
  resolve: (option: CommandOption, raw: string) => OptionResult,
  focused: CommandOption,
  typed: string,
): DataOption[] {
  const leaf = collectTyped(options, spans, label, resolve, true).options.filter((o) => o.name !== focused.name);
  leaf.push({ name: focused.name, type: focused.type, value: typed });
  return leaf;
}

// ----- frequently used -----

/** How often and when a command was last used */
export type CommandUse = { count: number; at: number };
/** Uses per scope (a server, or a DM with a bot), then per command */
export type CommandUses = Record<string, Record<string, CommandUse>>;

/** Most commands remembered per scope, and most scopes */
export const USES_PER_SCOPE = 30;
export const USE_SCOPES = 100;

/** A command across re-registrations: its bot and name (the id changes when a bot registers again) */
export const commandUseKey = (command: Pick<ApplicationCommand, "application_id" | "name">) => `${command.application_id}/${command.name}`;

/** The scope of a commands key (`commandsKey`): the server for all its channels, or `dm:<bot>` */
export const usageScope = (commandsKey: string) => commandsKey.split("#")[0];

/** One more use of a command, the least used beyond the limits dropped */
export function withUse(uses: CommandUses, scope: string, command: Pick<ApplicationCommand, "application_id" | "name">, now: number): CommandUses {
  const key = commandUseKey(command);
  const entries = { ...uses[scope] };
  entries[key] = { count: (entries[key]?.count ?? 0) + 1, at: now };
  const kept = Object.entries(entries)
    .sort((a, b) => b[1].count - a[1].count || b[1].at - a[1].at)
    .slice(0, USES_PER_SCOPE);
  const next: CommandUses = { ...uses, [scope]: Object.fromEntries(kept) };
  const scopes = Object.keys(next);
  if (scopes.length <= USE_SCOPES) return next;
  const latest = (s: string) => Math.max(0, ...Object.values(next[s]).map((u) => u.at));
  for (const s of scopes.sort((a, b) => latest(a) - latest(b)).slice(0, scopes.length - USE_SCOPES)) delete next[s];
  return next;
}

/** The commands used most here, most used first (the latest first on a tie); gone commands are left out */
export function frequentCommands(entries: Record<string, CommandUse> | undefined, commands: ApplicationCommand[], limit = 5): ApplicationCommand[] {
  if (!entries) return [];
  const byKey = new Map(commands.map((c) => [commandUseKey(c), c]));
  return Object.entries(entries)
    .filter(([key, use]) => byKey.has(key) && use.count > 0)
    .sort((a, b) => b[1].count - a[1].count || b[1].at - a[1].at)
    .slice(0, limit)
    .map(([key]) => byKey.get(key)!);
}

/** Saved uses, well-formed only */
export function cleanUses(raw: unknown): CommandUses {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: CommandUses = {};
  for (const [scope, entries] of Object.entries(raw as Record<string, unknown>)) {
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) continue;
    const kept: Record<string, CommandUse> = {};
    for (const [key, use] of Object.entries(entries as Record<string, unknown>)) {
      const u = use as Partial<CommandUse> | null;
      if (u && typeof u.count === "number" && u.count > 0 && typeof u.at === "number") kept[key] = { count: Math.floor(u.count), at: u.at };
    }
    if (Object.keys(kept).length) out[scope] = kept;
  }
  return out;
}

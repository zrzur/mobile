import {
  autocompleteLeaf,
  barState,
  chooseValue,
  cleanUses,
  collectTyped,
  commandStart,
  commandUseKey,
  fillOption,
  frequentCommands,
  goToOption,
  namesCommand,
  needsForm,
  typedValue,
  USES_PER_SCOPE,
  usageScope,
  withUse,
} from "../inlineCommand";
import type { ApplicationCommand, CommandOption } from "../types";

const opt = (name: string, type: CommandOption["type"], patch: Partial<CommandOption> = {}): CommandOption => ({ name, type, description: "", ...patch });
const command = (name: string, options: CommandOption[] = [], app = "BOT"): ApplicationCommand => ({ _id: `${app}-${name}`, application_id: app, type: "ChatInput", name, version: "1", options });
const label = (o: { name: string; name_localizations?: Record<string, string> }) => o.name_localizations?.fr ?? o.name;
const words = { yes: "Oui", no: "Non" };
const USER = "01HZX5Q8J9K2M3N4P5R6S7T8V9";

const play = command("play", [opt("rounds", "Integer"), opt("game", "String", { required: true }), opt("rated", "Boolean"), opt("opponent", "User", { required: true })]);

describe("starting a command (web commandStart)", () => {
  it("writes the name and its first required option", () => {
    expect(commandStart(play, label)).toBe("/play game:");
    expect(commandStart(command("ping"), label)).toBe("/ping ");
  });

  it("follows a sub-command path", () => {
    const admin = command("admin", [opt("ban", "SubCommand", { options: [opt("who", "User", { required: true })] })]);
    expect(commandStart(admin, label)).toBe("/admin ");
    expect(commandStart(admin, label, ["ban"])).toBe("/admin ban who:");
  });

  it("uses the reader's names", () => {
    const fr = command("play", [opt("game", "String", { required: true, name_localizations: { fr: "jeu" } })]);
    expect(commandStart({ ...fr, name_localizations: { fr: "jouer" } }, label)).toBe("/jouer jeu:");
  });

  it("knows while the draft still names it", () => {
    expect(namesCommand("/play", play, label)).toBe(true);
    expect(namesCommand("/play game:x", play, label)).toBe(true);
    expect(namesCommand("/pla", play, label)).toBe(false);
    expect(namesCommand("/player x", play, label)).toBe(false);
    expect(namesCommand("play", play, label)).toBe(false);
  });

  it("keeps the form for a command with a file option, at any depth", () => {
    expect(needsForm(play)).toBe(false);
    expect(needsForm(command("up", [opt("file", "Attachment")]))).toBe(true);
    expect(needsForm(command("up", [opt("sub", "SubCommand", { options: [opt("file", "Attachment")] })]))).toBe(true);
  });
});

describe("the bar's view of the draft", () => {
  it("lists required options first and finds the one at the cursor", () => {
    const text = "/play game:chess rounds:3";
    const bar = barState(text, text.indexOf("che") + 1, play, label);
    expect(bar.options.map((o) => o.name)).toEqual(["game", "opponent", "rounds", "rated"]);
    expect(bar.current?.name).toBe("game");
    expect(barState(text, 2, play, label).current).toBeUndefined();
  });

  it("asks for a sub-command before options", () => {
    const admin = command("admin", [opt("ban", "SubCommand", { options: [opt("who", "User", { required: true })] })]);
    expect(barState("/admin ", 7, admin, label).level.subs.map((s) => s.name)).toEqual(["ban"]);
    const chosen = barState("/admin ban who:x", 16, admin, label);
    expect(chosen.level.path.map((s) => s.name)).toEqual(["ban"]);
    expect(chosen.current?.name).toBe("who");
  });

  it("moves into an option, or adds it at the end", () => {
    const text = "/play game:chess";
    const bar = barState(text, text.length, play, label);
    expect(goToOption(text, bar.spans[0], "game")).toEqual({ text, cursor: text.length });
    expect(goToOption(text, undefined, "rounds")).toEqual({ text: "/play game:chess rounds:", cursor: 24 });
    expect(goToOption("/play ", undefined, "game")).toEqual({ text: "/play game:", cursor: 11 });
  });

  it("replaces a value and steps past the space after it", () => {
    const text = "/play game:che rounds:3";
    const span = barState(text, 13, play, label).spans[0];
    expect(fillOption(text, span, "chess")).toEqual({ text: "/play game:chess rounds:3", cursor: 17 });
    const empty = barState("/play game:", 11, play, label).spans[0];
    expect(fillOption("/play game:", empty, "Go")).toEqual({ text: "/play game:Go ", cursor: 14 });
  });

  it("goes on to the next empty required option after a pick", () => {
    const bar = barState("/play game:", 11, play, label);
    expect(chooseValue("/play game:", bar, label, bar.here!, "Go")).toEqual({ text: "/play game:Go opponent:", cursor: 23 });
    // nothing required left: the cursor stays after the value
    const text = `/play opponent:<@${USER}> game:`;
    const done = barState(text, text.length, play, label);
    expect(chooseValue(text, done, label, done.here!, "Go")).toEqual({ text: `${text}Go `, cursor: text.length + 3 });
  });
});

describe("typed values (web resolve)", () => {
  const ctx = { label, words };
  it("reads numbers, yes / no, choices and mentions", () => {
    expect(typedValue(opt("n", "Integer"), "3", ctx)).toEqual({ value: 3 });
    expect(typedValue(opt("n", "Integer"), "3.5", ctx)).toEqual({ error: "number" });
    expect(typedValue(opt("n", "Number"), "2,5", ctx)).toEqual({ value: 2.5 });
    expect(typedValue(opt("n", "Integer", { max_value: 5 }), "6", ctx)).toEqual({ error: "number" });
    expect(typedValue(opt("b", "Boolean"), "oui", ctx)).toEqual({ value: true });
    expect(typedValue(opt("b", "Boolean"), "maybe", ctx)).toEqual({ error: "choice" });
    const size = opt("size", "String", { choices: [{ name: "Big", value: "L", name_localizations: { fr: "Grand" } }] });
    expect(typedValue(size, "grand", ctx)).toEqual({ value: "L" });
    expect(typedValue(size, "huge", ctx)).toEqual({ error: "choice" });
    expect(typedValue(opt("who", "User"), `<@${USER}>`, ctx)).toEqual({ value: USER });
    expect(typedValue(opt("text", "String"), "  hi there ", ctx)).toEqual({ value: "hi there" });
  });

  it("finds people, roles and channels by name when they were not picked", () => {
    const findId = (o: CommandOption, name: string) => (o.type === "User" && name === "ann" ? USER : undefined);
    expect(typedValue(opt("who", "User"), "@ann", { ...ctx, findId })).toEqual({ value: USER });
    expect(typedValue(opt("who", "User"), "@bob", { ...ctx, findId })).toEqual({ error: "pick" });
  });

  it("sends the value behind a bot's suggestion", () => {
    const autoValues = new Map([["Tic Tac Toe", "ttt"]]);
    expect(typedValue(opt("game", "String", { autocomplete: true }), "Tic Tac Toe", { ...ctx, autoValues })).toEqual({ value: "ttt" });
  });

  it("asks for a missing required option, skips an empty optional one", () => {
    expect(typedValue(opt("g", "String", { required: true }), " ", ctx)).toEqual({ error: "missing" });
    expect(typedValue(opt("g", "String"), "", ctx)).toEqual({});
  });

  it("collects every value, or names the first problem", () => {
    const resolve = (o: CommandOption, raw: string) => typedValue(o, raw, ctx);
    const ok = `/play game:chess opponent:<@${USER}> rounds:3`;
    const bar = barState(ok, 0, play, label);
    expect(collectTyped(bar.options, bar.spans, label, resolve)).toEqual({
      options: [
        { name: "game", type: "String", value: "chess" },
        { name: "opponent", type: "User", value: USER },
        { name: "rounds", type: "Integer", value: 3 },
      ],
    });
    const missing = barState("/play game:chess rounds:x", 0, play, label);
    const failed = collectTyped(missing.options, missing.spans, label, resolve);
    expect([failed.failed?.option.name, failed.failed?.error]).toEqual(["opponent", "missing"]);
    expect(collectTyped(missing.options, missing.spans, label, resolve, true).options).toEqual([{ name: "game", type: "String", value: "chess" }]);
    const leaf = autocompleteLeaf(missing.options, missing.spans, label, resolve, missing.options[0], "che");
    expect(leaf).toEqual([{ name: "game", type: "String", value: "che" }]);
  });
});

describe("frequently used", () => {
  const a = command("play");
  const b = command("stats");
  const other = command("play", [], "OTHER");

  it("counts per server and ranks most used first", () => {
    let uses = withUse({}, usageScope("S1#C1"), a, 1);
    uses = withUse(uses, usageScope("S1#C2"), b, 2);
    uses = withUse(uses, usageScope("S1#C1"), b, 3);
    uses = withUse(uses, "S2", a, 4);
    expect(uses.S1[commandUseKey(b)]).toEqual({ count: 2, at: 3 });
    expect(frequentCommands(uses.S1, [a, b, other]).map((c) => c._id)).toEqual([b._id, a._id]);
    expect(frequentCommands(uses.S2, [a, b])).toEqual([a]);
  });

  it("tells two bots' commands of the same name apart and leaves out gone ones", () => {
    const uses = withUse(withUse({}, "S", other, 1), "S", a, 2);
    expect(frequentCommands(uses.S, [a, other]).map((c) => c.application_id)).toEqual(["BOT", "OTHER"]);
    expect(frequentCommands(uses.S, [other])).toEqual([other]);
    expect(frequentCommands(undefined, [a])).toEqual([]);
  });

  it("keeps the list small", () => {
    let uses = {};
    for (let i = 0; i < USES_PER_SCOPE + 5; i++) uses = withUse(uses, "S", command(`c${i}`), i);
    expect(Object.keys((uses as Record<string, object>).S)).toHaveLength(USES_PER_SCOPE);
  });

  it("reads only well-formed saved uses", () => {
    expect(cleanUses({ S: { "B/x": { count: 2, at: 5 }, bad: { count: "2" }, zero: { count: 0, at: 1 } }, T: [], U: null })).toEqual({ S: { "B/x": { count: 2, at: 5 } } });
    expect(cleanUses("nope")).toEqual({});
  });
});

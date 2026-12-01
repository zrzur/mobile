import { fieldFromText, parseCommandOptions, prefillCommand, spanAtCursor } from "../commandText";
import type { ApplicationCommand, CommandOption } from "../types";

// the web's own cases (texteditor/commandText.test.ts), so both read a draft alike
const text = "/play game:Tic Tac Toe difficulty: opponent:<@01HZX5Q8J9K2M3N4P5R6S7T8V9>";
const prefix = "/play ".length;
const names = ["game", "difficulty", "opponent"];

describe("inline command options", () => {
  it("reads each option's value up to the next option", () => {
    const spans = parseCommandOptions(text, prefix, names);
    expect(spans.map((s) => [s.name, s.value])).toEqual([
      ["game", "Tic Tac Toe"],
      ["difficulty", ""],
      ["opponent", "<@01HZX5Q8J9K2M3N4P5R6S7T8V9>"],
    ]);
    expect(text.slice(spans[0].valueFrom, spans[0].valueTo)).toBe("Tic Tac Toe");
  });

  it("needs a space before a name and ignores the command itself", () => {
    expect(parseCommandOptions("/game game:x", 6, ["game"])).toHaveLength(1);
    expect(parseCommandOptions("/play endgame:x", 6, ["game"])).toHaveLength(0);
  });

  it("prefers the longer name and keeps a repeated name as value text", () => {
    const spans = parseCommandOptions("/p game_mode:a game:b game:c", 3, ["game", "game_mode"]);
    expect(spans.map((s) => [s.name, s.value])).toEqual([
      ["game_mode", "a"],
      ["game", "b game:c"],
    ]);
  });

  it("works with Arabic names", () => {
    const spans = parseCommandOptions("/العب اللعبة:إكس أو", "/العب ".length, ["اللعبة"]);
    expect(spans[0].value).toBe("إكس أو");
  });

  it("finds the option the cursor is in", () => {
    const spans = parseCommandOptions(text, prefix, names);
    expect(spanAtCursor(spans, text.indexOf("Tac"))?.name).toBe("game");
    expect(spanAtCursor(spans, text.indexOf("difficulty:") + 11)?.name).toBe("difficulty");
    expect(spanAtCursor(spans, 2)).toBeUndefined();
  });
});

const opt = (name: string, type: CommandOption["type"], patch: Partial<CommandOption> = {}): CommandOption => ({ name, type, description: "", ...patch });
const command = (options: CommandOption[]): ApplicationCommand => ({ _id: "C", application_id: "BOT", type: "ChatInput", name: "play", version: "1", options });
const label = (o: { name: string; name_localizations?: Record<string, string> }) => o.name_localizations?.fr ?? o.name;
const words = { yes: "Oui", no: "Non" };
const USER = "01HZX5Q8J9K2M3N4P5R6S7T8V9";

describe("a typed command fills its form", () => {
  it("reads the options typed after the name", () => {
    const c = command([opt("game", "String", { required: true }), opt("rounds", "Integer"), opt("rated", "Boolean"), opt("opponent", "User")]);
    expect(prefillCommand(`/play game:Tic Tac Toe rounds:3 rated:oui opponent:<@${USER}>`, c, label, words)).toEqual({
      path: [],
      fields: { game: { text: "Tic Tac Toe" }, rounds: { text: "3" }, rated: { value: true }, opponent: { value: USER } },
    });
  });

  it("follows the sub-command words, then reads that level's options", () => {
    const set = opt("set", "SubCommand", { options: [opt("value", "String")] });
    const c = command([opt("config", "SubCommandGroup", { options: [set] })]);
    const result = prefillCommand("/play config set value:dark mode", c, label, words);
    expect(result.path.map((o) => o.name)).toEqual(["config", "set"]);
    expect(result.fields).toEqual({ value: { text: "dark mode" } });
  });

  it("stops at a level that still asks for a sub-command", () => {
    const c = command([opt("config", "SubCommandGroup", { options: [opt("set", "SubCommand")] })]);
    expect(prefillCommand("/play config value:x", c, label, words)).toEqual({ path: [c.options![0]], fields: {} });
  });

  it("knows options by the reader's name too, and skips files and empty values", () => {
    const c = command([opt("game", "String", { name_localizations: { fr: "jeu" } }), opt("file", "Attachment"), opt("note", "String")]);
    expect(prefillCommand("/play jeu:échecs file:a.png note:", c, label, words).fields).toEqual({ game: { text: "échecs" } });
  });

  it("does not read options inside the command word", () => {
    const c = command([opt("play", "String")]);
    expect(prefillCommand("/play", c, label, words).fields).toEqual({});
  });

  it("turns a listed choice into its value and keeps other text as typed", () => {
    const o = opt("size", "String", { choices: [{ name: "Large", value: "l" }] });
    expect(fieldFromText(o, "large", label, words)).toEqual({ value: "l", label: "Large" });
    expect(fieldFromText(o, "huge", label, words)).toEqual({ text: "huge" });
    expect(fieldFromText(opt("rated", "Boolean"), "false", label, words)).toEqual({ value: false });
    expect(fieldFromText(opt("rated", "Boolean"), "maybe", label, words)).toEqual({ text: "maybe" });
    expect(fieldFromText(opt("where", "Channel"), `<#${USER}>`, label, words)).toEqual({ value: USER });
    expect(fieldFromText(opt("where", "Channel"), `<@${USER}>`, label, words)).toEqual({ text: `<@${USER}>` });
  });
});

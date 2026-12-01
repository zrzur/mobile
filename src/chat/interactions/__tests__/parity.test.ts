import {
  autocompleteOptions,
  cardBlocks,
  collectOptions,
  fileTypeAllowed,
  isCustomEmoji,
  isSquareButton,
  listSummary,
  type ModalComponent,
  modalFieldRequired,
  modalProblem,
  pickerTypes,
  startedCommand,
  usableCommands,
} from "../logic";
import type { ApplicationCommand, CommandOption } from "../types";

const cmd = (name: string, patch: Partial<ApplicationCommand> = {}): ApplicationCommand => ({ _id: `id-${name}-${patch.server_id ?? "g"}`, application_id: "BOT", type: "ChatInput", name, version: "1", ...patch });
const opt = (name: string, type: CommandOption["type"], patch: Partial<CommandOption> = {}): CommandOption => ({ name, type, description: "", ...patch });
const label = (c: ApplicationCommand) => c.name;

describe("typing a command", () => {
  it("chooses a command from `/name`, `/name ` and `/name opt:value`", () => {
    const list = [cmd("play"), cmd("open")];
    expect(startedCommand("/play", list, label)?.name).toBe("play");
    expect(startedCommand("/play ", list, label)?.name).toBe("play");
    expect(startedCommand("/play game:chess", list, label)?.name).toBe("play");
    expect(startedCommand("/player", list, label)).toBeUndefined();
    expect(startedCommand("play game:x", list, label)).toBeUndefined();
  });

  it("matches a bot's global and server copies as one command", () => {
    const list = usableCommands([cmd("play"), cmd("play", { server_id: "S" })], false);
    expect(list).toHaveLength(1);
    expect(startedCommand("/play x:1", list, label)?.server_id).toBe("S");
  });

  it("leaves NSFW commands out of other channels", () => {
    const list = [cmd("dark", { nsfw: true }), cmd("info", { type: "Message" })];
    expect(usableCommands(list, false)).toEqual([]);
    expect(usableCommands(list, true).map((c) => c.name)).toEqual(["dark"]);
  });
});

describe("autocomplete", () => {
  it("sends the focused option with its typed text and the other valid values", () => {
    const options = [opt("game", "String", { required: true, autocomplete: true }), opt("rounds", "Integer"), opt("mode", "String", { required: true })];
    const sent = autocompleteOptions(options, { game: { text: "ch" }, rounds: { text: "x" } }, options[0]);
    // the missing required `mode` and the invalid `rounds` are left out, not an error
    expect(sent).toEqual([{ name: "game", type: "String", value: "ch" }]);
    expect(autocompleteOptions(options, { rounds: { text: "3" } }, options[0])).toEqual([
      { name: "rounds", type: "Integer", value: 3 },
      { name: "game", type: "String", value: "" },
    ]);
  });

  it("collects leniently only when asked", () => {
    const options = [opt("a", "String", { required: true }), opt("b", "Integer")];
    expect(collectOptions(options, { b: { text: "no" } }).failed?.option.name).toBe("a");
    expect(collectOptions(options, { b: { text: "no" } }, true)).toEqual({ options: [] });
  });
});

describe("a bot's form", () => {
  const select = (min?: number) => ({ type: "StringSelect", custom_id: "s", options: [{ label: "A", value: "a" }], min_values: min }) as unknown as ModalComponent;

  it("lets an optional menu (min_values 0) stay empty", () => {
    expect(modalProblem([{ label: "S", component: select(0) }], { s: [] }, {})).toBeUndefined();
    expect(modalProblem([{ label: "S", component: select() }], { s: [] }, {})).toEqual({ kind: "choose", label: "S" });
  });

  it("marks the fields that must be filled in", () => {
    expect(modalFieldRequired(select())).toBe(true);
    expect(modalFieldRequired(select(0))).toBe(false);
    expect(modalFieldRequired({ type: "TextInput", custom_id: "t", style: "Short", required: false } as unknown as ModalComponent)).toBe(false);
    expect(modalFieldRequired({ type: "TextInput", custom_id: "t", style: "Short" } as unknown as ModalComponent)).toBe(true);
    expect(modalFieldRequired({ type: "Checkbox", custom_id: "c" } as unknown as ModalComponent)).toBe(false);
  });

  it("offers only the file types the form takes, and checks them as the server does", () => {
    expect(pickerTypes(undefined)).toEqual(["*/*"]);
    expect(pickerTypes(["image", ".pdf"])).toEqual(["image/*", "application/pdf"]);
    expect(pickerTypes([".xyz"])).toEqual(["*/*"]);
    expect(fileTypeAllowed(["image", ".pdf"], "Scan.PDF", "application/octet-stream")).toBe(true);
    expect(fileTypeAllowed(["image", ".pdf"], "photo.heic", "image/heic")).toBe(true);
    expect(fileTypeAllowed(["image", ".pdf"], "notes.txt", "text/plain")).toBe(false);
    expect(fileTypeAllowed([], "any.bin", undefined)).toBe(true);
  });
});

describe("message blocks", () => {
  it("does not draw a card inside a card", () => {
    expect(cardBlocks([{ type: "Text", content: "a" }, { type: "Container", components: [] }, { type: "Nope" }]).map((b) => b.type)).toEqual(["Text"]);
  });

  it("knows custom emoji ids and emoji-only buttons", () => {
    expect(isCustomEmoji("01HZX5Q8J9K2M3N4P5R6S7T8V9")).toBe(true);
    expect(isCustomEmoji("🎲")).toBe(false);
    expect(isSquareButton(undefined)).toBe(true);
    expect(isSquareButton(" ​")).toBe(true);
    expect(isSquareButton("Go")).toBe(false);
  });

  it("joins picked labels in the reader's list format", () => {
    expect(listSummary(["A", "B"], "en")).toBe("A, B");
    expect(listSummary([], "en")).toBe("");
  });
});

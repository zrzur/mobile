import { toDisplay, toWire } from "../mentionDisplay";

const U = "01M6XE37Y06843W5ZR54RFECDW";
const C = "01M8STHBW3BWXKNANW0DX4294C";
const R = "01M84TZ5JHPY8B7NT58F1VDH2Q";
const names = {
  user: (id: string) => (id === U ? "Maher" : undefined),
  channel: (id: string) => (id === C ? "general" : undefined),
  role: (id: string) => (id === R ? "Mods" : undefined),
};

describe("mentions in the message box", () => {
  it("shows names for codes and turns them back on send", () => {
    const found = new Map<string, string>();
    const shown = toDisplay(`hi <@${U}> see <#${C}> <%${R}>`, names, found);
    expect(shown).toBe("hi @Maher see #general @Mods");
    expect(toWire(`${shown}!`, found)).toBe(`hi <@${U}> see <#${C}> <%${R}>!`);
  });
  it("keeps a code it cannot name", () => {
    const found = new Map<string, string>();
    const other = "01M6XE37Y06843W5ZR54RFECDX";
    expect(toDisplay(`<@${other}>`, names, found)).toBe(`<@${other}>`);
  });
  it("only replaces a whole name", () => {
    const found = new Map([["@Ann", `<@${U}>`]]);
    expect(toWire("@Anna and @Ann.", found)).toBe(`@Anna and <@${U}>.`);
  });
  it("reads the older role form", () => {
    const found = new Map<string, string>();
    expect(toDisplay(`<@&${R}>`, names, found)).toBe("@Mods");
    expect(toWire("@Mods", found)).toBe(`<@&${R}>`);
  });
});

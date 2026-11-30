import { fitMessageMedia } from "../mediaSize";
import { authorInk, nameColourForLight, roleInk } from "../nameInk";

describe("roleInk (web legacy/roleInk.ts)", () => {
  it("keeps a plain colour and takes a gradient's first colour", () => {
    expect(roleInk("#ff0000")).toBe("#ff0000");
    expect(roleInk("linear-gradient(90deg, #12ab34, #fff)")).toBe("#12ab34");
    expect(roleInk("linear-gradient(90deg, rgb(1, 2, 3), #fff)")).toBe("rgb(1, 2, 3)");
    expect(roleInk(undefined)).toBeUndefined();
  });
});

describe("authorInk (web Username)", () => {
  it("puts the role colour before their own colour", () => {
    expect(authorInk("#ff0000", { name_colour: ["#00ff00"] }, "#fff", true).color).toBe("#ff0000");
    expect(authorInk(undefined, { name_colour: ["#00ff00"] }, "#fff", true).color).toBe("#00ff00");
    expect(authorInk(undefined, undefined, "#fff", true).color).toBe("#fff");
  });

  it("darkens their own colour on a light theme until it reads", () => {
    expect(authorInk(undefined, { name_colour: ["#ffff00"] }, "#000", false).color).toBe(nameColourForLight("#ffff00"));
    expect(nameColourForLight("#ffff00")).not.toBe("#ffff00");
  });

  it("draws an effect as a shadow in the role's ink", () => {
    const halo = authorInk("#ff0000", { name_effect: "halo" }, "#fff", true).effect;
    expect(halo?.textShadowColor).toBe("rgba(255,0,0,0.7)");
    expect(authorInk(undefined, { name_effect: "lifted", name_colour: ["#ffffff"] }, "#000", true).effect?.textShadowOffset).toEqual({ width: 0, height: 2 });
    // no colour of their own: the effect is drawn in the text colour (web currentColor)
    expect(authorInk(undefined, { name_effect: "halo" }, "#ffffff", true).effect?.textShadowColor).toBe("rgba(255,255,255,0.7)");
    expect(authorInk(undefined, { name_effect: "sheen" }, "#fff", true).effect).toBeUndefined();
  });

  it("draws a role-coloured edge from the role, never from their own second colour", () => {
    const edge = authorInk("#ff0000", { name_effect: "edge", name_colour: ["#00ff00", "#0000ff"] }, "#fff", true).effect;
    expect(edge?.textShadowColor).toBe("#660000");
    expect(authorInk(undefined, { name_effect: "edge", name_colour: ["#00ff00", "#0000ff"] }, "#fff", true).effect?.textShadowColor).toBe("#0000ff");
  });
});

describe("fitMessageMedia (web mediaSize.ts)", () => {
  it("fits the whole picture in 420 × 420 and the phone's width", () => {
    expect(fitMessageMedia(840, 420)).toEqual({ width: 420, height: 210 });
    expect(fitMessageMedia(420, 840)).toEqual({ width: 210, height: 420 });
    expect(fitMessageMedia(1000, 500, 300)).toEqual({ width: 300, height: 150 });
  });

  it("scales small pictures up and draws an unknown size 160 × 120", () => {
    expect(fitMessageMedia(80, 60)).toEqual({ width: 160, height: 120 });
    expect(fitMessageMedia(undefined, undefined)).toEqual({ width: 160, height: 120 });
  });
});

import { glassInk } from "../glass";

jest.mock("../parts", () => ({}));

describe("glass rows", () => {
  it("is a faint white glass on a dark colour", () => {
    const g = glassInk("#1d3b2a", "#ffffff", "#c8d6cc");
    expect(g.fill).toBe("rgba(255,255,255,0.09)");
    expect(g.text).toBe("#ffffff");
  });
  it("is a stronger glass on a light colour, with the profile's dark ink", () => {
    const g = glassInk("#f6e7a8", "#1a1a1a", "#4a4a4a");
    expect(g.fill).toBe("rgba(255,255,255,0.42)");
    expect(g.muted).toBe("#4a4a4a");
  });
});

import { ICON_FIXES } from "../iconFixes";
import { ICON_CUTS, ICONS, type IconName, type IconShape } from "../icons.generated";

const shapes = (name: IconName) => ICONS[name] as readonly IconShape[];

describe("the icons, as the web and the desktop app draw them", () => {
  it("has the solid call icons, filled without a line", () => {
    for (const name of ["call-answer", "call-camera", "call-end", "call-headphones", "call-lock", "call-lock-open", "call-mic", "call-share"] as const) {
      const solid = shapes(name).filter((s) => s.fill === "current");
      expect(solid.length).toBeGreaterThan(0);
      for (const s of solid) expect(s.stroke).toBe("none");
    }
  });

  it("keeps the drawings' own line widths", () => {
    expect(shapes("call-mic").some((s) => s.line === 2)).toBe(true);
  });

  it("cuts the slash out of the off icons and the arrow out of the screen", () => {
    expect(Object.keys(ICON_CUTS).sort()).toEqual(["call-camera-off", "call-headphones-off", "call-mic-off", "call-share"]);
    for (const name of Object.keys(ICON_CUTS) as IconName[]) expect(shapes(name).some((s) => s.cut)).toBe(true);
  });

  it("has bars for Insights and polls, and a house with a door", () => {
    expect(shapes("chart-bar")).toHaveLength(3);
    expect(shapes("poll")).toHaveLength(3);
    expect(shapes("house")).toHaveLength(2);
  });

  it("corrects only what a rule of ours forbids", () => {
    // no + d-pad, no icon in a circle; the rest is the shared table
    expect(Object.keys(ICON_FIXES).sort()).toEqual(["check-circle", "game-controller", "info", "minus-circle", "plus-circle", "question", "user-circle", "warning-circle", "x-circle"]);
  });
});

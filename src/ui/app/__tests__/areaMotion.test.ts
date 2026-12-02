import { defaultAreas } from "@/ui/kit/motionPresets";

import { screenMotion, withAreaMotion } from "../transitions";

describe("withAreaMotion", () => {
  const push = screenMotion("push", { reduce: false, wide: false, os: "ios" });

  it("keeps a page's own motion while the editor is not in effect", () => {
    expect(withAreaMotion(push, undefined, { wide: false, os: "ios" })).toBe(push);
  });

  it("keeps the tablet's cross-fade", () => {
    const fade = screenMotion("push", { reduce: false, wide: true, os: "ios" });
    expect(withAreaMotion(fade, defaultAreas().channels, { wide: true, os: "ios" })).toBe(fade);
  });

  it("takes the part's transition and keeps swipe-back", () => {
    const channels = defaultAreas().channels;
    const faded = { ...channels, enter: { ...channels.enter, style: "fade" as const, duration: 200 } };
    expect(withAreaMotion(push, faded, { wide: false, os: "ios" })).toEqual({ ...push, animation: "fade", animationDuration: 200 });
    expect(withAreaMotion(push, channels, { wide: false, os: "ios" }).gestureEnabled).toBe(true);
  });
});

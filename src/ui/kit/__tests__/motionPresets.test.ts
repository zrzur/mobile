import {
  AREA_DEFINITIONS,
  MAX_DURATION,
  MOTION_AREAS,
  ROUTE_AREAS,
  SHOWN,
  animationsActive,
  cleanAreas,
  controlsFor,
  decodeAreas,
  defaultAreas,
  encodeAreas,
  hiddenPose,
  patchArea,
  poseAt,
  resolveMotion,
  screenAnimation,
} from "../motionPresets";

describe("motion areas", () => {
  it("are the web's parts a phone has", () => {
    expect([...MOTION_AREAS]).toEqual(["servers", "channels", "settings", "popouts", "messages", "channelList", "modals", "backdrop", "panels"]);
  });

  it("offer no blur styles (no blur filter on views)", () => {
    for (const area of MOTION_AREAS) {
      expect(AREA_DEFINITIONS[area].styles).not.toContain("blur");
      expect(AREA_DEFINITIONS[area].styles).not.toContain("glide");
      expect(AREA_DEFINITIONS[area].styles).toContain(AREA_DEFINITIONS[area].defaults.enter.style);
    }
  });

  it("map real routes to their parts", () => {
    expect(ROUTE_AREAS["channel/[id]"]).toBe("channels");
    expect(ROUTE_AREAS["user-settings/[section]"]).toBe("settings");
    expect(ROUTE_AREAS["members/[serverId]"]).toBe("panels");
    expect(ROUTE_AREAS["server/[id]"]).toBe("servers");
  });
});

describe("cleaning saved settings", () => {
  it("falls back to the defaults", () => {
    expect(cleanAreas(undefined)).toEqual(defaultAreas());
  });

  it("clamps durations and drops styles a part cannot do", () => {
    const areas = cleanAreas({
      channels: { enabled: false, enter: { style: "pop", duration: 9000, easing: "bouncy", direction: "start" } },
      backdrop: { enter: { style: "blur", duration: -5 } },
    });
    expect(areas.channels.enabled).toBe(false);
    // pop is not a page transition; "start" is not a page direction
    expect(areas.channels.enter).toEqual({ style: "slide", duration: MAX_DURATION, easing: "bouncy", direction: "end" });
    expect(areas.backdrop.enter.style).toBe("fade");
    expect(areas.backdrop.enter.duration).toBe(0);
  });

  it("round-trips through the compact form and stays small", () => {
    let areas = defaultAreas();
    expect(encodeAreas(areas)).toBe("{}");
    for (const area of MOTION_AREAS) areas = patchArea(areas, area, { style: "fade", duration: 800, easing: "accelerate" });
    areas = { ...areas, messages: { ...areas.messages, enabled: false } };
    const raw = encodeAreas(areas);
    // the phone's key store keeps about 2 KB a value
    expect(raw.length).toBeLessThan(1200);
    expect(decodeAreas(raw)).toEqual(areas);
  });

  it("reads broken data as the defaults", () => {
    expect(decodeAreas(null)).toEqual(defaultAreas());
    expect(decodeAreas("not json")).toEqual(defaultAreas());
    expect(decodeAreas(JSON.stringify({ popouts: 5, messages: "x|y" })).messages).toEqual(defaultAreas().messages);
  });
});

describe("patchArea", () => {
  it("changes both phases, like the web's simple view", () => {
    const areas = patchArea(defaultAreas(), "messages", { style: "pop" });
    expect(areas.messages.enter.style).toBe("pop");
    expect(areas.messages.exit.style).toBe("pop");
    // other values of each phase stay
    expect(areas.messages.exit.duration).toBe(AREA_DEFINITIONS.messages.defaults.exit.duration);
  });
});

describe("resolving", () => {
  it("plays only with animations on, or automatic on a strong device", () => {
    expect(animationsActive("off", true)).toBe(false);
    expect(animationsActive("auto", false)).toBe(false);
    expect(animationsActive("auto", true)).toBe(true);
    expect(animationsActive("on", false)).toBe(true);
  });

  it("plays nothing for an off part, style none or 0 ms", () => {
    const d = defaultAreas().messages;
    expect(resolveMotion(d, "enter")).toEqual(d.enter);
    expect(resolveMotion({ ...d, enabled: false }, "enter")).toBeUndefined();
    expect(resolveMotion({ ...d, enter: { ...d.enter, style: "none" } }, "enter")).toBeUndefined();
    expect(resolveMotion({ ...d, enter: { ...d.enter, duration: 0 } }, "enter")).toBeUndefined();
  });
});

describe("poses", () => {
  it("are the web's hidden poses without blur", () => {
    expect(hiddenPose("slide", "up", false)).toMatchObject({ opacity: 0, translateY: 24 });
    expect(hiddenPose("slide", "start", false)).toMatchObject({ translateX: -24 });
    // start and end follow the reading direction
    expect(hiddenPose("slide", "start", true)).toMatchObject({ translateX: 24 });
    expect(hiddenPose("rise", "up", false)).toMatchObject({ opacity: 0, translateY: 8, scale: 0.98 });
    expect(hiddenPose("unfold", "up", false)).toMatchObject({ scaleY: 0.72 });
    expect(hiddenPose("none", "up", false)).toEqual(SHOWN);
  });

  it("move from hidden to shown, keeping opacity in range on an overshoot", () => {
    const hidden = hiddenPose("pop", "up", false);
    expect(poseAt(hidden, 0)).toEqual(hidden);
    expect(poseAt(hidden, 1)).toEqual(SHOWN);
    expect(poseAt(hidden, 0.5).scale).toBeCloseTo(0.91);
    expect(poseAt(hidden, 1.2).opacity).toBe(1);
  });
});

describe("pages", () => {
  const channels = defaultAreas().channels;
  const withStyle = (style: "fade" | "rise" | "slide" | "none", direction: "up" | "end" = "end") => ({ ...channels, enter: { ...channels.enter, style, direction, duration: 220 } });

  it("keep the platform push by default", () => {
    expect(screenAnimation(channels, "ios")).toEqual({ animation: "default" });
    expect(screenAnimation(channels, "android")).toEqual({ animation: "ios_from_right" });
  });

  it("map styles to native-stack transitions; only iOS takes the duration", () => {
    expect(screenAnimation(withStyle("fade"), "ios")).toEqual({ animation: "fade", animationDuration: 220 });
    expect(screenAnimation(withStyle("fade"), "android")).toEqual({ animation: "fade", animationDuration: undefined });
    expect(screenAnimation(withStyle("rise"), "ios")).toEqual({ animation: "fade_from_bottom", animationDuration: 220 });
    expect(screenAnimation(withStyle("slide", "up"), "ios")).toEqual({ animation: "slide_from_bottom", animationDuration: 220 });
    expect(screenAnimation(withStyle("none"), "ios")).toEqual({ animation: "none" });
    expect(screenAnimation({ ...channels, enabled: false }, "android")).toEqual({ animation: "none" });
  });

  it("show only the controls the platform honours", () => {
    expect(controlsFor("channels", { style: "slide", direction: "end" }, "ios")).toEqual({ direction: true, curve: false, duration: false });
    expect(controlsFor("channels", { style: "slide", direction: "up" }, "ios")).toEqual({ direction: true, curve: false, duration: true });
    expect(controlsFor("channels", { style: "fade", direction: "up" }, "android")).toEqual({ direction: false, curve: false, duration: false });
    expect(controlsFor("messages", { style: "slide", direction: "up" }, "android")).toEqual({ direction: true, curve: true, duration: true });
    expect(controlsFor("backdrop", { style: "fade", direction: "up" }, "ios")).toEqual({ direction: false, curve: true, duration: true });
    expect(controlsFor("modals", { style: "none", direction: "up" }, "ios")).toEqual({ direction: false, curve: false, duration: false });
  });
});

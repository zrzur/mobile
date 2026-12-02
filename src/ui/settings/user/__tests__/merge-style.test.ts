import { mergeStyle } from "../profile-logic";
import { sessionDevice, sessionIcon } from "../sessions-logic";
import { onProfile } from "../connections-logic";

describe("mergeStyle", () => {
  const full = { theme: ["#112233", "#445566"], name_colour: ["#111111", "#222222", "#333333"], name_effect: "halo", profile_frame: "c:1", decoration: "c:9", decoration_file: "f" };
  const saved = { theme: ["#112233", "#445566"], name_colour: ["#111111", "#222222"], decoration: "c:9" };

  it("keeps what the page does not edit, and an untouched spectrum", () => {
    expect(mergeStyle(full, saved, { ...saved, theme: ["#000000"] })).toEqual({ ...full, theme: ["#000000"] });
  });

  it("drops a removed part and the old design file of a changed decoration", () => {
    const out = mergeStyle(full, saved, { name_colour: saved.name_colour, decoration: "cat-ears" });
    expect(out.theme).toBeUndefined();
    expect(out.decoration).toBe("cat-ears");
    expect(out.decoration_file).toBeUndefined();
    expect(out.name_effect).toBe("halo");
  });

  it("sends a creator's design with its image, and takes both off together", () => {
    const worn = { ...saved, decoration_file: "f" };
    const picked = mergeStyle(full, worn, { ...worn, decoration: "c:42", decoration_file: "g", nameplate: "c:7", nameplate_file: "p" });
    expect(picked).toMatchObject({ decoration: "c:42", decoration_file: "g", nameplate: "c:7", nameplate_file: "p" });
    const off = mergeStyle(full, worn, { theme: saved.theme, name_colour: saved.name_colour });
    expect(off.decoration).toBeUndefined();
    expect(off.decoration_file).toBeUndefined();
  });
});

describe("sessions", () => {
  it("reads a web sign-in name and judges the icon by the OS", () => {
    expect(sessionDevice("Zrzur for Web (chrome on Mac OS)")).toEqual({ browser: "Chrome", os: "macOS" });
    expect(sessionIcon("Zrzur for Web (ios-webview on Mac OS)")).toBe("desktop");
    expect(sessionIcon("My phone")).toBe("desktop");
    expect(sessionDevice("My phone")).toBeUndefined();
  });
});

describe("onProfile", () => {
  it("waits for the consent in use on Twitch and GitHub", () => {
    expect(onProfile({ service: "github", shown: true, consent_current: false }, 0)).toBe(false);
    expect(onProfile({ service: "battlenet", shown: true, consent_current: false, expires_at: 10 }, 5)).toBe(true);
    expect(onProfile({ service: "battlenet", shown: true, expires_at: 10 }, 20)).toBe(false);
    expect(onProfile({ service: "steam", shown: true, consent_current: false }, 0)).toBe(true);
  });
});

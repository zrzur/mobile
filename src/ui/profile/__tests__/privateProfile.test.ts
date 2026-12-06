import { plainFacts, profileLocked } from "../logic";

describe("a private profile (web profileLocked, 26.4.0)", () => {
  it("is locked only for others, and only when the server says private", () => {
    expect(profileLocked(false, { private: true })).toBe(true);
    expect(profileLocked(true, { private: true })).toBe(false);
    expect(profileLocked(false, { private: false })).toBe(false);
    expect(profileLocked(false, undefined)).toBe(false);
  });

  it("keeps the picture, the name and the username, and nothing else", () => {
    const shown = plainFacts({
      name: "Lina",
      username: "lina",
      avatar: "https://cdn/avatar.png",
      presence: "Online",
      status: "🎮 Playing",
      statusCustom: "01EMOJI",
      badges: 5,
      pronouns: "she/her",
      theme: ["#000", "#fff"],
      font: "Inter",
      colours: ["#f00"],
      effect: "glow",
      profileEffect: "snow",
      profileEffectFile: "snow.webp",
      decoration: "crown",
      decorationFile: "crown.webp",
    });
    expect(shown).toEqual({ name: "Lina", username: "lina", avatar: "https://cdn/avatar.png", status: "", badges: 0 });
  });
});

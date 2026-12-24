import { readFileSync } from "fs";
import { join } from "path";

const LOCALES = ["ar", "de", "en", "es", "fr", "ru", "zh-Hans"];

describe("translation catalogues", () => {
  it.each(LOCALES)("%s: no translation holds several languages pasted as JSON", (locale) => {
    const po = readFileSync(join(__dirname, "..", "locales", locale, "messages.po"), "utf8");
    // a bad import once stored `es": "…", "fr": "…", …` as one msgstr (the feedback page showed it raw)
    const glued = po.split("\n").filter((line) => /^msgstr "(?:ar|de|en|es|fr|ru|zh-Hans)\\": \\"/.test(line));
    expect(glued).toEqual([]);
  });

  it("ru addresses the user as вы throughout (no ты, тебя, твой)", () => {
    const po = readFileSync(join(__dirname, "..", "locales", "ru", "messages.po"), "utf8");
    const informal = po
      .split("\n")
      .filter((line) => line.startsWith('msgstr "'))
      .filter((line) => /(^|[^а-яё])(ты|тебя|тебе|тобой|твой|твоя|твоё|твое|твои|твоих|твоим|твоего|твою|твоей)([^а-яё]|$)/i.test(line));
    expect(informal).toEqual([]);
  });
});

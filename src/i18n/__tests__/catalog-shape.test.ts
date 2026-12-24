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
});

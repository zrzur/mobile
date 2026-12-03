import { inSiteLanguage, siteFolder } from "../website";

describe("website links in the app's language", () => {
  it("names the site's folder for each app language", () => {
    expect(siteFolder("ar")).toBe("/ar");
    expect(siteFolder("zh-Hans")).toBe("/zh");
    expect(siteFolder("en")).toBe("");
    expect(siteFolder(undefined)).toBe("");
    expect(siteFolder("it")).toBe("");
  });

  it("puts a website page in the language's folder", () => {
    expect(inSiteLanguage("https://zrzur.com/legal/terms", "ar")).toBe("https://zrzur.com/ar/legal/terms");
    expect(inSiteLanguage("https://zrzur.com/legal/privacy#linked-accounts", "de")).toBe("https://zrzur.com/de/legal/privacy#linked-accounts");
    expect(inSiteLanguage("https://zrzur.com/guide", "zh-Hans")).toBe("https://zrzur.com/zh/guide");
    expect(inSiteLanguage("https://zrzur.com/", "fr")).toBe("https://zrzur.com/fr");
  });

  it("leaves English, other hosts and links that already name a language", () => {
    expect(inSiteLanguage("https://zrzur.com/legal/terms", "en")).toBe("https://zrzur.com/legal/terms");
    expect(inSiteLanguage("https://zrzur.com/ar/blog", "de")).toBe("https://zrzur.com/ar/blog");
    expect(inSiteLanguage("https://app.zrzur.com/translate", "ar")).toBe("https://app.zrzur.com/translate");
    expect(inSiteLanguage("https://github.com/zrzur/web", "ar")).toBe("https://github.com/zrzur/web");
    expect(inSiteLanguage("mailto:support@zrzur.com", "ar")).toBe("mailto:support@zrzur.com");
    expect(inSiteLanguage("not a link", "ar")).toBe("not a link");
  });
});

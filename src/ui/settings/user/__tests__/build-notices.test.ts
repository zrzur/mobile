import { readFileSync } from "fs";
import { join } from "path";

import { developerPortalUrl, resolveReleaseChannel, serverBuildOf, shortCommit, whatsNewUrl } from "../buildInfo";
import { NOTICE_TEXT, PACKAGE_LICENSES, noticeParagraphs } from "../thirdPartyNotices";

const root = join(__dirname, "../../../../..");

describe("build info (web buildInfo.ts, env.ts)", () => {
  it("counts an unset or beta channel as beta, anything else as stable", () => {
    expect(resolveReleaseChannel(undefined)).toBe("beta");
    expect(resolveReleaseChannel(" Beta ")).toBe("beta");
    expect(resolveReleaseChannel("stable")).toBe("stable");
    expect(resolveReleaseChannel("production")).toBe("stable");
  });

  it("shows a commit only when it is a real hash", () => {
    expect(shortCommit("ed2d00f1234abcd")).toBe("ed2d00f");
    expect(shortCommit("main")).toBe("");
    expect(shortCommit(undefined)).toBe("");
  });

  it("reads the server's version and links its source", () => {
    expect(serverBuildOf({ zrzur: "0.9.1", commit: "abcdef0123" })).toEqual({ version: "0.9.1", commit: "abcdef0123", sourceUrl: "https://github.com/zrzur/backend/tree/abcdef0123" });
    expect(serverBuildOf({ zrzur: "0.9.1", commit: "x" })?.sourceUrl).toBe("https://github.com/zrzur/backend");
    expect(serverBuildOf({})).toBeNull();
  });

  it("opens the blog in the app's language and the web's Developer Portal", () => {
    expect(whatsNewUrl("de-AT")).toBe("https://zrzur.com/de/blog");
    expect(whatsNewUrl("pl")).toBe("https://zrzur.com/blog");
    expect(developerPortalUrl("https://app.zrzur.com/")).toBe("https://app.zrzur.com/developers");
    expect(developerPortalUrl(undefined)).toBe("https://app.zrzur.com/developers");
    expect(developerPortalUrl("javascript:alert(1)")).toBe("https://app.zrzur.com/developers");
  });
});

describe("third-party notices", () => {
  it("is the NOTICE file word for word", () => {
    expect(NOTICE_TEXT).toBe(readFileSync(join(root, "NOTICE"), "utf8"));
  });

  it("lists every runtime dependency with the licence it ships with", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { dependencies: Record<string, string> };
    expect(PACKAGE_LICENSES.map((p) => p.name)).toEqual(Object.keys(pkg.dependencies).sort());
    for (const { name, license } of PACKAGE_LICENSES) {
      const own = JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")) as { license?: string | { type: string } };
      expect([name, typeof own.license === "object" ? own.license.type : own.license]).toEqual([name, license]);
    }
  });

  it("joins wrapped lines into paragraphs and keeps list items apart", () => {
    expect(noticeParagraphs("A\nb c\n\n- one\n  more\n- two")).toEqual(["A b c", "- one more\n- two"]);
  });
});

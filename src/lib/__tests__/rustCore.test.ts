/* eslint-disable @typescript-eslint/no-require-imports -- each test loads the module fresh after jest.doMock */
// The Rust core wrapper: the version line and the self-check, with the
// native module replaced (Jest has no turbo modules).

describe("rustCore with the core present", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock("zrzur-core", () => ({
      coreVersion: () => "zrzur-ffi 0.1.0 (ZrzurPhone/0.1.0)",
      markdownToPlainText: (s: string) => s.replace(/[*_]/g, ""),
      permissionValue: () => 8388608n,
      hasPermission: (value: bigint) => value === 8388608n,
      availableLocales: () => [{ code: "en", nativeName: "English", rtl: false }, { code: "ar", nativeName: "العربية", rtl: true }],
    }));
  });

  it("shows only the version number", () => {
    const { coreVersion } = require("../rustCore") as typeof import("../rustCore");
    expect(coreVersion()).toBe("0.1.0");
  });

  it("passes the self-check", () => {
    const { coreSelfCheck } = require("../rustCore") as typeof import("../rustCore");
    expect(coreSelfCheck()).toEqual([]);
  });
});

describe("rustCore without the core", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock("zrzur-core", () => {
      throw new Error("no native module");
    });
  });

  it("gives null and never throws", () => {
    const { coreSelfCheck, coreVersion, rustCore } = require("../rustCore") as typeof import("../rustCore");
    expect(rustCore()).toBeNull();
    expect(coreVersion()).toBeNull();
    expect(coreSelfCheck()).toBeNull();
  });
});

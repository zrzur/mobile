/**
 * The iOS screen-share config plugin (plugins/withScreenShareExtension.js):
 * its options, the plists it writes and the Xcode target it adds, run twice.
 */
import fs from "fs";
import os from "os";
import path from "path";

/* eslint-disable @typescript-eslint/no-require-imports */
const plugin = require("../../../plugins/withScreenShareExtension");
const xcode = require(require.resolve("xcode", { paths: [path.dirname(require.resolve("@expo/config-plugins"))] }));
/* eslint-enable @typescript-eslint/no-require-imports */

const FIXTURE = path.join(__dirname, "../../../plugins/__fixtures__/app.pbxproj");
const opts = plugin.resolveOptions("cc.zrzur.app", {});

type Section = Record<string, { isa?: string; name?: string; productType?: string; buildPhases?: { value: string; comment: string }[]; files?: { comment: string }[]; dependencies?: unknown[]; dstSubfolderSpec?: number; buildSettings?: Record<string, string> }>;

function load() {
  const project = xcode.project(FIXTURE);
  project.parseSync();
  return project;
}

const objects = (project: { hash: { project: { objects: Record<string, Section> } } }, isa: string) =>
  Object.entries(project.hash.project.objects[isa] ?? {}).filter(([key]) => !key.endsWith("_comment"));

describe("screen share plugin options", () => {
  it("derives the group and the extension's bundle id from the app", () => {
    expect(opts).toEqual({ appGroup: "group.cc.zrzur.app", extensionName: "ScreenShareExtension", extensionBundleId: "cc.zrzur.app.ScreenShareExtension" });
    expect(plugin.resolveOptions("a.b", { appGroup: "group.x", extensionName: "Share", bundleSuffix: "screen" })).toEqual({ appGroup: "group.x", extensionName: "Share", extensionBundleId: "a.b.screen" });
  });

  it("refuses a missing bundle id and a name Xcode cannot use", () => {
    expect(() => plugin.resolveOptions(undefined, {})).toThrow();
    expect(() => plugin.resolveOptions("a.b", { extensionName: "My Share" })).toThrow();
  });
});

describe("screen share plugin plists", () => {
  it("sets the app's RTC keys", () => {
    expect(plugin.applyInfoPlist({ CFBundleName: "Zrzur" }, opts)).toEqual({
      CFBundleName: "Zrzur",
      RTCAppGroupIdentifier: "group.cc.zrzur.app",
      RTCScreenSharingExtension: "cc.zrzur.app.ScreenShareExtension",
    });
  });

  it("adds the App Group once, next to the ones already there", () => {
    const once = plugin.applyEntitlements({ "com.apple.security.application-groups": ["group.other"] }, opts);
    const twice = plugin.applyEntitlements(once, opts);
    expect(twice["com.apple.security.application-groups"]).toEqual(["group.other", "group.cc.zrzur.app"]);
    expect(plugin.applyEntitlements({}, opts)["com.apple.security.application-groups"]).toEqual(["group.cc.zrzur.app"]);
  });

  it("writes the chosen group into the extension's plists", () => {
    expect(plugin.renderTemplate("<string>group.cc.zrzur.app</string>", { ...opts, appGroup: "group.x" })).toBe("<string>group.x</string>");
  });

  it("copies the extension's files into ios/", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "screen-share-"));
    try {
      const dest = plugin.copyExtensionFiles(root, opts);
      expect(fs.readdirSync(dest).sort()).toEqual(
        ["Atomic.swift", "DarwinNotificationCenter.swift", "Info.plist", "SampleHandler.swift", "SampleUploader.swift", "ScreenShareExtension.entitlements", "SocketConnection.swift"].sort(),
      );
      const info = fs.readFileSync(path.join(dest, "Info.plist"), "utf8");
      expect(info).toContain("com.apple.broadcast-services-upload");
      expect(info).toContain("$(PRODUCT_MODULE_NAME).SampleHandler");
      expect(info).toContain("RPBroadcastProcessModeSampleBuffer");
      expect(fs.readFileSync(path.join(dest, "ScreenShareExtension.entitlements"), "utf8")).toContain("<string>group.cc.zrzur.app</string>");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("screen share plugin Xcode target", () => {
  it("adds the extension target, embeds it in the app and changes nothing when run again", () => {
    const project = load();
    expect(plugin.addExtensionTarget(project, opts, { version: "26.3.3", buildNumber: "7" }).created).toBe(true);
    const first = project.writeSync();
    expect(plugin.addExtensionTarget(project, opts, { version: "26.3.3", buildNumber: "7" }).created).toBe(false);
    expect(project.writeSync()).toBe(first);

    const targets = objects(project, "PBXNativeTarget");
    expect(targets).toHaveLength(2);
    const ext = targets.find(([, t]) => t.name === '"ScreenShareExtension"')![1];
    expect(ext.productType).toBe('"com.apple.product-type.app-extension"');
    expect(ext.buildPhases!.map((p) => p.comment)).toEqual(["Sources", "Frameworks", "Resources"]);

    const app = targets.find(([, t]) => t.name === "App")![1];
    // embedded right after the app's resources, before its script phases
    expect(app.buildPhases!.map((p) => p.comment)).toEqual(["Sources", "Frameworks", "Resources", "Embed Foundation Extensions", "Bundle React Native code and images"]);
    expect(app.dependencies).toHaveLength(1);
    const embed = objects(project, "PBXCopyFilesBuildPhase");
    expect(embed).toHaveLength(1);
    expect(embed[0][1].dstSubfolderSpec).toBe(13);
    expect(embed[0][1].files!.map((f) => f.comment)).toEqual(["ScreenShareExtension.appex in Embed Foundation Extensions"]);

    const sources = objects(project, "PBXSourcesBuildPhase").find(([uuid]) => uuid === ext.buildPhases![0].value)![1];
    expect(sources.files!.map((f) => f.comment)).toEqual(
      ["SampleHandler.swift", "SampleUploader.swift", "SocketConnection.swift", "DarwinNotificationCenter.swift", "Atomic.swift"].map((f) => `${f} in Sources`),
    );
    const frameworks = objects(project, "PBXFrameworksBuildPhase").find(([uuid]) => uuid === ext.buildPhases![1].value)![1];
    expect(frameworks.files!.map((f) => f.comment)).toEqual(["ReplayKit.framework in Frameworks"]);

    const configs = objects(project, "XCBuildConfiguration").filter(([, c]) => c.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER === '"cc.zrzur.app.ScreenShareExtension"');
    expect(configs).toHaveLength(2);
    for (const [, config] of configs) {
      expect(config.buildSettings).toMatchObject({
        IPHONEOS_DEPLOYMENT_TARGET: "14.0",
        SWIFT_VERSION: "5.0",
        DEVELOPMENT_TEAM: '"ABCDE12345"',
        CODE_SIGN_ENTITLEMENTS: '"ScreenShareExtension/ScreenShareExtension.entitlements"',
        INFOPLIST_FILE: '"ScreenShareExtension/Info.plist"',
        MARKETING_VERSION: '"26.3.3"',
        CURRENT_PROJECT_VERSION: '"7"',
      });
    }
  });
});

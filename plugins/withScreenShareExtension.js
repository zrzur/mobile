/**
 * Screen sharing on iPhone and iPad: a ReplayKit Broadcast Upload Extension
 * next to the app (Continuous Native Generation, so nothing in ios/ by hand).
 *
 * @livekit/react-native-webrtc shares the screen on iOS through such an
 * extension: the app opens a Unix socket ("rtc_SSFD") in an App Group
 * container named by Info.plist RTCAppGroupIdentifier, and the system's
 * broadcast picker (preferred extension: Info.plist RTCScreenSharingExtension)
 * starts the extension, which sends the frames over that socket. The
 * extension's sources are Jitsi's sample (Apache-2.0), kept in
 * ios-extension/ScreenShareExtension/.
 *
 * What this plugin does:
 * - the app's Info.plist: RTCAppGroupIdentifier and RTCScreenSharingExtension
 * - the app's entitlements: the App Group
 * - ios/<extensionName>/: the extension's sources, Info.plist and entitlements
 * - the Xcode project: an app-extension target with those sources, linked to
 *   ReplayKit, embedded in the app (Embed Foundation Extensions) and built
 *   before it (target dependency). Running it again changes nothing.
 *
 * Options: { appGroup, extensionName, bundleSuffix }
 *   appGroup       default "group.<ios.bundleIdentifier>"
 *   extensionName  default "ScreenShareExtension" (target, folder, product)
 *   bundleSuffix   default extensionName: the extension's bundle id is
 *                  "<ios.bundleIdentifier>.<bundleSuffix>"
 */
/* global __dirname */
const fs = require("fs");
const path = require("path");
const { withDangerousMod, withEntitlementsPlist, withInfoPlist, withXcodeProject } = require("expo/config-plugins");

const SOURCE_DIR = path.join(__dirname, "..", "ios-extension", "ScreenShareExtension");
const SWIFT_FILES = ["SampleHandler.swift", "SampleUploader.swift", "SocketConnection.swift", "DarwinNotificationCenter.swift", "Atomic.swift"];
/** The group written in the templates, replaced by the chosen one */
const TEMPLATE_GROUP = "group.cc.zrzur.app";
const TEMPLATE_ENTITLEMENTS = "ScreenShareExtension.entitlements";
const APP_GROUPS_KEY = "com.apple.security.application-groups";
const DEPLOYMENT_TARGET = "14.0";
const EMBED_PHASE = "Embed Foundation Extensions";

/** The options with their defaults, from the app's bundle id */
function resolveOptions(bundleIdentifier, options = {}) {
  if (!bundleIdentifier) throw new Error("withScreenShareExtension: set expo.ios.bundleIdentifier");
  const extensionName = options.extensionName || "ScreenShareExtension";
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(extensionName)) throw new Error(`withScreenShareExtension: invalid extensionName "${extensionName}"`);
  const bundleSuffix = options.bundleSuffix || extensionName;
  return {
    appGroup: options.appGroup || `group.${bundleIdentifier}`,
    extensionName,
    extensionBundleId: `${bundleIdentifier}.${bundleSuffix}`,
  };
}

/** The list with the value once */
function withValue(list, value) {
  const items = Array.isArray(list) ? list : [];
  return items.includes(value) ? items : [...items, value];
}

/** The app's Info.plist keys LiveKit's WebRTC reads */
function applyInfoPlist(plist, opts) {
  plist.RTCAppGroupIdentifier = opts.appGroup;
  plist.RTCScreenSharingExtension = opts.extensionBundleId;
  return plist;
}

/** The app's entitlements: the App Group added once */
function applyEntitlements(entitlements, opts) {
  entitlements[APP_GROUPS_KEY] = withValue(entitlements[APP_GROUPS_KEY], opts.appGroup);
  return entitlements;
}

/** A template file's text for the chosen App Group */
function renderTemplate(text, opts) {
  return text.split(TEMPLATE_GROUP).join(opts.appGroup);
}

/** The extension target's build settings (Debug and Release) */
function extensionBuildSettings(opts, { debug, team, version, buildNumber }) {
  const q = (value) => JSON.stringify(String(value));
  const settings = {
    APPLICATION_EXTENSION_API_ONLY: "YES",
    CLANG_ENABLE_MODULES: "YES",
    CODE_SIGN_ENTITLEMENTS: q(`${opts.extensionName}/${opts.extensionName}.entitlements`),
    CODE_SIGN_STYLE: "Automatic",
    CURRENT_PROJECT_VERSION: q(buildNumber),
    GENERATE_INFOPLIST_FILE: "NO",
    INFOPLIST_FILE: q(`${opts.extensionName}/Info.plist`),
    IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
    LD_RUNPATH_SEARCH_PATHS: q("$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"),
    MARKETING_VERSION: q(version),
    PRODUCT_BUNDLE_IDENTIFIER: q(opts.extensionBundleId),
    PRODUCT_NAME: q("$(TARGET_NAME)"),
    SDKROOT: "iphoneos",
    SKIP_INSTALL: "YES",
    SWIFT_VERSION: "5.0",
    TARGETED_DEVICE_FAMILY: q("1,2"),
  };
  if (team) settings.DEVELOPMENT_TEAM = q(team);
  if (debug) {
    settings.DEBUG_INFORMATION_FORMAT = "dwarf";
    settings.SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG";
    settings.SWIFT_OPTIMIZATION_LEVEL = q("-Onone");
  } else {
    settings.DEBUG_INFORMATION_FORMAT = q("dwarf-with-dsym");
    settings.SWIFT_COMPILATION_MODE = "wholemodule";
    settings.SWIFT_OPTIMIZATION_LEVEL = q("-O");
  }
  return settings;
}

const unquote = (value) => (typeof value === "string" ? value.replace(/^"(.*)"$/, "$1") : value);
const isComment = (key) => key.endsWith("_comment");

/** [uuid, object] of a section's entries (comments left out) */
function entries(section) {
  return Object.entries(section || {}).filter(([key]) => !isComment(key));
}

function findTarget(project, test) {
  return entries(project.pbxNativeTargetSection()).find(([, target]) => test(target));
}

/** The app's own target */
function appTarget(project) {
  const found = findTarget(project, (target) => unquote(target.productType) === "com.apple.product-type.application");
  if (!found) throw new Error("withScreenShareExtension: no application target in the Xcode project");
  return { uuid: found[0], target: found[1] };
}

/** The extension's target, if the project has it already */
function extensionTarget(project, name) {
  const found = findTarget(project, (target) => unquote(target.name) === name);
  return found ? { uuid: found[0], target: found[1] } : undefined;
}

/** A build setting of the app target's configurations (the first one set) */
function appBuildSetting(project, target, key) {
  const lists = project.pbxXCConfigurationList();
  const list = lists[target.buildConfigurationList];
  const configs = project.pbxXCBuildConfigurationSection();
  for (const ref of list?.buildConfigurations ?? []) {
    const value = configs[ref.value]?.buildSettings?.[key];
    if (value !== undefined && value !== "") return unquote(value);
  }
  return undefined;
}

function ensureSection(project, isa) {
  const objects = project.hash.project.objects;
  if (!objects[isa]) objects[isa] = {};
  return objects[isa];
}

/** A new build phase of a target, put at `index` in its list (the end without one) */
function addPhase(project, targetUuid, isa, name, fields, index) {
  const uuid = project.generateUuid();
  const section = ensureSection(project, isa);
  section[uuid] = { isa, buildActionMask: 2147483647, files: [], runOnlyForDeploymentPostprocessing: 0, ...fields };
  section[`${uuid}_comment`] = name;
  const phases = project.pbxNativeTargetSection()[targetUuid].buildPhases;
  const entry = { value: uuid, comment: name };
  if (index === undefined || index < 0 || index > phases.length) phases.push(entry);
  else phases.splice(index, 0, entry);
  return section[uuid];
}

function addFileReference(project, fields, name) {
  const uuid = project.generateUuid();
  const section = project.pbxFileReferenceSection();
  section[uuid] = { isa: "PBXFileReference", ...fields };
  section[`${uuid}_comment`] = name;
  return uuid;
}

function addBuildFile(project, fileRef, name, phaseName, settings) {
  const uuid = project.generateUuid();
  const section = project.pbxBuildFileSection();
  section[uuid] = { isa: "PBXBuildFile", fileRef, fileRef_comment: name, ...(settings ? { settings } : {}) };
  section[`${uuid}_comment`] = `${name} in ${phaseName}`;
  return { value: uuid, comment: `${name} in ${phaseName}` };
}

const FILE_TYPES = { swift: "sourcecode.swift", plist: "text.plist.xml", entitlements: "text.plist.entitlements" };

/**
 * The extension target in the Xcode project (the `xcode` package's project).
 * Only adds what is missing; the build settings are written each time.
 */
function addExtensionTarget(project, opts, { version = "1.0", buildNumber = "1", team } = {}) {
  const app = appTarget(project);
  const appTeam = team || appBuildSetting(project, app.target, "DEVELOPMENT_TEAM");
  const name = opts.extensionName;
  const existing = extensionTarget(project, name);

  if (existing) {
    // already there: keep it, only bring its settings up to date
    const list = project.pbxXCConfigurationList()[existing.target.buildConfigurationList];
    const configs = project.pbxXCBuildConfigurationSection();
    for (const ref of list?.buildConfigurations ?? []) {
      const config = configs[ref.value];
      if (!config) continue;
      config.buildSettings = { ...config.buildSettings, ...extensionBuildSettings(opts, { debug: unquote(config.name) === "Debug", team: appTeam, version, buildNumber }) };
    }
    return { created: false, uuid: existing.uuid };
  }

  ensureSection(project, "PBXTargetDependency");
  ensureSection(project, "PBXContainerItemProxy");
  ensureSection(project, "PBXCopyFilesBuildPhase");

  const targetUuid = project.generateUuid();

  // build configurations
  const configurationList = project.addXCConfigurationList(
    ["Debug", "Release"].map((config) => ({
      name: config,
      isa: "XCBuildConfiguration",
      buildSettings: extensionBuildSettings(opts, { debug: config === "Debug", team: appTeam, version, buildNumber }),
    })),
    "Release",
    `Build configuration list for PBXNativeTarget "${name}"`,
  );

  // the product, in Products
  const productName = `${name}.appex`;
  const productRef = addFileReference(project, { explicitFileType: '"wrapper.app-extension"', includeInIndex: 0, path: JSON.stringify(productName), sourceTree: "BUILT_PRODUCTS_DIR" }, productName);
  const productsGroup = project.hash.project.objects.PBXProject[project.hash.project.rootObject].productRefGroup;
  project.hash.project.objects.PBXGroup[productsGroup].children.push({ value: productRef, comment: productName });

  // the files, in a group of their own
  const files = [...SWIFT_FILES, "Info.plist", `${name}.entitlements`];
  const refs = {};
  const groupUuid = project.generateUuid();
  const groups = project.hash.project.objects.PBXGroup;
  groups[groupUuid] = { isa: "PBXGroup", children: [], name: JSON.stringify(name), path: JSON.stringify(name), sourceTree: '"<group>"' };
  groups[`${groupUuid}_comment`] = name;
  for (const file of files) {
    const ext = file.split(".").pop();
    refs[file] = addFileReference(project, { lastKnownFileType: FILE_TYPES[ext], path: JSON.stringify(file), sourceTree: '"<group>"' }, file);
    groups[groupUuid].children.push({ value: refs[file], comment: file });
  }
  const mainGroup = project.hash.project.objects.PBXProject[project.hash.project.rootObject].mainGroup;
  groups[mainGroup].children.push({ value: groupUuid, comment: name });

  // the target
  const nativeTargets = project.pbxNativeTargetSection();
  nativeTargets[targetUuid] = {
    isa: "PBXNativeTarget",
    buildConfigurationList: configurationList.uuid,
    buildConfigurationList_comment: `Build configuration list for PBXNativeTarget "${name}"`,
    buildPhases: [],
    buildRules: [],
    dependencies: [],
    name: JSON.stringify(name),
    productName: JSON.stringify(name),
    productReference: productRef,
    productReference_comment: productName,
    productType: '"com.apple.product-type.app-extension"',
  };
  nativeTargets[`${targetUuid}_comment`] = name;
  project.addToPbxProjectSection({ uuid: targetUuid, pbxNativeTarget: { name } });

  // its phases: the Swift sources, ReplayKit, no resources
  const sources = addPhase(project, targetUuid, "PBXSourcesBuildPhase", "Sources");
  for (const file of SWIFT_FILES) sources.files.push(addBuildFile(project, refs[file], file, "Sources"));
  const frameworks = addPhase(project, targetUuid, "PBXFrameworksBuildPhase", "Frameworks");
  const replayKit = addFileReference(project, { lastKnownFileType: "wrapper.framework", name: "ReplayKit.framework", path: "System/Library/Frameworks/ReplayKit.framework", sourceTree: "SDKROOT" }, "ReplayKit.framework");
  frameworks.files.push(addBuildFile(project, replayKit, "ReplayKit.framework", "Frameworks"));
  const frameworksGroup = entries(groups).find(([, group]) => unquote(group.name) === "Frameworks");
  if (frameworksGroup) frameworksGroup[1].children.push({ value: replayKit, comment: "ReplayKit.framework" });
  addPhase(project, targetUuid, "PBXResourcesBuildPhase", "Resources");

  // the app embeds it: right after its Resources phase, before the script
  // phases (CocoaPods', the bundle), which avoids Xcode's build cycle
  const appPhases = app.target.buildPhases;
  const resourcesAt = appPhases.findIndex((phase) => phase.comment === "Resources");
  const embed = addPhase(project, app.uuid, "PBXCopyFilesBuildPhase", EMBED_PHASE, { dstPath: '""', dstSubfolderSpec: 13, name: JSON.stringify(EMBED_PHASE) }, resourcesAt >= 0 ? resourcesAt + 1 : undefined);
  embed.files.push(addBuildFile(project, productRef, productName, EMBED_PHASE, { ATTRIBUTES: ["RemoveHeadersOnCopy"] }));

  // and is built after it
  project.addTargetDependency(app.uuid, [targetUuid]);

  // target attributes (signing team for Xcode's automatic signing)
  const projectObject = project.hash.project.objects.PBXProject[project.hash.project.rootObject];
  projectObject.attributes = projectObject.attributes || {};
  projectObject.attributes.TargetAttributes = projectObject.attributes.TargetAttributes || {};
  projectObject.attributes.TargetAttributes[targetUuid] = { CreatedOnToolsVersion: "14.0", ...(appTeam ? { DevelopmentTeam: appTeam } : {}) };

  return { created: true, uuid: targetUuid };
}

/** ios/<extensionName>/: the sources as they are, the plists for the chosen group */
function copyExtensionFiles(iosRoot, opts) {
  const dest = path.join(iosRoot, opts.extensionName);
  fs.mkdirSync(dest, { recursive: true });
  for (const file of SWIFT_FILES) fs.copyFileSync(path.join(SOURCE_DIR, file), path.join(dest, file));
  fs.writeFileSync(path.join(dest, "Info.plist"), renderTemplate(fs.readFileSync(path.join(SOURCE_DIR, "Info.plist"), "utf8"), opts));
  fs.writeFileSync(path.join(dest, `${opts.extensionName}.entitlements`), renderTemplate(fs.readFileSync(path.join(SOURCE_DIR, TEMPLATE_ENTITLEMENTS), "utf8"), opts));
  return dest;
}

function withScreenShareExtension(config, options = {}) {
  const opts = resolveOptions(config.ios?.bundleIdentifier, options);

  config = withInfoPlist(config, (mod) => {
    applyInfoPlist(mod.modResults, opts);
    return mod;
  });

  config = withEntitlementsPlist(config, (mod) => {
    applyEntitlements(mod.modResults, opts);
    return mod;
  });

  config = withDangerousMod(config, [
    "ios",
    (mod) => {
      copyExtensionFiles(mod.modRequest.platformProjectRoot, opts);
      return mod;
    },
  ]);

  config = withXcodeProject(config, (mod) => {
    addExtensionTarget(mod.modResults, opts, {
      version: mod.version || "1.0",
      buildNumber: mod.ios?.buildNumber || "1",
      team: mod.ios?.appleTeamId,
    });
    return mod;
  });

  return config;
}

module.exports = withScreenShareExtension;
module.exports.resolveOptions = resolveOptions;
module.exports.applyInfoPlist = applyInfoPlist;
module.exports.applyEntitlements = applyEntitlements;
module.exports.renderTemplate = renderTemplate;
module.exports.extensionBuildSettings = extensionBuildSettings;
module.exports.addExtensionTarget = addExtensionTarget;
module.exports.copyExtensionFiles = copyExtensionFiles;

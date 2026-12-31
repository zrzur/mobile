/**
 * What "Third-party notices" shows (web: THIRD-PARTY-NOTICES.txt next to the
 * app). The NOTICE file at the root of the repository, word for word, and the
 * licence of every package the app ships. A test keeps both in step with
 * NOTICE and package.json.
 */

/** The NOTICE file, word for word */
export const NOTICE_TEXT = "Zrzur — phone app (Android and iOS)\n\nCopyright (C) 2026 Zrzur contributors\n\nWritten for Zrzur. Not based on the Stoat/Revolt phone app.\n\nParts are taken from the Zrzur web app (https://github.com/zrzur/web,\nAGPL-3.0): translation catalogs (same message ids), design data such as\nthe design pack ids and labels, default avatars and sounds, and some\nlogic and tests ported from it. The web app is based on Stoat Frontend\n(formerly Revolt), Copyright (C) 2025 Pawel Makles and contributors,\nAGPL-3.0. Zrzur is not affiliated with Stoat, stoat.chat or Revolt\nPlatforms Ltd.\n\nLicense: GNU Affero General Public License, version 3 only (AGPL-3.0-only); see LICENSE.\n\n\"Zrzur\", \"زرزور\" and the Zrzur logo are trademarks of the Zrzur project\nand are not covered by the source code license.\n\nStarted from the Expo \"default\" template (create-expo-app, SDK 58),\nMIT License, © 650 Industries, Inc. (Expo): see docs/LICENSE-expo-template.\n\nParts that come from Stoat Frontend (AGPL-3.0) through the web app:\nthe emoji shortcode table (src/ui/emoji/emojiMapping.json), some\ntranslation strings in src/i18n/locales, and small pieces of logic for\nserver order, server folders and notification levels\n(src/ui/server/syncedLogic.ts, src/ui/server/railReorder.ts,\nsrc/ui/server/RailDrag.tsx, src/notifications/levels.ts,\nsrc/ui/settings/overrides.ts, src/app/(app)/bot/[id].tsx).\n\niOS screen sharing (ios-extension/ScreenShareExtension/, built into the\napp's ReplayKit broadcast extension by plugins/withScreenShareExtension.js):\nSampleHandler.swift, SampleUploader.swift, SocketConnection.swift,\nDarwinNotificationCenter.swift and Atomic.swift come from the Jitsi Meet\nSDK samples (https://github.com/jitsi/jitsi-meet-sdk-samples, commit\n18c35f7625b38233579ff34f761f4c126ba7e03a, ios/swift-screensharing),\n© 8x8, Inc., Atlassian Inc. and contributors, Apache License 2.0: see\nios-extension/ScreenShareExtension/LICENSE. Changed for Zrzur:\nSampleHandler.swift reads the App Group from the extension's Info.plist.\n\nBundled assets:\n\n- Hugeicons icon shapes (src/ui/icons.generated.ts), MIT License,\n  © Hugeicons.\n\n- IBM Plex Sans and IBM Plex Sans Arabic (via @expo-google-fonts),\n  © IBM Corp., SIL Open Font License 1.1.\n- The Zrzur logo (version B, assets/logo/) is the project's own artwork.\n\nLoaded on demand, not bundled:\n\n- Twemoji 14.0.2 emoji graphics, © Twitter, Inc. and other contributors,\n  CC-BY 4.0 (https://creativecommons.org/licenses/by/4.0/), served from\n  app.zrzur.com when \"Twitter emoji\" is chosen; the list of their file\n  names (src/ui/emoji/twemojiKeys.json) comes from the web app.\n\n- Interface and code fonts other than the defaults, downloaded from\n  jsDelivr (cdn.jsdelivr.net) only when chosen in Appearance → Fonts\n  (src/theme/fontChoices.ts): Google Fonts faces from the\n  @expo-google-fonts packages, each under its own license (SIL Open Font\n  License 1.1 or Apache License 2.0; Ubuntu and Ubuntu Mono: Ubuntu Font\n  Licence 1.0), and OpenDyslexic from the open-dyslexic package, under the\n  Bitstream Vera Fonts license.\n\nEvery npm dependency keeps its own license; `npx license-checker` lists them.\n";

/** Every runtime dependency in package.json, A to Z, with its licence (SPDX) */
export const PACKAGE_LICENSES: readonly { name: string; license: string }[] = [
  { name: "@config-plugins/react-native-webrtc", license: "MIT" },
  { name: "@expo-google-fonts/ibm-plex-sans", license: "MIT AND OFL-1.1" },
  { name: "@expo-google-fonts/ibm-plex-sans-arabic", license: "MIT AND OFL-1.1" },
  { name: "@expo/ui", license: "MIT" },
  { name: "@formatjs/intl-displaynames", license: "MIT" },
  { name: "@formatjs/intl-getcanonicallocales", license: "MIT" },
  { name: "@formatjs/intl-listformat", license: "MIT" },
  { name: "@formatjs/intl-locale", license: "MIT" },
  { name: "@formatjs/intl-numberformat", license: "MIT" },
  { name: "@formatjs/intl-pluralrules", license: "MIT" },
  { name: "@formatjs/intl-relativetimeformat", license: "MIT" },
  { name: "@lingui/core", license: "MIT" },
  { name: "@lingui/react", license: "MIT" },
  { name: "@livekit/react-native", license: "Apache-2.0" },
  { name: "@livekit/react-native-expo-plugin", license: "Apache-2.0" },
  { name: "@livekit/react-native-webrtc", license: "MIT" },
  { name: "@react-native-community/datetimepicker", license: "MIT" },
  { name: "@react-native-masked-view/masked-view", license: "MIT" },
  { name: "@shopify/flash-list", license: "MIT" },
  { name: "@solid-primitives/map", license: "MIT" },
  { name: "@solid-primitives/set", license: "MIT" },
  { name: "@ubjs/core", license: "MPL-2.0" },
  { name: "@zrzur/sdk", license: "MIT" },
  { name: "expo", license: "MIT" },
  { name: "expo-asset", license: "MIT" },
  { name: "expo-audio", license: "MIT" },
  { name: "expo-camera", license: "MIT" },
  { name: "expo-clipboard", license: "MIT" },
  { name: "expo-constants", license: "MIT" },
  { name: "expo-crypto", license: "MIT" },
  { name: "expo-dev-client", license: "MIT" },
  { name: "expo-device", license: "MIT" },
  { name: "expo-document-picker", license: "MIT" },
  { name: "expo-file-system", license: "MIT" },
  { name: "expo-font", license: "MIT" },
  { name: "expo-glass-effect", license: "MIT" },
  { name: "expo-haptics", license: "MIT" },
  { name: "expo-iap", license: "MIT" },
  { name: "expo-image", license: "MIT" },
  { name: "expo-image-picker", license: "MIT" },
  { name: "expo-linking", license: "MIT" },
  { name: "expo-localization", license: "MIT" },
  { name: "expo-media-library", license: "MIT" },
  { name: "expo-network", license: "MIT" },
  { name: "expo-notifications", license: "MIT" },
  { name: "expo-router", license: "MIT" },
  { name: "expo-secure-store", license: "MIT" },
  { name: "expo-sharing", license: "MIT" },
  { name: "expo-splash-screen", license: "MIT" },
  { name: "expo-status-bar", license: "MIT" },
  { name: "expo-symbols", license: "MIT" },
  { name: "expo-system-ui", license: "MIT" },
  { name: "expo-task-manager", license: "MIT" },
  { name: "expo-updates", license: "MIT" },
  { name: "expo-video", license: "MIT" },
  { name: "expo-web-browser", license: "MIT" },
  { name: "livekit-client", license: "Apache-2.0" },
  { name: "nativewind", license: "MIT" },
  { name: "react", license: "MIT" },
  { name: "react-dom", license: "MIT" },
  { name: "react-native", license: "MIT" },
  { name: "react-native-css-interop", license: "MIT" },
  { name: "react-native-gesture-handler", license: "MIT" },
  { name: "react-native-qrcode-svg", license: "MIT" },
  { name: "react-native-reanimated", license: "MIT" },
  { name: "react-native-safe-area-context", license: "MIT" },
  { name: "react-native-screens", license: "MIT" },
  { name: "react-native-svg", license: "MIT" },
  { name: "react-native-web", license: "MIT" },
  { name: "react-native-webview", license: "MIT" },
  { name: "react-native-worklets", license: "MIT" },
  { name: "solid-js", license: "MIT" },
  { name: "sonner-native", license: "MIT" },
  { name: "tailwindcss", license: "MIT" },
  { name: "uniffi-bindgen-react-native", license: "MPL-2.0" },
  { name: "zrzur-core", license: "AGPL-3.0-only" },
];

/**
 * NOTICE as paragraphs for a phone screen: its lines are wrapped at 72
 * columns, so they are joined back; a list item ("- ") keeps its own line.
 */
export function noticeParagraphs(text: string = NOTICE_TEXT): string[] {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) =>
      p
        .replace(/\n(?!- )/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim(),
    );
}

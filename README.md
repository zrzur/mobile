<!-- zrzur-publication -->
<p align="center">
  <a href="https://zrzur.com"><img src="https://zrzur.com/brand/favicon.svg" alt="Zrzur" width="96"></a>
</p>

<h1 align="center">Zrzur Mobile</h1>

<p align="center">The Zrzur app for Android, iPhone and iPad, built with Expo and React Native.</p>

<p align="center">
  <a href="https://github.com/zrzur/mobile/releases/latest"><img src="https://img.shields.io/github/v/release/zrzur/mobile?label=release" alt="Latest release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/zrzur/mobile" alt="License: AGPL-3.0"></a>
  <a href="https://github.com/zrzur/mobile/actions/workflows/ci.yml"><img src="https://github.com/zrzur/mobile/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/zrzur/mobile/actions/workflows/build-android.yml"><img src="https://github.com/zrzur/mobile/actions/workflows/build-android.yml/badge.svg" alt="Android build"></a>
</p>

<p align="center">
  <a href="https://zrzur.com">Website</a> ·
  <a href="https://app.zrzur.com">Open the app</a> ·
  <a href="https://developers.zrzur.com">Developers</a> ·
  <a href="https://github.com/zrzur/mobile/releases">Every release</a> ·
  <a href="https://zrzur.cc/zrzur">Official server</a> ·
  <a href="https://github.com/zrzur/zrzur">Zrzur on GitHub</a>
</p>

## What is this

This repository is the phone app of [Zrzur](https://zrzur.com), an open-source chat platform for friends and communities. It is a native app built with [Expo](https://expo.dev) and React Native, with the same design as the phone layout of the [web app](https://github.com/zrzur/web). It talks to the [backend](https://github.com/zrzur/backend) at `https://api.zrzur.com` through [`@zrzur/sdk`](https://github.com/zrzur/sdk-js). The computer app is [native](https://github.com/zrzur/native).

## Features

- Android phones, iPhone and iPad, with a split view on iPad
- Servers, channels, direct messages, voice calls and screen sharing, matched to the web app
- Slash commands, bot buttons, menus and forms, as on the web
- Privacy settings, Discover, Designs and temporary voice rooms
- Calls that keep going in the background on Android
- Seven languages: English, Arabic (right to left), German, Spanish, French, Russian and Simplified Chinese

## Status

The app is in development and not in the stores yet. Android test builds (APK) are published on [GitHub Releases](https://github.com/zrzur/mobile/releases) from version tags. The Actions in this repository build:

- **Android:** an APK, signed with the release key when the repository has one, otherwise a clearly named test build signed with the debug key.
- **iOS:** an unsigned build for the iOS Simulator. A build that installs on a real iPhone or iPad needs the project's Apple Developer signing (or EAS with the project's Expo account). This is not set up yet.

Nothing is uploaded to Google Play or the App Store automatically.

## Getting started

Needs Git and Node.js 24.

```bash
git clone https://github.com/zrzur/mobile.git
cd mobile
npm ci
npm run i18n:compile
npx expo start
```

The app uses native modules that Expo Go does not include (calls, notifications, secure storage), so it runs in a development build:

```bash
npx expo run:android   # Android Studio and an emulator or a phone with USB debugging
npx expo run:ios       # macOS with Xcode and a simulator
```

`npx expo prebuild` generates the `android/` and `ios/` folders from `app.json` and its config plugins. They are not kept in Git; never edit them by hand.

### Against a local server

A development build can point at your own [backend](https://github.com/zrzur/backend) instead of `api.zrzur.com`. Release builds always use `api.zrzur.com`.

```bash
npm run start:local                                   # http://127.0.0.1:14702
ZRZUR_LOCAL_API=<computer address>:14702 npm run start:local   # from a phone on the same network
```

An Android emulator reaches the computer at `10.0.2.2`.

### Checks

```bash
npm run typecheck   # TypeScript (tsc --noEmit)
npm run lint        # ESLint (expo lint)
npm test            # Jest
npm run check       # all three
```

CI runs the same checks and confirms that the compiled translation catalogs match the `.po` files.

### Translations

[Lingui](https://lingui.dev) catalogs live in `src/i18n/locales/<language>/messages.po`. The message ids are the same as in the web app, so existing translations are reused.

```bash
npm run i18n:extract                       # update the .po files from the source
npm run i18n:reuse -- <web catalogs dir>   # copy translations that already exist in the web app
npm run i18n:compile                       # write messages.ts (needed before running)
```

Arabic is Modern Standard Arabic, and every screen is checked right to left.

## What is where

| Folder or file | What it is |
| --- | --- |
| [`src/`](./src) | The app: screens, chat, calls and translations |
| [`assets/`](./assets) | Pictures and the logo |
| [`modules/`](./modules) | Our own Android and iOS code for calls |
| [`ios-extension/`](./ios-extension) | Screen sharing on iPhone and iPad |
| [`plugins/`](./plugins) | Adds the screen sharing part to the iOS project |
| [`scripts/`](./scripts) | Icons, translations, local start and the check of published files |
| [`docs/`](./docs) | Rules for publishing, and the licence of the Expo template |
| [`.github/`](./.github) | Checks that run on GitHub, how to contribute, and how to report a security problem |
| [`app.json`](./app.json), [`eas.json`](./eas.json) | The app's name, permissions and build profiles |
| [`package.json`](./package.json), [`package-lock.json`](./package-lock.json) | The packages and their exact versions |
| [`babel.config.js`](./babel.config.js), [`metro.config.js`](./metro.config.js), [`tsconfig.json`](./tsconfig.json), [`lingui.config.ts`](./lingui.config.ts), [`eslint.config.js`](./eslint.config.js), [`jest.config.js`](./jest.config.js), [`jest.setup.js`](./jest.setup.js) | Settings of the build, translation and test tools |
| [`AGENTS.md`](./AGENTS.md) | Notes for AI assistants |
| [`PUBLIC_SOURCE_MANIFEST.json`](./PUBLIC_SOURCE_MANIFEST.json) | The list of reviewed files; `scripts/publication_guard.py` checks it |
| [`CHANGELOG.md`](./CHANGELOG.md) | What changed in every version |
| [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE) | The licence, and where the code comes from |

### Inside `src/`

| Folder | What is inside |
| --- | --- |
| `src/app/` | Screens (Expo Router): `(auth)` signed out, `(setup)` first steps, `(app)` signed in |
| `src/auth/` | Sign-in, two-factor, sign-up, email confirmation, session storage (keychain / encrypted preferences) |
| `src/sdk/` | The SDK's state and events as React state |
| `src/chat/`, `src/voice/` | Messages, composer, calls |
| `src/ui/` | Design-system components and the app's pages |
| `src/theme/` | Zrzur colours, type and spacing |
| `src/i18n/` | Languages and catalogs |

## Builds on GitHub Actions

| Workflow | When | Result |
| --- | --- | --- |
| `CI` | Push and pull request to `main` and `beta` | Type check, lint, tests, translation check |
| `Android build` | By hand, and on version tags | APK as a workflow artifact; on a version tag, signed with the release key and published as a GitHub Release |
| `iOS build` | By hand only | Unsigned simulator `.app` (zipped) as a workflow artifact |

Android release signing reads these repository secrets. Without them the APK is signed with the debug key and named `zrzur-mobile-android-TEST-debug-signed`:

| Secret | Content |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The upload keystore (`.jks`), base64-encoded |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

## Releases and changelog

- What changed: [CHANGELOG.md](./CHANGELOG.md). Android test builds and release notes: [GitHub Releases](https://github.com/zrzur/mobile/releases).
- Zrzur products share one version in the form **YY.M.N**: the year (`26` is 2026), the release line within that year, and the release in that line. For example `26.3.12`. Tags are `v` plus the version, such as `v26.3.12`.
- The app's version is in [`package.json`](./package.json) and [`app.json`](./app.json). The phone app publishes more often than the server, so its last number moves faster than the other repositories'.
- `main` is the released version; `beta` is what comes next.

## Contributing

Read [CONTRIBUTING.md](./.github/CONTRIBUTING.md) first. Open pull requests into `beta`, keep changes focused and keep the attribution. This project follows the [Code of Conduct](https://github.com/zrzur/.github/blob/main/CODE_OF_CONDUCT.md).

## Security

Do not open a public issue for a security problem. Follow [SECURITY.md](./.github/SECURITY.md).

## License

- Licence: GNU Affero General Public License v3.0, see [LICENSE](./LICENSE).
- Notices and bundled assets: [NOTICE](./NOTICE).
- "Zrzur" and the Zrzur logo are trademarks of the Zrzur project and are not covered by the source code licence.

Zrzur is not affiliated with Stoat, stoat.chat or Revolt Platforms Ltd. Please do not report Zrzur issues to the Stoat team.

## Links

- Website: https://zrzur.com
- Web app: https://app.zrzur.com
- Developers: https://developers.zrzur.com
- Official server: https://zrzur.cc/zrzur
- Other repositories: [backend](https://github.com/zrzur/backend) · [web](https://github.com/zrzur/web) · [native](https://github.com/zrzur/native) · [voice](https://github.com/zrzur/voice) · [sdk-js](https://github.com/zrzur/sdk-js) · [self-hosted](https://github.com/zrzur/self-hosted) · [website](https://github.com/zrzur/website)

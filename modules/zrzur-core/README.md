# zrzur-core (React Native turbo module)

Zrzur's shared Rust core (`crates/zrzur-ffi` in the native workspace) for the phone app, through
[uniffi-bindgen-react-native](https://github.com/jhugman/uniffi-bindgen-react-native) 0.31
(proposal 0046, phase 3). The app reaches it only through `src/lib/rustCore.ts`, which gives
`null` when a build has no core.

## What is committed

- `ubrn.config.yaml`, `package.json`, this file.
- The generated glue: `cpp/`, `android/` (Kotlin, CMake, Gradle), `src/` (TypeScript).
  Regenerate it after any change to the core's exported API.
- Never the built libraries (`*.so`, `*.a`, `jniLibs/`): see `.gitignore`.

## Build

Needs the Rust toolchain of the native workspace with the Android targets, `cargo-ndk`, and the
Android NDK (`ANDROID_NDK_HOME`). The Rust workspace path is `rust.directory` in
`ubrn.config.yaml` (relative to this folder); change it to where the native workspace is.

```sh
npm run ubrn:android:emulator   # x86_64 debug, quick, regenerates the glue
npm run ubrn:android            # arm64 + x86_64 release, regenerates the glue
```

Then build the app as usual (`expo prebuild`, Gradle).

On Windows with a long checkout path, Gradle's CMake (ninja 1.10) fails on path length: add
`version "3.31.6"` and a short `buildStagingDirectory` to the `cmake { }` block of
`android/build.gradle` locally. `ubrn … --and-generate` rewrites that file, so add it again after.

## Size (2026-12-16, arm64 release)

`libzrzur_ffi.so`: 20.2 MB stripped, about 7.7 MB compressed in the download.

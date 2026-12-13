/**
 * Android: the main activity may become a small floating window
 * (picture-in-picture), used while a shared screen is watched in a call
 * (modules/call-service setPictureInPicture, src/voice/pip.tsx). The window
 * resizes without the activity being recreated.
 */
const { withAndroidManifest } = require("expo/config-plugins");

const CHANGES = ["screenSize", "smallestScreenSize", "screenLayout", "orientation"];

module.exports = function withPictureInPicture(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    const main = app?.activity?.find((a) => a.$["android:name"] === ".MainActivity");
    if (main) {
      main.$["android:supportsPictureInPicture"] = "true";
      main.$["android:resizeableActivity"] = "true";
      const have = (main.$["android:configChanges"] ?? "").split("|").filter(Boolean);
      main.$["android:configChanges"] = [...new Set([...have, ...CHANGES])].join("|");
    }
    return mod;
  });
};

/**
 * The kit is the one place a control is drawn (owner, 2026-12-02: code is
 * written once and changed in one place). These checks fail when a screen
 * draws its own copy again; use the kit piece, or give it the missing prop.
 */
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

const ROOT = join(__dirname, "..", "..", "..", "..");
const SRC = join(ROOT, "src");

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "__tests__") sources(path, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

const files = sources(SRC).map((path) => ({ file: relative(ROOT, path).split("\\").join("/"), text: readFileSync(path, "utf8") }));
const outsideKit = files.filter((f) => !f.file.startsWith("src/ui/kit/"));

/** files (and lines) where `pattern` shows up, less the allowed files */
function offenders(pattern: RegExp, allowed: string[] = []) {
  return outsideKit
    .filter((f) => !allowed.includes(f.file))
    .flatMap((f) => f.text.split("\n").flatMap((line, i) => (pattern.test(line) ? [`${f.file}:${i + 1}`] : [])));
}

describe("one control, drawn in the kit", () => {
  it("asks with the app's own dialog, never the system alert", () => {
    // the permission prompts open the phone's Settings from the system alert
    expect(offenders(/Alert\.alert\(/, ["src/lib/permissions.ts"])).toEqual([]);
  });

  it("draws the tick of a tick box only in the kit Checkbox", () => {
    expect(offenders(/M2\.5 6\.2 5 8\.6l4\.5-5/)).toEqual([]);
    // a 20 px edged square is a hand-made CheckBox (a 20 px picture has no edge)
    expect(offenders(/width: 20, height: 20, borderRadius: radius\.(xs|sm), borderWidth/)).toEqual([]);
  });

  it("names no local component after a kit one", () => {
    const kitNames = "IconButton|Checkbox|CheckBox|RadioDot|Segmented|Tabs|Dialog|SelectField|EmptyState|NoteBox|ListRow|RowDivider|Divider|SheetHeader|ListHeading|Button|Loading";
    const allowed = [
      // thin wrappers that keep an old call shape
      "src/ui/settings/server/Webhooks.tsx", // Segmented (fit), SelectField (with a label above)
      "src/ui/settings/server/controls.tsx", // ListRow: the settings list's row over the kit ListRow
      "src/ui/settings/user/profile-parts.tsx", // Loading / LoadError over the kit's
      "src/ui/settings/user/Profile.tsx", // Tabs: this page's two tabs, over the kit Tabs
    ];
    expect(offenders(new RegExp(`^(export )?function (${kitNames})\\b`), allowed)).toEqual([]);
  });

  it("types into the kit's fields (TextField, SearchField) outside a few special boxes", () => {
    const special = [
      "src/ui/auth/parts.tsx", // TextField itself
      "src/ui/app/parts.tsx", // SearchField itself
      "src/ui/search/parts.tsx", // SheetField: a sheet's field with a counter
      "src/chat/Composer.tsx", // the message box
      "src/chat/rich/PollCreateSheet.tsx", // an answer inside a draggable row
      "src/ui/auth/BirthMonthField.tsx", // the year digits
      "src/ui/auth/FlowMfaStep.tsx", // the one-time code boxes
      "src/ui/search/MessageSearch.tsx", // the search bar with its filter tokens
      "src/ui/settings/server/OverviewExtras.tsx", // the invite address after "zrzur.cc/"
      "src/ui/lobby/LobbyScreen.tsx", // drawn in the server's own lobby colours
      "src/ui/profile/ProfileView.tsx", // drawn in the profile's own colours
      "src/ui/profile/ProfileSections.tsx", // the profile note, in the profile's colours
      "src/voice/ui/RoomControlsSheet.tsx", // the call's dark controls
      "src/voice/ui/StagePanel.tsx", // the stage topic, in place
    ];
    expect(offenders(/<TextInput\b/, special)).toEqual([]);
  });
});

import { useLingui } from "@lingui/react/macro";
import { reloadApp } from "@/i18n/i18n";
import { useState } from "react";

import { secureStorage } from "@/lib/secureStorage";
import { type FontChoice, DEFAULT_FONT, DEFAULT_MONO_FONT, INTERFACE_FONTS, MONO_FONTS } from "@/theme/fontChoices";
import { loadPreviews, previewFamily, setFontPrefs, useFontPrefs } from "@/theme/fontPrefs";
import { RowGroup } from "@/ui/app/parts";

import { SettingsSection } from "../parts";
import { PickerSheet, SelectField } from "../server/controls";
import { StackRow } from "./userParts";
import { readPrefs, SAVE_DATA_DEFAULTS, SAVE_DATA_KEY } from "./userPrefs";

/**
 * Appearance → Fonts (web AppearanceMenu "Fonts": Interface font, Code
 * font). The default is first and marked. The list shows each name in its
 * own font once its regular weight is in: opening it loads them, as the
 * web does, unless Save data is on. A chosen font is downloaded and swaps
 * in when it arrives (theme/fontPrefs).
 */
export function FontSettings() {
  const { t } = useLingui();
  const prefs = useFontPrefs();
  const [open, setOpen] = useState<"interface" | "mono" | null>(null);

  const label = (f: FontChoice) => (f.id === DEFAULT_MONO_FONT ? t`Your device's font` : f.label);
  const options = (list: FontChoice[], defaultId: string) =>
    list.map((f) => ({ value: f.id, label: label(f), family: previewFamily(f), hint: f.id === defaultId ? t`Default` : undefined }));
  const nameOf = (list: FontChoice[], id: string) => {
    const f = list.find((x) => x.id === id);
    return f ? label(f) : id;
  };

  const show = (which: "interface" | "mono") => {
    setOpen(which);
    // previews cost a download per font: none while saving data
    void secureStorage
      .get(SAVE_DATA_KEY)
      .catch(() => null)
      .then((raw) => {
        if (!readPrefs(raw, SAVE_DATA_DEFAULTS).enabled) loadPreviews(which === "interface" ? INTERFACE_FONTS : MONO_FONTS);
      });
  };

  return (
    <SettingsSection title={t`Fonts`}>
      <RowGroup>
        <StackRow first icon="text-t" title={t`Interface font`}>
          <SelectField label={t`Interface font`} value={nameOf(INTERFACE_FONTS, prefs.interface)} onPress={() => show("interface")} testID="interface-font" />
        </StackRow>
        <StackRow icon="code" title={t`Code font`}>
          <SelectField label={t`Code font`} value={nameOf(MONO_FONTS, prefs.mono)} onPress={() => show("mono")} testID="code-font" />
        </StackRow>
      </RowGroup>
      <PickerSheet
        visible={open === "interface"}
        title={t`Interface font`}
        options={options(INTERFACE_FONTS, DEFAULT_FONT)}
        value={prefs.interface}
        onPick={(id) => void setFontPrefs({ interface: id }).then(reloadApp)}
        onClose={() => setOpen(null)}
        testID="interface-font-sheet"
      />
      <PickerSheet
        visible={open === "mono"}
        title={t`Code font`}
        options={options(MONO_FONTS, DEFAULT_MONO_FONT)}
        value={prefs.mono}
        onPick={(id) => void setFontPrefs({ mono: id }).then(reloadApp)}
        onClose={() => setOpen(null)}
        testID="code-font-sheet"
      />
    </SettingsSection>
  );
}

import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { AText, SelectField } from "@/ui/kit";

import { EmojiMark } from "./EmojiMark";
import { listSummary } from "./logic";
import { type MenuOption, SelectSheet } from "./SelectSheet";

/**
 * A field's title and its small helper line (form layout shared by the
 * command and the bot's forms): `optional` adds "· optional", `required`
 * a ` *` (a bot's form, as on the web)
 */
export function FieldLabel({ label, description, optional, required }: { label: string; description?: string; optional?: boolean; required?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
        {label}
        {optional ? (
          <AText variant="smallLoose" color={palette.muted}>
            {` · ${t`optional`}`}
          </AText>
        ) : null}
        {required ? (
          <AText variant="smallLoose" color={palette.danger} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {" *"}
          </AText>
        ) : null}
      </AText>
      {description ? (
        <AText autoDir variant="caption" color={palette.muted}>
          {description}
        </AText>
      ) : null}
    </View>
  );
}

/** A field that opens a list in a sheet (people, roles, channels, a bot's options) */
export function PickField({
  label,
  options,
  values,
  min = 1,
  max = 1,
  placeholder,
  onChange,
  testID,
  invalid,
}: {
  label: string;
  options: MenuOption[];
  values: string[];
  min?: number;
  max?: number;
  placeholder?: string;
  onChange: (values: string[]) => void;
  testID?: string;
  invalid?: boolean;
}) {
  const { t, i18n } = useLingui();
  const [open, setOpen] = useState(false);
  const picked = options.filter((o) => values.includes(o.value));
  const shown = picked.map((o) => o.label);
  const summary = listSummary(shown, i18n.locale);
  return (
    <>
      <SelectField
        testID={testID}
        label={label}
        value={shown.length ? summary : ""}
        placeholder={placeholder ?? t`Make a selection`}
        invalid={invalid}
        autoDir
        // one pick shows its emoji too (web TriggerValue)
        leading={picked.length === 1 && picked[0].emoji ? <EmojiMark emoji={picked[0].emoji} /> : null}
        onPress={() => setOpen(true)}
      />
      <SelectSheet
        visible={open}
        title={label}
        options={options}
        selected={values}
        min={min}
        max={max}
        inForm
        onClose={() => setOpen(false)}
        onSubmit={(next) => {
          setOpen(false);
          onChange(next);
        }}
      />
    </>
  );
}

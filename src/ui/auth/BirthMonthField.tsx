import { useLingui } from "@lingui/react/macro";
import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { fontFamily } from "@/theme/fonts";
import { RADIUS } from "@/theme/palette";
import { useTheme } from "@/theme/ThemeProvider";

import { inputDirStyle } from "../kit/bidi";
import { PickerSheet } from "../kit/Select";
import { Icon } from "../Icon";
import { FieldError } from "./parts";
import { AText } from "@/ui/kit/Text";

import { yearDigits } from "./yearDigits";

export { yearDigits };

/**
 * Month and year of birth (web: BirthMonthField): a month list in the app's
 * language and a four-digit year, side by side (3 : 2).
 */
export function BirthMonthField({
  month,
  year,
  onMonth,
  onYear,
  error,
}: {
  month?: number;
  year: string;
  onMonth: (month: number) => void;
  onYear: (year: string) => void;
  error?: string;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const [yearFocused, setYearFocused] = useState(false);
  const months = useMemo(() => {
    const format = new Intl.DateTimeFormat(i18n.locale, { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2000, i, 15))));
  }, [i18n.locale]);

  const box = (active: boolean) => ({
    minHeight: 44,
    borderRadius: RADIUS,
    backgroundColor: palette.field,
    borderWidth: 1,
    borderColor: error ? palette.danger : active ? palette.accent : palette.fieldBorder,
    outlineColor: active ? palette.accent : "transparent",
    outlineWidth: active ? 1 : 0,
    outlineStyle: "solid" as const,
  });

  return (
    <View style={{ gap: 8 }} accessibilityLabel={t`Month and year of birth`}>
      <AText variant="caption" weight="semibold" color={open || yearFocused ? palette.fg : palette.muted}>
        {t`Month and year of birth`}
      </AText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 3 }}>
          <Pressable
            testID="birth-month"
            accessibilityRole="combobox"
            accessibilityLabel={`${t`Month of birth`} ${month ? months[month - 1] : ""}`}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((v) => !v)}
            style={[box(open), { justifyContent: "center", paddingStart: 12, paddingEnd: 36 }]}
          >
            <AText variant="bodyLargeTight" color={month ? palette.fg : palette.muted} numberOfLines={1}>
              {month ? months[month - 1] : t`Month`}
            </AText>
            <View style={{ position: "absolute", end: 12 }}>
              <Icon name="caret-down" size="md" color={palette.muted} />
            </View>
          </Pressable>
          {/* the months open as a sheet from the bottom, like every choice in the app */}
          <PickerSheet
            visible={open}
            title={t`Month of birth`}
            options={months.map((name, i) => ({ value: i + 1, label: name }))}
            value={month ?? 0}
            onPick={onMonth}
            onClose={() => setOpen(false)}
            testID="birth-month-sheet"
          />
        </View>
        <View style={{ flex: 2 }}>
          {/* the field is the box itself: 44 px to the finger, not 42 inside a border */}
          <TextInput
            disableFullscreenUI
            testID="birth-year"
            accessibilityLabel={t`Year of birth`}
            value={year}
            onChangeText={(v) => onYear(yearDigits(v))}
            onFocus={() => {
              setYearFocused(true);
              setOpen(false);
            }}
            onBlur={() => setYearFocused(false)}
            placeholder={t`Year`}
            placeholderTextColor={palette.muted}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="birthdate-year"
            maxLength={4}
            selectionColor={palette.accent}
            style={{
              ...box(yearFocused),
              paddingHorizontal: 12,
              fontSize: 16,
              lineHeight: 20,
              minHeight: 44,
              paddingVertical: 0,
              color: palette.fg,
              fontFamily: fontFamily(i18n.locale),
              fontVariant: ["tabular-nums"],
              // digits only: the placeholder at the language's start, the typed year left to right
              ...inputDirStyle(year, { latin: true }),
            }}
          />
        </View>
      </View>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        <AText variant="caption" color={palette.muted}>
          {t`We keep only the month and year. They decide which content you can see.`}
        </AText>
      )}
    </View>
  );
}

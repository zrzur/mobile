import { useLingui } from "@lingui/react/macro";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit";

/** A date as the calendar reads it, in the person's language (add bot and consent: "Registered since") */
export function DateText({ value }: { value: number }) {
  const { i18n } = useLingui();
  const { palette } = useTheme();
  let text = "";
  try {
    text = new Intl.DateTimeFormat(i18n.locale || "en", { dateStyle: "long" }).format(new Date(value));
  } catch {
    text = new Date(value).toDateString();
  }
  return (
    <AText variant="smallLoose" weight="semibold" color={palette.fg}>
      {text}
    </AText>
  );
}

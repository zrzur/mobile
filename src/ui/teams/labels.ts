import { useLingui } from "@lingui/react/macro";

import type { TeamDraftProblem, TeamRole } from "./types";

/** Each language in its own name: needs no translation */
const ENDONYMS: Record<string, string> = {
  ar: "العربية",
  en: "English",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  ru: "Русский",
  zh: "中文",
  tr: "Türkçe",
};

/** The words for teams, the same as the web app's */
export function useTeamLabels() {
  const { t, i18n } = useLingui();
  return {
    role: (role: TeamRole) =>
      role === "Captain"
        ? t({ message: "Captain", context: "team role" })
        : role === "CoCaptain"
          ? t({ message: "Co-captain", context: "team role" })
          : t({ message: "Member", context: "team role" }),
    region: (region?: string | null) =>
      region === "Gulf"
        ? t({ message: "Gulf", context: "team region" })
        : region === "Levant"
          ? t({ message: "Levant", context: "team region" })
          : region === "Egypt"
            ? t({ message: "Egypt", context: "team region" })
            : region === "Maghreb"
              ? t({ message: "Maghreb", context: "team region" })
              : region
                ? region
                : t({ message: "All regions", context: "team region" }),
    language: (code: string) => ENDONYMS[code] ?? code,
    placed: (place: number) => (place === 1 ? t`Champion` : place === 2 ? t`Runner-up` : t`Place ${place}`),
    problem: (problem: TeamDraftProblem) =>
      problem === "name"
        ? t`A team name has 2 to 32 characters.`
        : problem === "tag"
          ? t`A tag has 2 to 4 letters (A–Z or Arabic) or digits.`
          : problem === "description"
            ? t`The description is too long.`
            : t`A team lists at most 5 games.`,
    date: (value?: string | number) => {
      if (value === undefined || value === "") return "";
      const when = new Date(value);
      return Number.isNaN(when.getTime()) ? "" : when.toLocaleDateString(i18n.locale, { dateStyle: "medium" });
    },
  };
}

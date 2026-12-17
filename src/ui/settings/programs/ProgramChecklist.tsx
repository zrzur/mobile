import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { Card } from "@/ui/kit/Layout";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { AText } from "@/ui/kit/Text";

import type { ProgramEligibility, ProgramId } from "./programsApi";
import { useProgramText } from "./useProgramText";

/**
 * The checklist the server measured for one program and one server, bot or
 * person, in the reader's language (web ProgramChecklist): met, not met, or
 * checked by a person; and why applying is blocked, if it is. Used by the
 * apply sheet and by Server settings › Verified Server.
 */
export function ProgramChecklist({ program, eligibility }: { program: ProgramId; eligibility: ProgramEligibility }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const words = useProgramText();
  const blocked = eligibility.blocked ? words.failure(eligibility.blocked) : undefined;
  const until = eligibility.blocked_until ? words.date(eligibility.blocked_until) : "";
  return (
    <View style={{ gap: 8 }}>
      <Card accessibilityRole="list" padding={0} gap={0} style={{ paddingVertical: 4 }}>
        {eligibility.checks.map((line, i) => {
          const person = line.met === undefined;
          const colour = person ? palette.iconMuted : line.met ? palette.online : palette.danger;
          return (
            <View
              key={`${line.code}-${i}`}
              testID={`program-check-${line.code}`}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: palette.divider }}
            >
              <View style={{ width: 20, paddingTop: 1, alignItems: "center" }}>
                {person ? <Icon name="user" size="md" color={colour} /> : <View style={{ marginTop: 6, width: 8, height: 8, borderRadius: radius.full, backgroundColor: colour }} />}
              </View>
              <AText variant="smallLoose" color={palette.fg} style={{ flex: 1 }}>
                {words.check(line, program)}
                {person && line.code !== "retention" ? ` · ${t`a person checks it`}` : ""}
              </AText>
            </View>
          );
        })}
      </Card>
      {blocked ? (
        <AText variant="small" color={palette.danger} accessibilityRole="alert" testID="program-blocked">
          {blocked}
          {until ? ` ${t`You can apply again from ${words.date(eligibility.blocked_until)}.`}` : ""}
        </AText>
      ) : null}
    </View>
  );
}

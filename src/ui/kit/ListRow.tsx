/**
 * The one list row of the app's grouped boxes (web SettingsRow): an icon in
 * a 24 px slot, a title with an optional mark beside it, a muted
 * description, and something at the end (a control, a value, a chevron).
 * Rows sit in a RowGroup; every row but the first draws the inset hairline
 * above it. Pressable rows get the kit's press highlight.
 *
 *   <RowGroup>
 *     <ListRow first icon="bell" title={t`Notifications`} description={t`All messages`} chevron onPress={open} />
 *     <ListRow icon="moon" title={t`Dark`} end={<Toggle … />} />
 *   </RowGroup>
 *
 * Every settings-style row (ControlRow, NavRow, InfoRow, NoteRow, …) is drawn
 * by this one component, so the rows look the same everywhere and change in
 * one place.
 */
import type { ReactNode } from "react";
import { type AccessibilityRole, type AccessibilityState, useWindowDimensions, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { border, layout } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { PressableRow } from "./Press";
import { AText } from "./Text";

/** The inset hairline between rows inside a box (web SettingsRow: 16 px in from each side, border-subtle) */
export function RowDivider() {
  const { palette } = useTheme();
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, start: layout.gutter, end: layout.gutter, height: border.hairline, backgroundColor: palette.borderSubtle }} />;
}

export type ListRowProps = {
  /** the mark at the start, in a 24 px slot */
  icon?: IconName;
  /** a custom start mark instead of the icon (an avatar, a colour dot) */
  leading?: ReactNode;
  title: string;
  /** the title's colour (a role colour); danger rows are red */
  titleColor?: string;
  /** beside the title: a pill, a badge */
  titleEnd?: ReactNode;
  /** how many lines the title may take (default: as many as it needs) */
  titleLines?: number;
  /** the title is people's own words (a name, an event title): its direction follows the text */
  autoDir?: boolean;
  /** the muted line under the title (a node for rich text) */
  description?: ReactNode;
  /** under the text: extra content (a progress bar, buttons) */
  below?: ReactNode;
  /** at the end: a control, a value, a button */
  end?: ReactNode;
  /** a chevron at the very end: forward, an outside link, or a collapsible row */
  chevron?: boolean | "external" | "down" | "up";
  onPress?: () => void;
  danger?: boolean;
  /** the first row of its box: no hairline above it */
  first?: boolean;
  /** "lg": a 56 px row with the larger title (lists of people, channels, roles) */
  size?: "md" | "lg";
  /** a note row: the text in the secondary colour, not as a title */
  quiet?: boolean;
  /** the end slot drops under the text on a narrow screen instead of squeezing it */
  wrap?: boolean;
  /**
   * with `wrap`: on a narrow phone (under 380 pt) the end control always takes
   * its own line under the words, so a button or a value never squeezes the
   * title into a column of syllables (German and Russian at 320 pt)
   */
  stackNarrow?: boolean;
  /** the end goes under the text at any width (a wide control, e.g. a choice and a button) */
  stackAlways?: boolean;
  /** top-aligned (a long note), not centred */
  alignTop?: boolean;
  disabled?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
};

/** Narrower than this (in points), a wide end control takes its own line under the words */
export const STACK_UNDER = 380;

/** Whether a wrapping row puts its end control on a line of its own (German and Russian at 320 pt) */
export function stacksUnder(windowWidth: number, row: { wrap?: boolean; stackNarrow?: boolean; hasEnd: boolean }): boolean {
  return !!row.wrap && !!row.stackNarrow && row.hasEnd && windowWidth < STACK_UNDER;
}

export function ListRow({
  icon,
  leading,
  title,
  titleColor,
  titleEnd,
  titleLines,
  autoDir,
  description,
  below,
  end,
  chevron,
  onPress,
  danger,
  first,
  size = "md",
  quiet,
  wrap,
  stackNarrow,
  stackAlways,
  alignTop,
  disabled,
  accessibilityRole,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
}: ListRowProps) {
  const { palette } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const stacked = (!!stackAlways && !!end) || stacksUnder(windowWidth, { wrap, stackNarrow, hasEnd: !!end });
  const large = size === "lg";
  const ink = danger ? palette.danger : (titleColor ?? (quiet ? palette.fg2 : palette.fg));
  const chevronIcon: IconName | undefined =
    chevron === "external" ? "arrow-square-out" : chevron === "down" ? "caret-down" : chevron === "up" ? "caret-up" : chevron ? "caret-right" : undefined;

  const start =
    leading || icon ? (
      <View style={{ width: 24, alignItems: "center", justifyContent: "center", alignSelf: alignTop ? "flex-start" : "center", minHeight: alignTop ? 20 : undefined }}>
        {leading ?? <Icon name={icon!} size="lg" color={danger ? palette.danger : palette.iconNeutral} />}
      </View>
    ) : null;
  const text = (
    <View style={stacked ? { flex: 1, minWidth: 0, gap: 2 } : wrap ? { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 } : { flex: 1, minWidth: 0, gap: 2 }}>
      <View style={titleEnd ? { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 } : undefined}>
        <AText autoDir={autoDir} variant={large ? "bodyLarge" : "label"} weight={quiet ? "regular" : "medium"} color={ink} numberOfLines={titleLines}>
          {title}
        </AText>
        {titleEnd}
      </View>
      {description === undefined || description === null || description === "" ? null : typeof description === "string" ? (
        <AText variant="small" color={palette.muted}>
          {description}
        </AText>
      ) : (
        description
      )}
      {below}
    </View>
  );
  const style = {
    // stacked: two lines drawn as such (a wrapping row let the words shrink instead of breaking the line)
    flexDirection: stacked ? ("column" as const) : ("row" as const),
    flexWrap: wrap && !stacked ? ("wrap" as const) : undefined,
    alignItems: stacked ? ("stretch" as const) : alignTop ? ("flex-start" as const) : ("center" as const),
    columnGap: 12,
    rowGap: 8,
    minHeight: large ? 56 : 52,
    paddingVertical: 12,
    paddingHorizontal: layout.gutter,
    opacity: disabled ? 0.5 : 1,
  };
  const content = (
    <>
      {first ? null : <RowDivider />}
      {stacked ? (
        <>
          <View style={{ flexDirection: "row", alignItems: alignTop ? "flex-start" : "center", columnGap: 12, alignSelf: "stretch" }}>
            {start}
            {text}
            {chevronIcon ? <Icon name={chevronIcon} size="md" color={palette.iconMuted} /> : null}
          </View>
          {/* under the words, lined up with them (past the 24 px icon slot and its 12 px gap) */}
          <View style={{ alignSelf: "stretch", alignItems: "flex-start", paddingStart: start ? 36 : 0 }}>{end}</View>
        </>
      ) : (
        <>
          {start}
          {text}
          {end}
          {chevronIcon ? <Icon name={chevronIcon} size="md" color={palette.iconMuted} /> : null}
        </>
      )}
    </>
  );
  if (!onPress) {
    return (
      <View testID={testID} accessibilityRole={accessibilityRole} accessibilityLabel={accessibilityLabel} accessibilityState={accessibilityState} style={style}>
        {content}
      </View>
    );
  }
  return (
    <PressableRow
      testID={testID}
      accessibilityRole={accessibilityRole ?? (chevron === "external" ? "link" : "button")}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, ...accessibilityState }}
      disabled={disabled}
      highlight={palette.navSelected}
      onPress={onPress}
      style={style}
    >
      {content}
    </PressableRow>
  );
}

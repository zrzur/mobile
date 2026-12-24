/**
 * How a part of a screen says what is going on, the same way everywhere:
 *
 *   NoteBox     a note in a box (or on its own line): an error, a warning,
 *               a tip; optional title, "Details" and "Try again"
 *   Loading     a box with a spinner and "Loading…" (a list on its way)
 *   LoadError   a box saying a list could not be loaded, with "Try again"
 *   EmptyState  a whole area with nothing in it: a picture, a title, a line
 *               and an action ("No events planned yet" + New event)
 *
 * ErrorBox, InlineError, CenterNote and the settings' Loading / LoadError /
 * LoadLine are these under their old names.
 */
import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, I18nManager, Pressable, Text, useWindowDimensions, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { Button } from "./Button";
import { AText } from "./Text";

export type NoteTone = "danger" | "warning" | "info" | "plain";

/**
 * A note: a box on the field fill with a coloured mark (default), or `inline`
 * on its own line in the tone's colour (a form's error under a field group).
 */
export function NoteBox({
  tone = "danger",
  icon,
  title,
  children,
  details,
  onRetry,
  inline,
  testID,
}: {
  tone?: NoteTone;
  /** the mark (default: warning-circle for danger and warning, info otherwise; none for plain) */
  icon?: IconName;
  title?: string;
  children?: ReactNode;
  /** a technical detail, under a "Details" disclosure */
  details?: string;
  onRetry?: () => void;
  /** on its own line, no box */
  inline?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const colour = tone === "danger" ? palette.danger : tone === "warning" ? palette.warningText : tone === "info" ? palette.accentText : palette.iconMuted;
  const mark = icon ?? (tone === "plain" ? undefined : tone === "info" ? "info" : "warning-circle");
  const alert = tone === "danger" || tone === "warning";
  if (inline) {
    return (
      <View testID={testID} accessibilityRole={alert ? "alert" : undefined} style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingTop: 8 }}>
        {mark ? <Icon name={mark} size="md" color={colour} /> : null}
        <AText variant="small" color={tone === "plain" ? palette.muted : colour} style={{ flex: 1 }}>
          {children}
        </AText>
      </View>
    );
  }
  return (
    <View
      testID={testID}
      accessibilityRole={alert ? "alert" : undefined}
      accessibilityLiveRegion={alert ? "polite" : undefined}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.cardBorder }}
    >
      {mark ? (
        <View style={{ marginTop: 2 }}>
          <Icon name={mark} size="md" color={colour} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <AText variant="label" weight="semibold" color={palette.fg}>
            {title}
          </AText>
        ) : null}
        {children === undefined || children === null ? null : typeof children === "string" ? (
          <AText variant="smallLoose" color={title ? palette.fg2 : palette.fg}>
            {children}
          </AText>
        ) : (
          children
        )}
        {details ? (
          <View style={{ marginTop: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpen((v) => !v)}
              style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignSelf: "flex-start" }}
            >
              <AText variant="caption" color={palette.muted}>
                {/* the marker leads the word and a closed one points along the reading
                    direction; the RLM keeps it on the right in right-to-left */}
                {(I18nManager.isRTL ? "\u200F" : "") + (open ? "▾ " : I18nManager.isRTL ? "◂ " : "▸ ") + t`Details`}
              </AText>
            </Pressable>
            {open ? (
              <Text selectable style={{ marginTop: 4, fontSize: 12, color: palette.muted, fontFamily: "monospace", writingDirection: "ltr", textAlign: "left" }}>
                {details}
              </Text>
            ) : null}
          </View>
        ) : null}
        {onRetry ? (
          <View style={{ alignSelf: "flex-start", marginTop: 6 }}>
            <Button label={t`Try again`} onPress={onRetry} variant="tonal" size="sm" icon="arrow-clockwise" testID={testID ? `${testID}-retry` : undefined} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** A list on its way: a 52 px box with a spinner and "Loading…" (or `text`) */
export function Loading({ text, testID }: { text?: string; testID?: string }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={text ?? t`Loading…`}
      style={{ minHeight: 52, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.cardBorder, flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <View style={{ width: 24, alignItems: "center" }}>
        <ActivityIndicator size="small" color={palette.iconNeutral} />
      </View>
      <AText variant="label" weight="medium" color={palette.fg2} style={{ flex: 1 }}>
        {text ?? t`Loading…`}
      </AText>
    </View>
  );
}

/** A list that could not be loaded: a 52 px box, the reason (and a muted detail), "Try again" */
export function LoadError({ text, detail, onRetry, testID }: { text: string; detail?: string; onRetry?: () => void; testID?: string }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{ minHeight: 52, paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.cardBorder, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 8 }}
    >
      <View style={{ width: 24, alignItems: "center" }}>
        <Icon name="warning-circle" size="lg" color={palette.danger} />
      </View>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 }}>
        <AText variant="label" weight="medium" color={palette.danger}>
          {text}
        </AText>
        {detail ? (
          <AText variant="small" color={palette.muted}>
            {detail}
          </AText>
        ) : null}
      </View>
      {onRetry ? <Button label={t`Try again`} onPress={onRetry} variant="tonal" size="sm" icon="arrow-clockwise" testID={testID ? `${testID}-retry` : undefined} /> : null}
    </View>
  );
}

/**
 * An area with nothing in it. With a title: the large picture (or `art`),
 * the title and a muted line under it, then the action. Without one: a
 * quiet icon and a muted line (the old CenterNote).
 */
export function EmptyState({
  icon,
  art,
  title,
  text,
  action,
  alert,
  testID,
}: {
  icon?: IconName;
  /** a drawing instead of the icon */
  art?: ReactNode;
  title?: string;
  text?: string;
  /** a button (or several) under the text */
  action?: ReactNode;
  /** it says something went wrong (read out at once) */
  alert?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  // a phone on its side (compact height): the words and the action, without the picture and the air
  const short = useWindowDimensions().height < 500;
  const pad = short ? 16 : 48;
  if (!title) {
    return (
      <View testID={testID} accessibilityRole={alert ? "alert" : undefined} style={{ paddingVertical: pad, paddingHorizontal: 24, alignItems: "center", gap: 12 }}>
        {short ? null : (art ?? (icon ? <Icon name={icon} size="xxl" color={palette.muted} /> : null))}
        {text ? (
          <AText variant="labelLoose" color={palette.muted} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {text}
          </AText>
        ) : null}
        {action}
      </View>
    );
  }
  return (
    <View testID={testID} accessibilityRole={alert ? "alert" : "text"} style={{ paddingVertical: pad, paddingHorizontal: 32, alignItems: "center", gap: 8 }}>
      {short ? null : (art ?? (icon ? <Icon name={icon} size="art" color={palette.iconMuted} /> : null))}
      <AText variant="subheadingTight" weight="semibold" color={palette.fg} style={{ marginTop: 4, alignSelf: "stretch", textAlign: "center" }}>
        {title}
      </AText>
      {text ? (
        <AText variant="labelLoose" color={palette.muted} style={{ alignSelf: "stretch", textAlign: "center" }}>
          {text}
        </AText>
      ) : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { type ComponentProps, type ReactNode, createContext, isValidElement, useContext, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { describeError } from "@/auth/errorText";
import { Icon, type IconName } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { isRTL } from "@/ui/kit/direction";
import { haptics } from "@/ui/kit/haptics";
import { PRESS_SPRING, useReduceMotion } from "@/ui/kit/motion";
import { KeyboardSafeScreen, KeyboardScrollView } from "@/ui/kit/keyboard";
import { SheetModal } from "@/ui/kit/Sheet";
import { useLeaveGuard } from "@/ui/kit/leaveGuard";
import { border, hit, layout, radius } from "@/theme/tokens";
import { useLayoutKind } from "@/ui/app/useWide";
import { PaneWidthProvider, usePaneWidth } from "@/ui/kit/usePaneWidth";

import { useReportDirty, useSettingsShellContext } from "./shell";

/** The settings column's widest measure in two panes (web settings content column) */
export const SETTINGS_COLUMN = 740;

/** Two panes: where the page's column sits, for the save bar to line up with it */
const ColumnContext = createContext<{ start: number; width: number } | null>(null);

/**
 * A settings page as the web shows it on a phone: "← Settings" on top, the
 * page title (and description for top-level pages), then sections 32 apart.
 */
export function SettingsPage({
  title,
  description,
  backLabel,
  children,
  footer,
  testID,
  onBack,
}: {
  title: string;
  /** a nested page inside the same screen (role editor) */
  onBack?: () => void;
  description?: string;
  backLabel?: string;
  children: ReactNode;
  /** pinned under the page (save bar) */
  footer?: ReactNode;
  testID?: string;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const insets = useSafeAreaInsets();
  // two panes (a wide window, the list in the side panel): the web's content
  // column, 16 px in on a tablet, 32 / 40 on a desktop-sized window, 740 at most
  const shell = useSettingsShellContext();
  const kind = useLayoutKind();
  const pane = usePaneWidth();
  const twoPane = !!shell && kind !== "phone";
  const padX = twoPane ? (kind === "desktop" ? 40 : 16) : layout.gutter;
  const padTop = twoPane ? (kind === "desktop" ? 32 : 16) : layout.gutter;
  const column = Math.max(0, Math.min(SETTINGS_COLUMN, pane.width - padX * 2));
  // the list beside the page is the way between top-level pages; a nested page keeps its Back
  const showBack = !twoPane || (!!onBack && onBack !== shell?.rootBack);
  const page = (
    <SafeAreaView onLayout={pane.onLayout} style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {/* the page ends above the keyboard (both platforms: SDK 58 Android is edge-to-edge); the save bar rides with it */}
      <KeyboardSafeScreen inset={insets.bottom}>
        {/* Return moves through the page's fields; the focused one stays above the keyboard and the save bar */}
        <KeyboardScrollView
          testID={testID}
          revealMargin={footer ? 88 : 24}
          contentContainerStyle={{ paddingHorizontal: padX, paddingTop: padTop, paddingBottom: 96, gap: layout.sectionGap, maxWidth: twoPane ? column + padX * 2 : undefined }}
        >
          <View style={{ gap: 4 }}>
            {showBack ? (
              <Pressable
                testID="settings-back"
                accessibilityRole="button"
                onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace("/home"))}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingStart: 8,
                  paddingEnd: 12,
                  marginStart: -8,
                  borderRadius: radius.md,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  alignSelf: "flex-start",
                  marginBottom: 12,
                  backgroundColor: pressed ? palette.field : "transparent",
                })}
              >
                <Icon name="arrow-left" size="lg" color={palette.muted} />
                <AText variant="bodyTight" weight="semibold" color={palette.muted}>
                  {backLabel ?? t`Settings`}
                </AText>
              </Pressable>
            ) : null}
            <AText variant="title" weight="bold" color={palette.header} accessibilityRole="header">
              {title}
            </AText>
            {description ? (
              <AText variant="bodyLoose" color={palette.fg2}>
                {description}
              </AText>
            ) : null}
          </View>
          <View style={{ gap: 32 }}>{children}</View>
        </KeyboardScrollView>
        {footer}
      </KeyboardSafeScreen>
    </SafeAreaView>
  );
  // two panes: the page's parts size from the column, not the window (the same tree either way,
  // so a Split View resize across the breakpoint keeps what was typed)
  return (
    <ColumnContext.Provider value={twoPane ? { start: padX, width: column } : null}>
      <PaneWidthProvider width={twoPane ? column : 0}>{page}</PaneWidthProvider>
    </ColumnContext.Provider>
  );
}

/** A section (web Settings Section): label 13/20 600 secondary, description 13/20, 8 px to its content */
export function SettingsSection({
  title,
  description,
  aside,
  readOnly,
  children,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  /** missing permission: dimmed with a note, still visible (web) */
  readOnly?: string;
  children: ReactNode;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View style={{ gap: 8 }}>
      {/* a wide aside (a button) moves under the title on a narrow phone */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: 4, paddingHorizontal: 2 }}>
          {/* an empty title: a section without a header (web: no title) */}
          {title ? (
            <AText variant="smallLoose" weight="semibold" color={palette.fg2} accessibilityRole="header">
              {title}
            </AText>
          ) : null}
          {description ? (
            <AText variant="smallLoose" color={palette.fg2}>
              {description}
            </AText>
          ) : null}
        </View>
        {aside}
      </View>
      {readOnly ? (
        <AText variant="small" color={palette.fg2}>
          {t`You can see this but not change it. It needs the permission "${readOnly}".`}
        </AText>
      ) : null}
      <View style={readOnly ? { opacity: 0.6 } : undefined} pointerEvents={readOnly ? "none" : "auto"}>
        {children}
      </View>
    </View>
  );
}

/**
 * The web Toggle: a 38 × 22 track inside a 44 × 44 tap box. Off: field fill
 * with a rim and a grey knob; on: the accent fill and a white knob 16 px
 * along (the start side follows the language, so it mirrors in RTL).
 */
export function Toggle({ value, onChange, label, disabled, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; testID?: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onChange(!value);
      }}
      style={{ minWidth: hit.min, minHeight: hit.min, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }}
    >
      <View
        style={{
          width: 38,
          height: 22,
          borderRadius: radius.full,
          borderWidth: border.hairline,
          borderColor: value ? "transparent" : palette.toggleBorder,
          backgroundColor: value ? palette.accent : palette.field,
        }}
      >
        <ToggleKnob on={value} color={value ? palette.onAccent : palette.fg2} />
      </View>
    </Pressable>
  );
}

/** The switch's knob: it slides across (a firm spring, mirrored in Arabic) instead of jumping; reduce motion: at once */
function ToggleKnob({ on, color }: { on: boolean; color: string }) {
  const reduce = useReduceMotion();
  const along = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    along.set(reduce ? (on ? 1 : 0) : withSpring(on ? 1 : 0, PRESS_SPRING));
  }, [on, reduce, along]);
  const rtl = isRTL();
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: along.get() * 16 * (rtl ? -1 : 1) }] }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: 2,
          start: 2,
          width: 16,
          height: 16,
          marginTop: -1,
          marginStart: -1,
          borderRadius: radius.full,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** The inset hairline between rows inside a box (web SettingsRow: 16 px in from each side, border-subtle) */
export function RowDivider() {
  const { palette } = useTheme();
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, start: layout.gutter, end: layout.gutter, height: border.hairline, backgroundColor: palette.borderSubtle }} />;
}

/**
 * A row with a title, a description and a control at the end (web
 * SettingsRow). A wide control drops under the words on a narrow phone, and
 * a row whose control is a Toggle toggles from a tap anywhere on it.
 */
export function ControlRow({ title, description, control, icon, first }: { title: string; description?: string; control: ReactNode; icon?: IconName; first?: boolean }) {
  const { palette } = useTheme();
  const toggle = isValidElement<ComponentProps<typeof Toggle>>(control) && control.type === Toggle ? control.props : null;
  const body = (pressed: boolean) => (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 12,
        rowGap: 8,
        minHeight: 52,
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor: pressed ? palette.navSelected : "transparent",
      }}
    >
      {first ? null : <RowDivider />}
      {icon ? (
        <View style={{ width: 24, alignItems: "center" }}>
          <Icon name={icon} size="lg" color={palette.iconNeutral} />
        </View>
      ) : null}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 }}>
        <AText variant="label" weight="medium" color={palette.fg}>
          {title}
        </AText>
        {description ? (
          <AText variant="small" color={palette.muted}>
            {description}
          </AText>
        ) : null}
      </View>
      {toggle ? <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{control}</View> : control}
    </View>
  );
  if (!toggle) return body(false);
  return (
    <Pressable
      testID={toggle.testID ? `${toggle.testID}-row` : undefined}
      accessibilityRole="switch"
      accessibilityLabel={toggle.label}
      accessibilityHint={description}
      accessibilityState={{ checked: toggle.value, disabled: toggle.disabled }}
      disabled={toggle.disabled}
      onPress={() => {
        haptics.selection();
        toggle.onChange(!toggle.value);
      }}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/**
 * The web SettingsChoices: each option its own card (8 apart), the radio at
 * the start, the chosen card raised (selected fill, strong edge), never tinted
 */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label?: string;
  value: T;
  options: { value: T; title: string; text?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {label ? (
        <AText variant="small" weight="semibold" color={palette.muted} style={{ paddingHorizontal: 2 }}>
          {label}
        </AText>
      ) : null}
      <View accessibilityRole="radiogroup" style={{ gap: 8, opacity: disabled ? 0.6 : 1 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              testID={`choice-${o.value}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled }}
              aria-checked={on}
              disabled={disabled}
              onPress={() => {
                if (!on) haptics.selection();
                onChange(o.value);
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 12,
                minHeight: hit.min,
                paddingVertical: 14,
                paddingHorizontal: 16,
                borderRadius: radius.lg,
                borderWidth: border.hairline,
                borderColor: on ? palette.borderStrong : palette.tonalBorder,
                backgroundColor: on || pressed ? palette.navSelected : palette.field,
              })}
            >
              <View style={{ marginTop: 1, width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: on ? palette.accent : palette.borderStrong, alignItems: "center", justifyContent: "center" }}>
                {on ? <View style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: palette.accent }} /> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AText variant="label" weight="medium" color={palette.fg}>
                  {o.title}
                </AText>
                {o.text ? (
                  <AText variant="small" color={palette.muted}>
                    {o.text}
                  </AText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A red line under a control that failed to save (role alert) */
export function InlineError({ message }: { message?: string }) {
  const { palette } = useTheme();
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingTop: 8 }}>
      <Icon name="warning-circle" size="md" color={palette.danger} />
      <AText variant="small" color={palette.danger} style={{ flex: 1 }}>
        {message}
      </AText>
    </View>
  );
}

/**
 * A small button used as a row control (web: Button size sm, 32 px, tonal
 * with a hairline, 15/600). The tap box is 44 × 44; see kit/Button.
 */
export function SmallButton({ label, onPress, disabled, testID, accessibilityLabel, primary }: { label: string; onPress: () => void; disabled?: boolean; testID?: string; accessibilityLabel?: string; primary?: boolean }) {
  return <Button label={label} onPress={onPress} disabled={disabled} testID={testID} accessibilityLabel={accessibilityLabel} variant={primary ? "primary" : "tonal"} size="sm" />;
}

/** Sticky save bar: "Unsaved changes", Reset, Save changes */
export function SaveBar({
  dirty,
  saving,
  error,
  onReset,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  error?: string;
  onReset: () => void;
  onSave: () => void;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  // every settings form with a save bar: leaving with unsaved changes asks first (web SettingsForm)
  useLeaveGuard(dirty && !saving);
  // two panes: another page from the list beside it asks first too
  useReportDirty(dirty && !saving);
  // two panes: as wide as the page's column, not the pane
  const column = useContext(ColumnContext);
  if (!dirty && !saving) return null;
  return (
    <View
      testID="save-bar"
      style={{
        position: "absolute",
        ...(column ? { start: column.start, width: column.width } : { start: 16, end: 16 }),
        bottom: 16,
        borderRadius: radius.md,
        paddingVertical: 10,
        paddingStart: 16,
        paddingEnd: 10,
        gap: 8,
        backgroundColor: palette.floating,
        borderWidth: 1,
        borderColor: palette.popoverBorder,
        shadowColor: palette.shadow,
        shadowOpacity: 0.45,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 12 },
        elevation: 12,
      }}
    >
      {error ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Icon name="warning-circle" size="menu" color={palette.danger} />
          <AText variant="label" color={palette.danger} style={{ flex: 1 }}>
            {error}
          </AText>
        </View>
      ) : (
        <AText variant="label" color={palette.fg2}>
          {t`Unsaved changes`}
        </AText>
      )}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <Button label={t`Reset`} onPress={onReset} disabled={saving} variant="ghost" size="md" />
        <Button testID="save-changes" label={saving ? t`Saving…` : t`Save changes`} onPress={onSave} status={saving ? "submitting" : "ready"} size="md" />
      </View>
    </View>
  );
}

/**
 * The web ConfirmDialog (danger tone): title, text, an optional body
 * (typed confirmation), Cancel and the confirm button. A failure shows
 * inside and the dialog stays open.
 */
export function ConfirmDialog({
  visible,
  title,
  text,
  confirm,
  onConfirm,
  onClose,
  children,
  disabled,
  danger = true,
  cancel,
}: {
  /** the cancel button's words (web: "Keep as is" and the like) */
  cancel?: string;
  visible: boolean;
  title: string;
  text?: string;
  confirm: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
  children?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // a destructive question gets the warning tap as it opens
  useEffect(() => {
    if (visible && danger) haptics.warning();
  }, [visible, danger]);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      if (danger) haptics.success();
      onClose();
    } catch (err) {
      haptics.error();
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    // the shared sheet frame: springs in, drags down to dismiss, rides the keyboard (typed confirmation)
    <SheetModal visible={visible} onClose={onClose} testID="confirm-dialog" role="alert" dismissible={!busy} panelStyle={{ padding: 16, paddingTop: 28, gap: 20 }}>
          <View style={{ gap: 4 }}>
            <AText variant="subheading" weight="bold" color={palette.header}>
              {title}
            </AText>
            {text ? (
              <AText variant="body" color={palette.fg2}>
                {text}
              </AText>
            ) : null}
          </View>
          {children}
          {error ? (
            <View style={{ flexDirection: "row", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: palette.field }}>
              <View style={{ marginTop: 2 }}>
                <Icon name="warning-circle" size="md" color={palette.danger} />
              </View>
              <AText variant="smallLoose" color={palette.fg} style={{ flex: 1 }}>
                {error}
              </AText>
            </View>
          ) : null}
          <View style={{ gap: 8 }}>
            <Button testID="confirm-ok" label={confirm} onPress={run} status={busy ? "submitting" : "ready"} disabled={disabled} variant={danger ? "danger" : "primary"} fill />
            <Button label={cancel ?? t`Cancel`} onPress={onClose} variant="tonal" fill />
          </View>
    </SheetModal>
  );
}

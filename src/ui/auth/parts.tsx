import { useLingui } from "@lingui/react/macro";
import { type ReactNode, forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, type StyleProp, TextInput, type TextInputInstance, type TextInputProps, useWindowDimensions, View, type ViewStyle } from "react-native";

import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { fontFamily, lineHeightFor } from "@/theme/fonts";

import { useTheme } from "@/theme/ThemeProvider";

import { Icon, type IconName } from "../Icon";
import { inputDirStyle, isLatinInput } from "../kit/bidi";
import { Button } from "../kit/Button";
import { IconButton } from "../kit/IconButton";
import { useFormField } from "../kit/keyboard";
import { isRTL } from "@/ui/kit/direction";
import { useReduceMotion } from "../kit/motion";
import { AText } from "../kit/Text";
import { radius } from "@/theme/tokens";
import { NoteBox } from "../kit/States";

/** the desktop field frame: clamp(h·0.32, 6, 16), 14 px at 44 px */
const FIELD_RADIUS = radius.lg;


/** h1 22/30 bold, optional subtitle 15/24 */
/** `greeting`: the subtitle only greets (log in, sign up); a phone leaves it out */
export function FlowTitle({ children, subtitle, greeting }: { children: ReactNode; subtitle?: ReactNode; greeting?: boolean }) {
  const { palette } = useTheme();
  // phones: under the centred logo (AuthPage's PhoneAuthPage), the title is centred too
  const centre = useWindowDimensions().width <= 600;
  const align = centre ? ({ textAlign: "center" } as const) : undefined;
  return (
    <View>
      <AText variant="title" weight="bold" color={palette.header} accessibilityRole="header" style={align}>
        {children}
      </AText>
      {/* a phone shows a greeting's title alone: the form says the rest (owner: no extra text) */}
      {subtitle && !(greeting && centre) ? (
        <AText variant="bodyLoose" color={palette.fg2} style={[{ marginTop: 4 }, align]}>
          {subtitle}
        </AText>
      ) : null}
    </View>
  );
}

export function FlowText({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return (
    <AText variant="body" color={palette.fg2}>
      {children}
    </AText>
  );
}

export type ButtonStatus = "ready" | "submitting" | "success";

/** The filled 44 px button (web: Button filled, size xl); fills the row */
export function AuthButton({
  children,
  onPress,
  status = "ready",
  disabled,
  testID,
}: {
  children: string;
  onPress?: () => void;
  status?: ButtonStatus;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Button label={children} onPress={onPress} status={status} disabled={disabled} testID={testID} fill />
    </View>
  );
}

/** ← Back (or another label): transparent, fg-secondary */
/** A quiet text button; a back arrow unless another icon is given */
export function BackButton({ label, onPress, icon = "arrow-left", testID }: { label?: string; onPress: () => void; icon?: IconName; testID?: string }) {
  const { t } = useLingui();
  return <Button label={label ?? t`Back`} onPress={onPress} variant="ghost" icon={icon} testID={testID} />;
}

/** [Back] + the primary button filling the rest */
export function FlowActions({
  back,
  backLabel,
  children,
}: {
  back?: () => void;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, width: "100%", marginTop: 8 }}>
      {back ? <BackButton label={backLabel} onPress={back} /> : null}
      {children}
    </View>
  );
}

/** Centred blue links under a form */
export function FlowLinks({ children, label }: { children: ReactNode; label: string }) {
  return (
    <View
      accessibilityLabel={label}
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 4, width: "100%" }}
    >
      {children}
    </View>
  );
}

export function FlowLink({ children, onPress, testID }: { children: string; onPress: () => void; testID?: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 4, borderRadius: radius.xs, justifyContent: "center" }}
    >
      {({ pressed }) => (
        <AText
          variant="labelLoose"
          weight="medium"
          color={palette.link}
          style={pressed ? { textDecorationLine: "underline" } : undefined}
        >
          {children}
        </AText>
      )}
    </Pressable>
  );
}

/** The server's answer in plain words, with the technical part under "Details" */
export function ErrorBox({ message, details }: { message: ReactNode; details?: string }) {
  return <NoteBox tone="danger" details={details}>{message}</NoteBox>;
}

/** The error line under a field: icon 14 + 12/16 medium in the danger colour */
export function FieldError({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLiveRegion="polite">
      <Icon name="warning-circle" size="sm" color={palette.danger} />
      <AText variant="caption" weight="medium" color={palette.danger} style={{ flexShrink: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/**
 * The one text field: label 13/600, a 44 px box (radius 10, 12 px padding,
 * field border token) on field-bg, accent border while focused. The input
 * itself spans the full 44 px (the border is drawn over it), so the whole
 * box is the tap target.
 *
 * The typed text takes its own direction like dir="auto" on the web (Arabic
 * starts on the right even in the English app); fields that only hold Latin
 * text (password, email, URL, numbers, one-time codes, or `latin`) run left
 * to right once typed.
 *
 * In a form (kit/keyboard FormScope: sheets, settings pages,
 * KeyboardScrollView) Return says Next and moves to the field below, the
 * last says Done, and the focused field scrolls into view above the
 * keyboard. Email, URL and password fields are never capitalised or
 * corrected, and passwords tell the system what they are (autofill).
 */
export const TextField = forwardRef<
  TextInputInstance,
  TextInputProps & {
    label: string;
    error?: string;
    helper?: string;
    password?: boolean;
    /** always Latin text: left to right once typed */
    latin?: boolean;
    /** content at the end of the box (unit, button) */ end?: ReactNode;
    /** the label is only read out (a field in a row that names itself: an answer, a hex colour) */
    hideLabel?: boolean;
    /** a danger edge without a message under it (the row says what is wrong) */
    invalid?: boolean;
    /** the outer box (flex: 1 in a row) */
    containerStyle?: StyleProp<ViewStyle>;
  }
>(function TextField({ label, error, helper, password, latin, end, hideLabel, invalid, containerStyle, onFocus, onBlur, onChangeText, style, multiline, ...rest }, ref) {
  const { palette } = useTheme();
  const { t, i18n } = useLingui();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  // the field itself, for the form (Next, scroll into view), and the caller's ref
  const own = useRef<TextInputInstance | null>(null);
  const setRef = useCallback(
    (node: TextInputInstance | null) => {
      own.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  // the form moves on with Return unless the screen says what Return does
  const form = useFormField(own, !multiline && rest.returnKeyType === undefined && rest.onSubmitEditing === undefined && rest.editable !== false);
  const plain = password || rest.keyboardType === "email-address" || rest.keyboardType === "url" || rest.inputMode === "email" || rest.inputMode === "url";
  // an uncontrolled field (no value) still follows what is typed
  const [typed, setTyped] = useState<string | undefined>(undefined);
  const dirStyle = inputDirStyle(rest.value ?? typed ?? rest.defaultValue, { latin: latin || password || isLatinInput(rest) });
  const border = error || invalid ? palette.danger : focused ? palette.accent : palette.fieldBorder;
  return (
    <View style={[{ gap: 8 }, containerStyle]}>
      {hideLabel ? null : (
        <AText variant="smallLoose" weight="semibold" color={focused ? palette.fg : palette.fg2} style={{ paddingHorizontal: 2 }}>
          {label}
        </AText>
      )}
      <View
        style={{
          minHeight: FIELD_HEIGHT,
          paddingHorizontal: 14,
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          gap: 10,
          borderRadius: FIELD_RADIUS,
          backgroundColor: palette.input,
        }}
      >
        <TextInput
          disableFullscreenUI
          ref={setRef}
          accessibilityLabel={label}
          aria-invalid={!!error || !!invalid}
          placeholderTextColor={palette.muted}
          selectionColor={palette.accent}
          cursorColor={palette.accent}
          secureTextEntry={password && !shown}
          multiline={multiline}
          // the keyboard follows the app's theme; passwords are never corrected or capitalised;
          // single-line fields close with Done unless the form asks for Next or Go
          keyboardAppearance={palette.dark ? "dark" : "light"}
          autoCapitalize={plain ? "none" : undefined}
          autoCorrect={plain ? false : undefined}
          spellCheck={plain ? false : undefined}
          textContentType={password ? "password" : undefined}
          autoComplete={password ? "current-password" : undefined}
          returnKeyType={multiline ? undefined : (form.returnKeyType ?? "done")}
          submitBehavior={multiline ? undefined : form.submitBehavior}
          onSubmitEditing={form.onSubmit}
          onFocus={(e) => {
            setFocused(true);
            form.scope?.reveal?.(own);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          onChangeText={(v) => {
            setTyped(v);
            onChangeText?.(v);
          }}
          {...rest}
          style={[
            {
              flex: 1,
              minWidth: 0,
              minHeight: FIELD_HEIGHT,
              // the Arabic face needs a taller line; the padding shrinks so the field stays 44 and the text centred
              paddingVertical: (FIELD_HEIGHT - lineHeightFor(i18n.locale, 20, 16)) / 2,
              paddingHorizontal: 0,
              fontSize: 16,
              lineHeight: lineHeightFor(i18n.locale, 20, 16),
              color: palette.fg,
              fontFamily: fontFamily(i18n.locale),
              // empty: the placeholder follows the language (the full stop stays at the end in Arabic); typed: the text's own direction
              ...dirStyle,
            },
            style,
          ]}
        />
        {end}
        {password ? (
          <View style={{ marginEnd: -12 }}>
            <IconButton icon={shown ? "eye-slash" : "eye"} size="menu" label={shown ? t`Hide password` : t`Show password`} onPress={() => setShown((v) => !v)} />
          </View>
        ) : null}
        {/* the border sits over the input so the input keeps the full height */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            start: 0,
            end: 0,
            borderRadius: FIELD_RADIUS,
            borderWidth: 1,
            borderColor: border,
            // the web's 1 px focus shadow: a second ring drawn outside
            outlineColor: focused ? border : "transparent",
            outlineWidth: focused ? 1 : 0,
            outlineStyle: "solid",
          }}
        />
      </View>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : helper ? (
        <AText variant="caption" color={palette.muted}>
          {helper}
        </AText>
      ) : null}
    </View>
  );
});

/** Height of the one text field and of buttons (web phone: 44 px) */
export const FIELD_HEIGHT = 44;

/** The first flow shown appears as it is; only moving between flows animates (web `hasMountedAuthFlow`) */
let hasMountedAuthFlow = false;

/** Fades and slides each flow in from the end side, like the web (250 ms here; mirrored in Arabic); not the first one, not with reduce motion */
export function FlowEnter({ children }: { children: ReactNode }) {
  const reduce = useReduceMotion();
  const [animate] = useState(() => {
    const first = !hasMountedAuthFlow;
    hasMountedAuthFlow = true;
    return !first;
  });
  const progress = useSharedValue(animate && !reduce ? 0 : 1);
  useEffect(() => {
    if (progress.value === 1) return;
    progress.value = withTiming(1, { duration: 250, easing: Easing.bezier(0.05, 0.7, 0.1, 1) });
  }, [progress]);
  // from the end side: the right in English, the left in Arabic
  const along = isRTL() ? -20 : 20;
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: (1 - progress.value) * along }, { translateY: (1 - progress.value) * 6 }],
  }));
  return <Animated.View style={[{ width: "100%" }, style]}>{children}</Animated.View>;
}

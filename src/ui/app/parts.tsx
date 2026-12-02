import { useLingui } from "@lingui/react/macro";
import { router, useNavigation, useRoute } from "expo-router";
import { createContext, type ReactNode, useContext, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { fontFamily } from "@/theme/fonts";
import { RADIUS } from "@/theme/palette";
import { useTheme } from "@/theme/ThemeProvider";

import { inputDirStyle } from "../kit/bidi";
import { AText } from "../kit/Text";
import { CHROME_MAX_FONT_SCALE, ChromeScale } from "../kit/fontScale";
import { Icon, type IconName } from "../Icon";
import { PressableRow, PressScale } from "../kit/Press";
import { radius as radii } from "@/theme/tokens";

import { SCREEN_KINDS } from "./transitions";
import { useInWidePane } from "./useWide";

/** Mention / unread count bubble (mention badge, white 11/700, "99+") */
export function CountBadge({ count, ring }: { count: number; ring?: boolean }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  if (count <= 0) return null;
  return (
    <View
      accessibilityLabel={t`${count} unread`}
      style={{
        // a ring is drawn outside the 18 px face (web: box-shadow 0 0 0 2px frame)
        minWidth: ring ? 22 : 18,
        height: ring ? 22 : 18,
        paddingHorizontal: ring ? 5 : 4,
        borderRadius: radii.full,
        backgroundColor: palette.mentionBadge,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 2 : 0,
        borderColor: palette.frame,
      }}
    >
      {/* a fixed 18 px bubble: the number stops growing at the chrome cap */}
      <AText variant="micro" weight="bold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
        {count > 99 ? "99+" : String(count)}
      </AText>
    </View>
  );
}

/**
 * The one search field.
 * - default: 44 px box, radius 10, field border (web: search in pages, friends, settings)
 * - compact: a 36 px pill without border next to 36 px tools (web: Messages and
 *   channel list headers). The input still spans 44 px, so the tap box is 44.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  testID,
  compact,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  testID?: string;
  compact?: boolean;
  /** open with the keyboard up (a page whose whole job is this search) */
  autoFocus?: boolean;
}) {
  const { palette } = useTheme();
  const { i18n, t } = useLingui();
  const [focused, setFocused] = useState(false);
  const radius = compact ? 12 : RADIUS;
  return (
    <View style={{ flex: 1, minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
      {/* the visible box sits behind the input */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          start: 0,
          end: 0,
          top: compact ? 4 : 0,
          bottom: compact ? 4 : 0,
          borderRadius: radius,
          backgroundColor: palette.field,
          // web: a 2 px focus ring (box-shadow 0 0 0 2px --z-focus)
          borderWidth: focused ? 2 : compact ? 0 : 1,
          borderColor: focused ? palette.focus : palette.fieldBorder,
        }}
      />
      <View style={{ flexShrink: 0 }}>
        <Icon name="magnifying-glass" size={compact ? 20 : 18} color={palette.muted} />
      </View>
      <TextInput
        testID={testID}
        autoFocus={autoFocus}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={palette.muted}
        selectionColor={palette.accent}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        keyboardAppearance={palette.dark ? "dark" : "light"}
        maxFontSizeMultiplier={compact ? CHROME_MAX_FONT_SCALE : undefined}
        style={{
          flex: 1,
          minWidth: 0,
          width: 0,
          minHeight: 44,
          // above the absolutely placed box (the web paints positioned boxes over static ones)
          position: "relative",
          zIndex: 1,
          fontSize: 16,
          paddingVertical: 0,
          paddingHorizontal: 0,
          color: palette.fg,
          fontFamily: fontFamily(i18n.locale),
          // the query takes its own direction, like dir="auto" on the web
          ...inputDirStyle(value),
        }}
      />
      {value ? (
        <Pressable
          testID={testID ? `${testID}-clear` : undefined}
          accessibilityRole="button"
          accessibilityLabel={t`Clear search`}
          onPress={() => onChange("")}
          style={{ flexShrink: 0, width: 44, height: 44, marginEnd: -12, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="x" size="md" color={palette.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * A 36 px square tool next to a compact search field (primary = accent
 * fill), drawn inside a 44 × 44 tap box. The box overhangs 4 px on each
 * side, so a row gap of 8 still shows 8 px between the visible squares.
 */
export function ToolButton({
  icon,
  label,
  onPress,
  primary,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      scale={0.92}
      style={{ width: 44, height: 44, marginHorizontal: -4, alignItems: "center", justifyContent: "center" }}
    >
      {({ pressed, hovered }) => (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radii.card,
            alignItems: "center",
            justifyContent: "center",
            // a pointer over it (iPad trackpad): the web's hover fills
            backgroundColor: primary
              ? pressed
                ? palette.accentPressed
                : hovered
                  ? palette.accentHover
                  : palette.accent
              : pressed || hovered
                ? palette.navSelected
                : palette.field,
          }}
        >
          <Icon name={icon} size="xl" color={primary ? palette.onAccent : palette.fg2} />
        </View>
      )}
    </PressScale>
  );
}

/** 44 px icon button for headers (radius 6, pressed and hover tint; `active`: a panel it toggles is open) */
export function HeaderButton({
  icon,
  label,
  onPress,
  size = 20,
  testID,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  testID?: string;
  /** a toggle that is on (web toolbar IconButton aria-pressed): the selected fill, a bright icon */
  active?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      onPress={onPress}
      scale={0.92}
      style={({ pressed, hovered }) => ({
        minWidth: 44,
        minHeight: 44,
        borderRadius: radii.sm,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: active ? palette.navSelected : pressed || hovered ? palette.navHover : "transparent",
      })}
    >
      {({ hovered }) => <Icon name={icon} size={size} color={active || hovered ? palette.iconHover : palette.iconMuted} />}
    </PressScale>
  );
}

/**
 * The Back arrow inside the wide layout's page pane: shown only when there
 * is a page to go back to. A page the side menu opened sits on a tab (an
 * empty "pick a conversation" page) or on nothing, so it gets none, as on
 * the web, where the sidebar is the way between pages.
 */
function PaneBack({ children }: { children: ReactNode }) {
  const navigation = useNavigation();
  const route = useRoute();
  const state = navigation.getState();
  const index = state ? state.routes.findIndex((r) => r.key === route.key) : -1;
  const previous = index > 0 ? state?.routes[index - 1] : undefined;
  // the (app) stack is the only one: the first page in it has nothing behind it
  const show = index < 0 ? router.canGoBack() : !!previous && SCREEN_KINDS[previous.name] !== "tab";
  return show ? children : null;
}

/**
 * The 64 px screen header (56 + 8 px top gap), hairline at the bottom. It
 * grows with very large system text instead of clipping; text inside stops
 * at the chrome font cap.
 */
export function ScreenHeader({
  children,
  back,
  modal,
  backBadge,
}: {
  children: ReactNode;
  back?: boolean | (() => void);
  /** unread mentions elsewhere, on the back arrow (as Discord's phone app): one tap away */
  backBadge?: number;
  /** the page is presented as a modal task: the back arrow becomes a close X */
  modal?: boolean;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  // the wide layout's page pane already starts 8 px down on a hairline: the web's 56 px header
  const inPane = useInWidePane() && !modal;
  const arrow = back ? (
    // web PhoneBack: the 44 px target pulls toward the edge, so the arrow starts 20 px in (web ~19)
    <View style={{ marginStart: -4 }}>
      <HeaderButton
        icon={modal ? "x" : "arrow-left"}
        label={modal ? t`Close` : t`Back`}
        testID="header-back"
        onPress={typeof back === "function" ? back : () => (router.canGoBack() ? router.back() : router.replace("/home"))}
      />
      {backBadge && !modal ? (
        <View pointerEvents="none" style={{ position: "absolute", bottom: 2, end: 0 }}>
          <CountBadge count={backBadge} ring />
        </View>
      ) : null}
    </View>
  ) : null;
  return (
    <ChromeScale>
      <View
        style={{
          minHeight: inPane ? 56 : 64,
          paddingTop: inPane ? 0 : 8,
          paddingHorizontal: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          backgroundColor: palette.frame,
          borderBottomWidth: 1,
          borderBottomColor: palette.borderSubtle,
        }}
      >
        {/* a page's own Back handler (a leave guard) always shows */}
        {inPane && back === true ? <PaneBack>{arrow}</PaneBack> : arrow}
        {children}
      </View>
    </ChromeScale>
  );
}

/** The bottom sheet: Sheet v2 lives in the kit (drag, detents, keyboard); same props as before */
export { Sheet, type SheetProps } from "../kit/Sheet";

/** A grouped card of rows (radius 14, sheet-group background, hairlines) */
/** A RowGroup's own colours, when it sits on a profile's colours (the You sheet) */
export type RowInk = {
  fill: string;
  line: string;
  pressed: string;
  /** the box's edge (a glass rim) */
  edge?: string;
  /** label, secondary text and icon colours readable on this fill */
  text?: string;
  muted?: string;
  icon?: string;
};
const RowInkContext = createContext<RowInk | undefined>(undefined);

/**
 * Rows in one rounded box. `ink`: the box takes a coloured profile's chip,
 * line and pressed colours, so it belongs to the colours around it instead of
 * a dark block on them (owner, 2026-12-01)
 */
export function RowGroup({ children, ink }: { children: ReactNode; ink?: RowInk }) {
  const { palette } = useTheme();
  return (
    <RowInkContext.Provider value={ink}>
      <View
        style={{
          borderRadius: radii.lg,
          backgroundColor: ink?.fill ?? palette.field,
          borderWidth: ink?.edge ? 1 : 0,
          borderColor: ink?.edge,
          overflow: "hidden",
        }}
      >
        {children}
      </View>
    </RowInkContext.Provider>
  );
}

/**
 * The one list row inside a RowGroup (web phone settings list, SidebarButton
 * `_phone`): 50 px, 14 px side padding, 20 px icon in a 24 px slot, 10 px to
 * a 15/500 label, value and a muted 16 px chevron (or another end icon).
 */
export function GroupRow({
  icon,
  leading,
  label,
  value,
  onPress,
  danger,
  first,
  chevron,
  end,
  testID,
  selected,
  link,
}: {
  icon?: IconName;
  /** a custom start mark (a status dot) in the icon slot */
  leading?: ReactNode;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  first?: boolean;
  chevron?: boolean;
  /** an end icon instead of the chevron (caret-down for an inline menu) */
  end?: IconName;
  testID?: string;
  selected?: boolean;
  /** opens a page outside the app (read as a link) */
  link?: boolean;
}) {
  const { palette } = useTheme();
  const rowInk = useContext(RowInkContext);
  const colour = danger ? palette.danger : (rowInk?.text ?? palette.fg);
  const endIcon = end ?? (chevron ? "caret-right" : undefined);
  return (
    <PressableRow
      testID={testID}
      accessibilityRole={link ? "link" : "button"}
      accessibilityState={selected === undefined ? undefined : { selected }}
      highlight={rowInk?.pressed ?? palette.navSelected}
      onPress={onPress}
      style={{
        minHeight: 50,
        paddingVertical: 12,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: rowInk?.line ?? palette.divider,
        backgroundColor: selected ? palette.navSelected : "transparent",
      }}
    >
      {icon || leading ? (
        <View style={{ width: 24, alignItems: "center", justifyContent: "center" }}>
          {leading ?? <Icon name={icon!} size="lg" color={danger ? palette.danger : (rowInk?.icon ?? palette.iconNeutral)} />}
        </View>
      ) : null}
      <AText variant="bodyTight" weight="medium" color={colour} style={{ flex: 1 }} numberOfLines={1}>
        {label}
      </AText>
      {value ? (
        <AText variant="label" color={rowInk?.muted ?? palette.muted} numberOfLines={1}>
          {value}
        </AText>
      ) : null}
      {endIcon ? <Icon name={endIcon} size="md" color={rowInk?.muted ?? palette.iconMuted} /> : null}
    </PressableRow>
  );
}

/** Centered empty / error message (14/1.6 muted, padding 48 24) */
export function CenterNote({ icon, children }: { icon?: IconName; children: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ paddingVertical: 48, paddingHorizontal: 24, alignItems: "center", gap: 12 }}>
      {icon ? <Icon name={icon} size="xxl" color={palette.muted} /> : null}
      <AText variant="labelLoose" color={palette.muted} style={{ textAlign: "center" }}>
        {children}
      </AText>
    </View>
  );
}

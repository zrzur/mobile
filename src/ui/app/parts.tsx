import { useLingui } from "@lingui/react/macro";
import { router, useCanGoBack, useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { createContext, type ReactNode, useContext, useState } from "react";
import { TextInput, View } from "react-native";

import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";

import { inputDirStyle } from "../kit/bidi";
import { AText } from "../kit/Text";
import { CHROME_MAX_FONT_SCALE, ChromeScale } from "../kit/fontScale";
import { Icon, type IconName } from "../Icon";
import { IconButton } from "../kit/IconButton";
import { PressableRow } from "../kit/Press";
import { radius as radii } from "@/theme/tokens";

import { SCREEN_KINDS } from "./transitions";
import { useInWidePane } from "./useWide";
import { EmptyState } from "../kit/States";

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
  // the desktop's field frame: 14 px at 44 px, 12 px on the 36 px compact box
  const radius = compact ? radii.card : radii.lg;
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
          backgroundColor: palette.input,
          // web: a 2 px focus ring (box-shadow 0 0 0 2px --z-focus)
          borderWidth: focused ? 2 : compact ? 0 : 1,
          borderColor: focused ? palette.focus : palette.fieldBorder,
        }}
      />
      <View style={{ flexShrink: 0 }}>
        <Icon name="magnifying-glass" size={compact ? 20 : 18} color={palette.muted} />
      </View>
      <TextInput
        disableFullscreenUI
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
        <View style={{ flexShrink: 0, marginEnd: -12 }}>
          <IconButton testID={testID ? `${testID}-clear` : undefined} icon="x" size="md" label={t`Clear search`} onPress={() => onChange("")} />
        </View>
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
  // a filled 36 px square in the 44 tap box; the box is pulled in 4 px each side so a row of them stays tight
  return (
    <View style={{ marginHorizontal: -4 }}>
      <IconButton icon={icon} label={label} onPress={onPress} tone={primary ? "primary" : "field"} testID={testID} />
    </View>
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
  dot,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  testID?: string;
  /** a toggle that is on (web toolbar IconButton aria-pressed): the selected fill, a bright icon */
  active?: boolean;
  /** a small accent dot (a filter that is set) */
  dot?: boolean;
}) {
  return <IconButton icon={icon} label={label} onPress={onPress} size={size} active={active} dot={dot} testID={testID} />;
}

/**
 * The Back arrow inside the wide layout's page pane: shown only when there
 * is a page to go back to. A page the side menu opened sits on a tab (an
 * empty "pick a conversation" page) or on nothing, so it gets none, as on
 * the web, where the sidebar is the way between pages.
 */
function PaneBack({ children }: { children: ReactNode }) {
  const route = useRoute();
  // read through hooks, not during render (a stale value, and React Navigation warned on every header)
  const routes = useNavigationState((state) => state?.routes);
  const canGoBack = useCanGoBack();
  const index = routes ? routes.findIndex((r) => r.key === route.key) : -1;
  const previous = index > 0 ? routes?.[index - 1] : undefined;
  // the (app) stack is the only one: the first page in it has nothing behind it
  const show = index < 0 ? canGoBack : !!previous && SCREEN_KINDS[previous.name] !== "tab";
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
          // the desktop's settings box: 16 corners and a 1 px card edge
          borderRadius: radii.box,
          backgroundColor: ink?.fill ?? palette.field,
          borderWidth: 1,
          borderColor: ink?.edge ?? (ink?.fill ? "transparent" : palette.cardBorder),
          overflow: "hidden",
        }}
      >
        {children}
      </View>
    </RowInkContext.Provider>
  );
}

/**
 * The one list row inside a RowGroup, as the desktop's settings row: 52 px,
 * 16 px side padding, 20 px icon in a 24 px slot, 12 px to a 14/500 label,
 * value and a muted 16 px chevron (or another end icon).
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
        // the desktop's settings row: 52 px, 12/16 padding, 12 px gap
        minHeight: 52,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: selected ? palette.navSelected : "transparent",
      }}
    >
      {/* rows part with a hairline inset 16 px from each end (desktop), not a full-width rule */}
      {first ? null : <View pointerEvents="none" style={{ position: "absolute", top: 0, start: 16, end: 16, height: 1, backgroundColor: rowInk?.line ?? palette.borderSubtle }} />}
      {icon || leading ? (
        <View style={{ width: 24, alignItems: "center", justifyContent: "center" }}>
          {leading ?? <Icon name={icon!} size="lg" color={danger ? palette.danger : (rowInk?.icon ?? palette.iconNeutral)} />}
        </View>
      ) : null}
      <AText variant="label" weight="medium" color={colour} style={{ flex: 1 }} numberOfLines={2}>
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
  return <EmptyState icon={icon} text={children} />;
}

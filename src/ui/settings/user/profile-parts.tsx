
import { type ReactNode, useCallback, useEffect, useState } from "react";

import { describeError } from "@/auth/errorText";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { type IconName } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Checkbox } from "@/ui/kit/Checkbox";

import { Tabs } from "@/ui/kit/Tabs";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill as KitPill } from "@/ui/kit/Pill";
import { LoadError as KitLoadError, Loading as KitLoading } from "@/ui/kit/States";

/**
 * Small pieces shared by the Profile, Sessions, Connections, Connected apps
 * and My data pages (web SettingsStatus, outlined/text buttons, pills, tabs).
 */

/** A page's list loading (web: a row saying it loads, no placeholder blocks) */
export function Loading({ testID }: { testID?: string }) {
  return <KitLoading testID={testID} />;
}

/** Web danger row: what failed in red, the server's words under it, Try again at the end */
export function LoadError({ title, error, onRetry, testID }: { title: string; error: unknown; onRetry: () => void; testID?: string }) {
  return <KitLoadError text={title} detail={describeError(error)} onRetry={onRetry} testID={testID} />;
}

/** Outlined sm button (web variant "outlined") */
export function OutlinedButton({
  label,
  onPress,
  disabled,
  busy,
  danger,
  icon,
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
  icon?: IconName;
  testID?: string;
  accessibilityLabel?: string;
}) {
  return <Button label={label} onPress={onPress} variant="outline" size="sm" danger={danger} icon={icon} disabled={disabled} status={busy ? "submitting" : "ready"} testID={testID} accessibilityLabel={accessibilityLabel} />;
}

/** Text sm button (web variant "text") */
export function TextButton({
  label,
  onPress,
  disabled,
  danger,
  icon,
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: IconName;
  testID?: string;
  accessibilityLabel?: string;
}) {
  return <Button label={label} onPress={onPress} variant="text" size="sm" danger={danger} icon={icon} disabled={disabled} testID={testID} accessibilityLabel={accessibilityLabel} />;
}

/** Danger-filled sm button (web variant "error") */
export function DangerButton({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return <Button label={label} onPress={onPress} disabled={disabled} testID={testID} variant="danger" size="sm" />;
}

/** A small status pill next to a title (web SettingsStatus): a 6 px dot and the word on a soft tint of its colour */
export function Pill({ label, tone = "neutral" }: { label: string; tone?: "neutral" | "success" | "accent" | "danger" }) {
  return <KitPill label={label} tone={tone} />;
}

/** Muted small text (notes, footers) */
export function Note({ children, testID }: { children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <AText testID={testID} variant="small" color={palette.muted}>
      {children}
    </AText>
  );
}

/** The web SettingsTabs (the one look lives in userParts) */
export function TabsBar<T extends string>(props: { label: string; tabs: { id: T; title: string }[]; value: T; onChange: (id: T) => void }) {
  return <Tabs {...props} />;
}

/** A tick box row: the kit Checkbox (the whole row is the target) */
export function CheckRow(props: { checked: boolean; onChange: (checked: boolean) => void; label: string; children: ReactNode; disabled?: boolean; first?: boolean; compact?: boolean; testID?: string }) {
  return <Checkbox {...props} />;
}

/** A tappable row with a title, a line under it and a caret (web navigational SettingsRow) */
export function NavRow({
  icon,
  leading,
  title,
  description,
  onPress,
  first,
  danger,
  expanded,
  titleLines = 1,
  testID,
}: {
  icon?: IconName;
  leading?: ReactNode;
  title: string;
  description?: string;
  onPress: () => void;
  first?: boolean;
  danger?: boolean;
  /** collapsible row (web): caret down while closed, up while open */
  expanded?: boolean;
  /** an action that must be read whole wraps instead of ending in "…" */
  titleLines?: number;
  testID?: string;
}) {
  return (
    <ListRow
      first={first}
      icon={icon}
      leading={leading}
      title={title}
      titleLines={titleLines}
      description={description}
      danger={danger}
      chevron={expanded === undefined ? true : expanded ? "up" : "down"}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      testID={testID}
    />
  );
}

/** The empty line inside a row group ("No other device is signed in.") */
export function EmptyRow({ children, icon }: { children: string; icon?: IconName }) {
  return <ListRow first icon={icon} title={children} quiet />;
}

/**
 * Load something once (and again on `reload`): `fetcher` must be stable
 * (useCallback). State changes only inside the promise callbacks.
 */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  useEffect(() => {
    let live = true;
    fetcher()
      .then((data) => live && setState({ data }))
      .catch((error: unknown) => live && setState((s) => ({ ...s, error })));
    return () => {
      live = false;
    };
  }, [fetcher]);
  const reload = useCallback(async () => {
    try {
      const data = await fetcher();
      setState({ data });
    } catch (error) {
      setState((s) => ({ ...s, error }));
    }
  }, [fetcher]);
  const update = useCallback((fn: (data: T | undefined) => T | undefined) => setState((s) => ({ ...s, data: fn(s.data) })), []);
  return { data: state.data, error: state.error, reload, update };
}

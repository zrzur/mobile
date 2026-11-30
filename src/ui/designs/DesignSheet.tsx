/**
 * One community design in a sheet (web Designs.tsx DesignDialog, size sm):
 * its name, who made it, Apply / Remove and Save side by side, and Report
 * on a line of its own. The design page holds the preview and the facts.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { AText, Icon, type IconName, PressScale, SheetModal, haptics } from "@/ui/kit";

import {
  type CommunityCreator,
  type CommunityItem,
  communityApi,
  creatorName,
  hasOpenPage,
} from "./api";
import { DesignsError } from "./Dock";
import { CreatorFace, useEditStyle, useMe } from "./parts";
import { tryOnStore } from "./tryOn";
import type { UserStyle } from "./style";
import { radius } from "@/theme/tokens";

/** The style field a community design wears in */
export const fieldOf = (
  item: Pick<CommunityItem, "kind">,
): "decoration" | "nameplate" | "effect" | "profile_frame" =>
  item.kind === "Nameplate"
    ? "nameplate"
    : item.kind === "Effect"
      ? "effect"
      : item.kind === "Frame"
        ? "profile_frame"
        : "decoration";

/** Wear a design (or take one off with `undefined`) straight away, keeping the rest (web useWearDesign) */
export function useWearDesign() {
  const me = useMe();
  const edit = useEditStyle();
  return async (
    field: ReturnType<typeof fieldOf>,
    ref: string | undefined,
    file?: string,
  ) => {
    const next: UserStyle = {
      ...(me?.style ?? {}),
      [field]: ref,
      [`${field}_file`]: ref ? file : undefined,
    };
    // a new effect is looked up by the server
    if (field === "effect") delete next.effect_file;
    // never before your profile has loaded: the rest of your look would go
    if (!me) return;
    await edit(next);
    // what you try on follows what you now wear
    if (tryOnStore.get().draft)
      tryOnStore.put({
        [field]: ref,
        [`${field}_file`]: ref ? file : undefined,
      });
  };
}

/** "by <name>" with their avatar (web CreatorChip); opens their page, or their profile */
export function CreatorChip({
  creator,
  verbose,
  onPress,
  testID,
}: {
  creator: CommunityCreator;
  verbose?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="link"
      accessibilityHint={t`View profile`}
      onPress={
        onPress ?? (() => router.push(`/profile/${creator._id}` as never))
      }
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        alignSelf: "flex-start",
      }}
    >
      <CreatorFace creator={creator} size={22} />
      <AText
        autoDir
        variant="label"
        weight="semibold"
        color={palette.fg}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        <Trans>
          by{" "}
          <AText variant="label" weight="semibold" color={palette.fg}>
            {creatorName(creator)}
          </AText>
        </Trans>
      </AText>
      {verbose && creator.verified ? (
        <View
          style={{
            height: 24,
            paddingHorizontal: 8,
            borderRadius: radius.sm,
            justifyContent: "center",
            backgroundColor: palette.field,
          }}
        >
          <AText variant="caption" weight="semibold" color={palette.fg2}>
            {t`Verified creator`}
          </AText>
        </View>
      ) : null}
    </PressScale>
  );
}

type SheetProps = {
  onClose: () => void;
  onChanged: () => void;
  onReport: (item: CommunityItem) => void;
};

export function DesignSheet({
  item: given,
  ...props
}: { item: CommunityItem | null } & SheetProps) {
  // the last design stays drawn while the sheet slides away
  const [shown, setShown] = useState(given);
  if (given && given !== shown) setShown(given);
  return (
    <SheetModal
      visible={!!given}
      onClose={props.onClose}
      scroll
      testID="design-sheet"
    >
      {shown ? <SheetBody key={shown._id} given={shown} {...props} /> : null}
    </SheetModal>
  );
}

function SheetBody({
  given,
  onClose,
  onChanged,
  onReport,
}: { given: CommunityItem } & SheetProps) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useMe();
  const wear = useWearDesign();
  const [details, setDetails] = useState<{
    item: CommunityItem;
    creator?: CommunityCreator;
  }>();
  const [favourite, setFavourite] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    let live = true;
    communityApi
      .details(client, given._id)
      .then((answer) => live && setDetails(answer))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [given, client]);

  const item = details?.item ?? given;
  const field = fieldOf(item);
  const ref = `c:${item._id}`;
  const wearing = me?.style[field] === ref;
  const isFavourite = favourite ?? !!item.favourite;
  const creator = details?.creator;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onChanged();
      return true;
    } catch (failure) {
      setError(failure);
      haptics.error();
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16, paddingBottom: 8 }}>
      <AText
        autoDir
        variant="subheadingTight"
        weight="bold"
        color={palette.header}
        accessibilityRole="header"
      >
        {item.name}
      </AText>
      {creator ? (
        <CreatorChip
          creator={creator}
          verbose
          testID="design-sheet-creator"
          onPress={
            hasOpenPage(creator)
              ? () => {
                  onClose();
                  router.push(`/designs/creator/${item.creator_id}` as never);
                }
              : undefined
          }
        />
      ) : null}
      {error ? <DesignsError error={error} /> : null}
      {/* the two things people come here for, side by side, one width */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {wearing ? (
          <SheetButton
            testID="design-sheet-remove"
            label={t`Remove`}
            icon="x"
            disabled={busy || !me}
            onPress={() => void run(() => wear(field, undefined))}
          />
        ) : (
          <SheetButton
            testID="design-sheet-apply"
            label={t`Apply`}
            icon="sparkle"
            primary
            disabled={busy || !me}
            onPress={() =>
              void run(() => wear(field, ref, item.file._id)).then(
                (done) => done && haptics.success(),
              )
            }
          />
        )}
        <SheetButton
          testID="design-sheet-favourite"
          label={isFavourite ? t`Saved` : t`Save`}
          accessibilityLabel={
            isFavourite ? t`Remove from favourites` : t`Add to favourites`
          }
          icon="heart"
          iconColor={isFavourite ? palette.accent : undefined}
          selected={isFavourite}
          light
          onPress={() => {
            const on = !isFavourite;
            setFavourite(on);
            void run(() => communityApi.favourite(client, item._id, on)).then(
              (done) => !done && setFavourite(!on),
            );
          }}
        />
      </View>
      {wearing ? (
        <View
          testID="design-sheet-wearing"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginTop: -6,
          }}
        >
          <Icon name="check" size="sm" color={palette.onlineText} />
          <AText variant="small" color={palette.muted} style={{ flex: 1 }}>
            {t`You're wearing this. Everyone sees it on your profile.`}
          </AText>
        </View>
      ) : null}
      {/* the rarer thing, quiet, on a line of its own under a rule */}
      {item.creator_id !== me?.id ? (
        <View
          style={{
            flexDirection: "row",
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: palette.borderSubtle,
          }}
        >
          <PressScale
            testID="design-sheet-report"
            accessibilityRole="button"
            onPress={() => onReport(item)}
            style={({ pressed }) => ({
              minHeight: 44,
              marginHorizontal: -8,
              paddingHorizontal: 8,
              borderRadius: radius.row,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: pressed ? palette.field : "transparent",
            })}
          >
            <Icon name="flag" size="sm" color={palette.muted} />
            <AText variant="small" weight="semibold" color={palette.muted}>
              {t`Report`}
            </AText>
          </PressScale>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Apply / Remove and Save (web Designs.tsx `Buttons`): one width each,
 * 44 px, a hairline on the raised surface, 15/600; Apply is the fill.
 */
function SheetButton({
  label,
  accessibilityLabel,
  icon,
  iconColor,
  primary,
  selected,
  light,
  disabled,
  onPress,
  testID,
}: {
  label: string;
  accessibilityLabel?: string;
  icon: IconName;
  iconColor?: string;
  primary?: boolean;
  selected?: boolean;
  /** a light tap on press (Save) */
  light?: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  const ink = primary ? palette.onAccent : palette.fg;
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected }}
      aria-pressed={selected}
      haptic={light ? "light" : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        minHeight: 44,
        paddingHorizontal: 16,
        borderRadius: radius.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderWidth: 1,
        borderColor: primary ? "transparent" : palette.borderSubtle,
        backgroundColor: primary
          ? pressed
            ? palette.accentPressed
            : palette.accent
          : pressed
            ? palette.navSelected
            : palette.field,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Icon name={icon} size="md" color={iconColor ?? ink} />
      <AText
        variant="bodyTight"
        weight="semibold"
        color={ink}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {label}
      </AText>
    </PressScale>
  );
}

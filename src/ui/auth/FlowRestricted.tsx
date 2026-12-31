import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import type { AccountRestriction } from "@/auth/flow";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { openExternal } from "../kit/openLink";
import { AuthButton, FlowActions, FlowTitle } from "./parts";
import { AText } from "@/ui/kit/Text";

const SUPPORT = "support@zrzur.com";
const GUIDELINES = "https://zrzur.com/legal/community-guidelines";
const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

/** The date a suspension ends, in the reader's words; nothing when the server sent none or a broken one */
function untilText(locale: string, until?: string): string | undefined {
  const at = until ? new Date(until) : undefined;
  if (!at || Number.isNaN(at.getTime())) return undefined;
  // one unit: the time never breaks away from its "AM" or "م" (web: no-break spaces)
  try {
    return at.toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }).replace(/ /g, " ");
  } catch {
    return at.toLocaleString().replace(/ /g, " ");
  }
}

/** A link inside the help sentence (web: link colour, 600, underlined) */
function MailLink({ href, children }: { href: string; children: string }) {
  const { palette } = useTheme();
  return (
    <AText
      variant="bodyLoose"
      weight="semibold"
      color={palette.link}
      accessibilityRole="link"
      onPress={() => void openExternal(href)}
      style={{ textDecorationLine: "underline" }}
    >
      {children}
    </AText>
  );
}

/**
 * Zrzur's own page for a banned or suspended person who signs in (web
 * FlowRestricted): what happened, the reason they were given, until when,
 * and how to appeal with the reference. It takes the whole sign-in card;
 * "Back to sign in" brings the form back.
 */
export function FlowRestricted({
  restriction,
  onBack,
  onKeep,
}: {
  restriction?: AccountRestriction;
  onBack: () => void;
  /** "Keep my account", for an account its owner asked to delete (Zrzur 26.5) */
  onKeep?: () => Promise<unknown>;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const kind = restriction?.kind ?? "Disabled";
  const until = untilText(i18n.locale, restriction?.until);
  const reference = restriction?.reference;
  const formatUntil = () => until ?? "";
  const [keeping, setKeeping] = useState(false);

  // the person asked to delete this account: when, and a way to keep it (web FlowRestricted)
  if (kind === "DeletionScheduled") {
    const keep = async () => {
      if (keeping || !onKeep) return;
      setKeeping(true);
      try {
        await onKeep();
      } finally {
        setKeeping(false);
      }
    };
    return (
      <>
        <FlowTitle
          subtitle={
            until
              ? t`This account will be deleted on ${formatUntil()}. Keep it, and everything stays as it was.`
              : t`You asked us to delete this account. Keep it, and everything stays as it was.`
          }
        >
          {t`Your account is waiting to be deleted`}
        </FlowTitle>
        <FlowActions back={onBack} backLabel={t`Back to sign in`}>
          <AuthButton status={keeping ? "submitting" : "ready"} onPress={() => void keep()} disabled={!onKeep} testID="restricted-keep">
            {t`Keep my account`}
          </AuthButton>
        </FlowActions>
      </>
    );
  }

  const mail = reference ? `mailto:${SUPPORT}?subject=${encodeURIComponent(`Appeal ${reference}`)}` : `mailto:${SUPPORT}`;
  const label = (text: string) => (
    <AText
      variant="caption"
      weight="semibold"
      color={palette.muted}
      style={{ textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}
    >
      {text}
    </AText>
  );

  return (
    <>
      <FlowTitle
        subtitle={
          kind === "Banned"
            ? t`Zrzur closed this account for breaking the Community Guidelines.`
            : kind === "Suspended"
              ? until
                ? t`You can sign in again on ${formatUntil()}.`
                : t`You can't use Zrzur for a while.`
              : t`This account can't be used right now.`
        }
      >
        {kind === "Banned"
          ? t`Your account is banned`
          : kind === "Suspended"
            ? t`Your account is suspended`
            : t`Your account is closed`}
      </FlowTitle>

      {restriction?.reason || reference ? (
        <View
          testID="restriction-card"
          style={{
            gap: 12,
            padding: 16,
            borderRadius: radius.card,
            backgroundColor: palette.field,
            borderWidth: 1,
            borderColor: palette.borderSubtle,
          }}
        >
          {restriction?.reason ? (
            <View>
              {label(t`Reason`)}
              <AText variant="body" color={palette.fg} autoDir={restriction.reason}>
                {restriction.reason}
              </AText>
            </View>
          ) : null}
          {reference ? (
            <View style={{ alignItems: "flex-start" }}>
              {label(t`Reference`)}
              <Text
                selectable
                style={{
                  fontFamily: MONO,
                  fontSize: 14,
                  color: palette.fg,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: radius.sm,
                  overflow: "hidden",
                  backgroundColor: palette.navHover,
                  writingDirection: "ltr",
                }}
              >
                {reference}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View>
        <AText variant="bodyLoose" color={palette.muted}>
          {restriction?.appealable === false ? (
            <Trans>Questions? Write to <MailLink href={mail}>{SUPPORT}</MailLink>.</Trans>
          ) : reference ? (
            <Trans>Think this is a mistake? Write to <MailLink href={mail}>{SUPPORT}</MailLink> with the reference above. A person reviews every appeal.</Trans>
          ) : (
            <Trans>Think this is a mistake? Write to <MailLink href={mail}>{SUPPORT}</MailLink>. A person reviews every appeal.</Trans>
          )}
        </AText>
        <Pressable
          accessibilityRole="link"
          onPress={() => void openExternal(GUIDELINES)}
          style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 2 }}
        >
          <AText variant="bodyLoose" weight="semibold" color={palette.link} style={{ textDecorationLine: "underline" }}>
            {t`Read the Community Guidelines`}
          </AText>
        </Pressable>
      </View>

      <FlowActions>
        <AuthButton onPress={onBack} testID="restricted-back">
          {t`Back to sign in`}
        </AuthButton>
      </FlowActions>
    </>
  );
}

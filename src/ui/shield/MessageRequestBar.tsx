import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { showToast } from "@/ui/kit/toast";
import { showAppDialog } from "@/ui/kit/appDialog";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { layout, radius } from "@/theme/tokens";
import { AText, Button, Icon } from "@/ui/kit";
import { haptics } from "@/ui/kit/haptics";
import { openExternal } from "@/ui/kit/openLink";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ReportFlow";

import { acceptRequest, useUnder18 } from "./store";
import { isolateWithin } from "@/ui/kit/bidi";

/** Where Zrzur Shield's safety tips are (the Community Guidelines) */
export const SAFETY_TIPS_URL = "https://zrzur.com/legal/community-guidelines";

/**
 * Zrzur Shield above the message box of a message request (web
 * MessageRequestBanner): someone who isn't your friend started this
 * conversation. Accept moves it to the direct messages; Block, Report and
 * Ignore are always at hand. Under 18 it is the safety alert: be careful,
 * with a link to the safety tips. It only shields the reader: nothing is
 * said to the other person.
 */
export function MessageRequestBanner({
  name,
  minor,
  busy,
  onAccept,
  onBlock,
  onReport,
  onIgnore,
}: {
  name: string;
  minor: boolean;
  busy?: "accept" | "block" | "ignore";
  onAccept: () => void;
  onBlock: () => void;
  onReport: () => void;
  onIgnore: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  // the product name isolated, so an Arabic heading reads from the right though it starts with Latin letters
  const title = isolateWithin(minor ? t`Zrzur Shield: you haven't talked with this person before` : t`Zrzur Shield: message request`, "Zrzur Shield");
  const text = minor
    ? t`Be careful with links and never share personal information or photos.`
    : t`You and ${name} aren't friends. Accept to move this conversation to your direct messages.`;
  return (
    <View
      testID="message-request"
      accessibilityLabel={t`Message request`}
      style={{
        gap: 12,
        marginHorizontal: layout.gutter,
        marginBottom: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: radius.card,
        backgroundColor: palette.field,
      }}
    >
      <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name="shield-check" size="xxl" color={palette.accentText} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AText variant="body" weight="semibold" color={palette.fg} accessibilityRole="header">
            {title}
          </AText>
          <AText variant="small" color={palette.fg2}>
            {text}
          </AText>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Button testID="message-request-accept" size="md" label={t`Accept`} status={busy === "accept" ? "submitting" : "ready"} disabled={!!busy} onPress={onAccept} />
        <Button testID="message-request-block" size="md" variant="tonal" label={t`Block`} status={busy === "block" ? "submitting" : "ready"} disabled={!!busy} onPress={onBlock} />
        <Button testID="message-request-report" size="md" variant="tonal" label={t`Report`} disabled={!!busy} onPress={onReport} />
        <Button testID="message-request-ignore" size="md" variant="tonal" label={t`Ignore`} status={busy === "ignore" ? "submitting" : "ready"} disabled={!!busy} onPress={onIgnore} />
        {minor ? <Button testID="message-request-tips" size="md" variant="outline" label={t`Safety tips`} onPress={() => void openExternal(SAFETY_TIPS_URL)} /> : null}
      </View>
    </View>
  );
}

/** The banner for a conversation: what each button does (web MessageRequestBar) */
export function MessageRequestBar({ channel }: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const minor = useUnder18();
  const [busy, setBusy] = useState<"accept" | "block" | "ignore">();
  const [report, setReport] = useState<ReportSpec | null>(null);
  const person = useFields(channel, (c) => ({ id: c.recipient?.id, name: c.recipient?.displayName ?? c.recipient?.username ?? "" }));
  const run = async (what: "accept" | "block" | "ignore", work: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await work();
      haptics.success();
      return true;
    } catch (err) {
      haptics.error();
      showToast(describeError(err), "error");
      return false;
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <>
      <MessageRequestBanner
        name={person?.name ?? ""}
        minor={minor}
        busy={busy}
        onAccept={() => void run("accept", () => acceptRequest(client, channel.id))}
        onBlock={() => {
          // asks first, as Block in the profile menu does
          const who = person?.name ?? "";
          showAppDialog({
            title: t`Block ${who}?`,
            text: t`They won't be able to message you or send you friend requests, and their messages will be hidden. You can unblock them later.`,
            confirm: t`Block`,
            cancel: t`Cancel`,
            danger: true,
            onConfirm: () => void run("block", async () => channel.recipient?.blockUser()),
          });
        }}
        onReport={() => person?.id && setReport({ kind: "User", id: person.id, label: person.name })}
        onIgnore={() =>
          void run("ignore", () => channel.delete()).then((done) => {
            if (!done) return;
            if (router.canGoBack()) router.back();
            else router.replace("/home");
          })
        }
      />
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </>
  );
}

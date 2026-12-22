import { useLingui } from "@lingui/react/macro";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { errorDetails, errorText } from "@/auth/errorText";
import { toAuthError } from "@/auth/flow";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { ErrorBox } from "@/ui/auth/parts";
import { botDmsOn, openBotConversation } from "@/ui/botdm/botLinks";
import { discoverApi } from "@/ui/discover/api";
import { BotDetailBody } from "@/ui/discover/BotDetail";
import { type Listing, fromBot } from "@/ui/discover/logic";
import { useCdn } from "@/ui/invite/media";
import { AText, Button, Icon, ScreenHeader, Skeleton } from "@/ui/kit";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ReportFlow";

type Load = { state: "loading" } | { state: "missing" } | { state: "failed"; error: ReturnType<typeof toAuthError> } | { state: "ready"; item: Listing };

/**
 * A listed bot's own page (web: discover/Detail at /discover/bots/{id}, 11-27),
 * laid out like a listed server's page: banner, avatar and name, what it
 * says, the facts, then the ways in fixed to the foot of the screen: Add to
 * server, and Message when bots can be written to in DMs here.
 */
export default function DiscoverBotPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const botId = String(id ?? "");
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useClient();
  const cdn = useCdn();
  const [tick, setTick] = useState(0);
  const key = `${botId}#${tick}`;
  const [answer, setAnswer] = useState<{ key: string; load: Load }>();
  const load: Load = answer?.key === key ? answer.load : { state: "loading" };
  const [report, setReport] = useState<ReportSpec | null>(null);
  const [busy, setBusy] = useState(false);
  const [messageError, setMessageError] = useState<ReturnType<typeof toAuthError> | null>(null);

  useEffect(() => {
    let alive = true;
    discoverApi
      .bot(client, botId)
      .then((data) => alive && setAnswer({ key, load: { state: "ready", item: fromBot(data) } }))
      .catch((err) => {
        if (!alive) return;
        const error = toAuthError(err);
        setAnswer({ key, load: error.type === "NotFound" ? { state: "missing" } : { state: "failed", error } });
      });
    return () => {
      alive = false;
    };
  }, [client, botId, key]);

  const item = load.state === "ready" ? load.item : undefined;

  /** The conversation with the bot, Start waiting in it (web: messageBot) */
  async function message() {
    setBusy(true);
    setMessageError(null);
    try {
      const to = await openBotConversation(client, botId);
      if ("person" in to) router.push(`/profile/${to.person}` as never);
      else router.push({ pathname: "/channel/[id]", params: { id: to.channelId } });
    } catch (err) {
      setMessageError(toAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <ScreenHeader back>
      <AText autoDir={item?.name} variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }}>
        {item?.name ?? t`Discover`}
      </AText>
    </ScreenHeader>
  );

  if (!item) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        {header}
        {load.state === "loading" ? (
          <View testID="discover-bot-loading">
            <View style={{ height: 140, backgroundColor: palette.field }} />
            <View style={{ padding: 16, gap: 12 }}>
              <Skeleton width="60%" height={28} />
              <Skeleton width="90%" height={16} />
              <Skeleton width="80%" height={16} />
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }} testID={`discover-bot-${load.state}`}>
            <Icon name={load.state === "missing" ? "robot" : "warning-circle"} size="empty" color={palette.muted} />
            <AText variant="subheadingTight" weight="bold" color={palette.header} style={{ alignSelf: "stretch", textAlign: "center" }}>
              {load.state === "missing" ? t`This bot isn't on Discover.` : t`This page couldn't be loaded right now.`}
            </AText>
            {load.state === "missing" ? (
              <AText variant="label" color={palette.fg2} style={{ alignSelf: "stretch", textAlign: "center" }}>
                {t`Its owner may have taken it off, or the link is mistyped.`}
              </AText>
            ) : load.state === "failed" && load.error.type !== "Network" ? (
              <ErrorBox message={errorText(i18n, load.error)} details={errorDetails(load.error)} />
            ) : null}
            {load.state === "missing" ? (
              <Button variant="tonal" label={t`Browse Discover`} onPress={() => router.replace("/discover")} />
            ) : (
              <Button variant="tonal" label={t`Try again`} onPress={() => setTick((n) => n + 1)} />
            )}
          </View>
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      {header}
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} testID="bot-detail">
        <BotDetailBody listing={item} cdn={cdn} onReport={(bot) => setReport({ kind: "DiscoverBot", id: bot.id, label: bot.name })} />
      </ScrollView>

      {/* the ways in, fixed to the foot of the screen */}
      <View style={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: 12 + insets.bottom, gap: 8, borderTopWidth: 1, borderTopColor: palette.borderSoft, backgroundColor: palette.frame }}>
        {messageError ? <ErrorBox message={errorText(i18n, messageError)} details={errorDetails(messageError)} /> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button fill testID="bot-add" icon="plus" label={t`Add to server`} disabled={busy} onPress={() => router.push({ pathname: "/bot/[id]", params: { id: item.id } })} />
          </View>
          {botDmsOn(client) ? (
            <View style={{ flex: 1 }}>
              <Button fill variant="tonal" testID="discover-message-bot" icon="chat-circle" label={t`Message`} status={busy ? "submitting" : "ready"} onPress={() => void message()} />
            </View>
          ) : null}
        </View>
      </View>
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </SafeAreaView>
  );
}

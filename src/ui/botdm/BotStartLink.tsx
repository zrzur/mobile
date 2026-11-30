import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorDetails, errorText } from "@/auth/errorText";
import { type AuthError, toAuthError } from "@/auth/flow";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { ErrorBox } from "@/ui/auth/parts";
import { AText, ScreenHeader } from "@/ui/kit";

import { openBotConversation, startOf } from "./botLinks";

/**
 * A bot link with `?start` (web: redirects bot-start): the conversation with
 * the bot opens with Start waiting and the link's payload; the id of a person
 * opens their profile, never a conversation.
 */
export function BotStartLink({ id, start }: { id: string; start: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [failed, setFailed] = useState<AuthError | null>(null);

  useEffect(() => {
    let alive = true;
    const payload = startOf({ start })?.payload;
    openBotConversation(client, id, payload)
      .then((to) => {
        if (!alive) return;
        if ("person" in to) router.replace(`/profile/${to.person}` as never);
        else router.replace({ pathname: "/channel/[id]", params: { id: to.channelId } });
      })
      .catch((err) => alive && setFailed(toAuthError(err)));
    return () => {
      alive = false;
    };
  }, [client, id, start]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }}>
          {t`Message`}
        </AText>
      </ScreenHeader>
      <View testID="bot-start-link" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
        {failed ? <ErrorBox message={errorText(i18n, failed)} details={errorDetails(failed)} /> : <ActivityIndicator color={palette.muted} />}
      </View>
    </SafeAreaView>
  );
}

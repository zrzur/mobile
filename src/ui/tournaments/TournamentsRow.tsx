import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import type { ComponentType } from "react";
import { useEffect } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import type { PinnedRowProps } from "@/ui/server/PinnedRows";

import { fetchServerTournaments } from "./api";
import { useCanManage } from "./hooks";
import { listTab, visibleTo } from "./logic";
import { useServerLoaded, useServerTournaments } from "./store";

/**
 * "Tournaments" above the channels while tournaments are on in the server
 * (proposal 0006): how many are planned, and a live dot while one runs.
 * The row itself is the channel list's pinned row, passed in.
 */
export function TournamentsRow({ serverId, Row }: { serverId: string; Row: ComponentType<PinnedRowProps> }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const loaded = useServerLoaded(serverId);
  const manage = useCanManage(serverId);
  const all = useServerTournaments(serverId);
  useEffect(() => {
    // once per server; the gateway keeps the list current afterwards
    if (!loaded) void fetchServerTournaments(client, serverId).catch(() => undefined);
  }, [client, serverId, loaded]);
  const shown = all.filter((x) => visibleTo(x, manage));
  const live = shown.some((x) => listTab(x.status) === "live");
  const upcoming = shown.filter((x) => listTab(x.status) === "upcoming").length;
  return (
    <Row
      testID="tournaments-link"
      icon="game-controller"
      label={t`Tournaments`}
      onPress={() => router.push({ pathname: "/tournaments/[serverId]", params: { serverId } })}
      aside={
        live ? (
          <View testID="tournaments-live" accessibilityLabel={t`A tournament is live`} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 20, borderRadius: radius.full, backgroundColor: palette.field }}>
            <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.online }} />
            <AText variant="caption" weight="bold" color={palette.onlineText}>
              {t({ message: "Live", context: "tournament status" })}
            </AText>
          </View>
        ) : upcoming ? (
          <View testID="tournaments-count" style={{ minWidth: 20, height: 20, paddingHorizontal: 8, borderRadius: radius.full, backgroundColor: palette.field, alignItems: "center", justifyContent: "center" }}>
            <AText variant="caption" weight="bold" color={palette.fg}>
              {String(upcoming)}
            </AText>
          </View>
        ) : null
      }
    />
  );
}

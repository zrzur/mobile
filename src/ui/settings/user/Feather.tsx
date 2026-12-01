import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { longDate } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup, SearchField } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { textMatches } from "@/ui/find/fold";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { SheetModal } from "@/ui/kit/Sheet";
import { compareNames } from "@/ui/profile/logic";

import { ControlRow, InlineError, SettingsPage, SettingsSection, SmallButton, Toggle } from "../parts";
import { type BillingOverview, type FeatherItem, featherList, plusActive, useBilling } from "./billing";
import { LoadLine } from "./userParts";

type Api = {
  patch(path: string, body: unknown): Promise<unknown>;
  post(path: string, body: unknown): Promise<unknown>;
};

/**
 * Zrzur Plus and your Feathers (web Subscriptions), status only on the
 * phone: what you have, who gave it, when it ends, the badge, and where your
 * Feathers sit. No prices and nothing to buy, renew or cancel here, and no
 * way to a store or a payment page (app store rules). Placing a Feather
 * costs nothing, so Place, Move and Take off are here.
 *
 * (In English the msgid "Zrzur Feather" reads "Zrzur Plus" and "Wings"
 * reads "Feathers": the catalog keeps the old ids.)
 */
export function FeatherPage() {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const billing = useBilling(client);
  const { plans, overview } = billing;
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [moving, setMoving] = useState<FeatherItem>();
  const [now] = useState(() => Date.now());

  const plus = overview?.plus ?? undefined;
  const active = plusActive(plans, overview, now);
  const feathers = featherList(plans, overview, now);
  const date = (iso: string | null | undefined) => (iso ? longDate(new Date(iso), i18n.locale) : "");
  const giverName = (() => {
    if (plus?.source.type !== "Gift") return t`a friend`;
    const giver = client.users.get(plus.source.from);
    return giver?.displayName ?? giver?.username ?? t`a friend`;
  })();
  const api = client.api as unknown as Api;

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(undefined);
    try {
      billing.store((await action()) as BillingOverview);
      return true;
    } catch (err) {
      setError(describeError(err));
      return false;
    } finally {
      setPending(false);
    }
  }

  const badgeRow = overview ? (
    <ControlRow
      icon="eye-slash"
      title={t`Show Feather badge`}
      description={t`The Feather badge next to your name on your profile.`}
      control={<Toggle label={t`Show Feather badge`} value={!overview.hide_badge} disabled={pending} onChange={(show) => void run(() => api.patch("/billing/plus", { hide_badge: !show }))} testID="feather-badge" />}
    />
  ) : null;

  const plusDescription = (() => {
    if (!plus) return "";
    switch (plus.source.type) {
      case "Gift":
        return t`Gift from ${giverName}. Ends on ${date(plus.current_period_end)}, nothing renews.`;
      case "Prepaid":
        return t`Paid for a year. Ends on ${date(plus.current_period_end)}, nothing renews.`;
      case "Grant":
        return t`Given by Zrzur. Ends on ${date(plus.current_period_end)}, nothing renews.`;
      default:
        return plus.cancel_at_period_end ? t`Cancelled. You keep Feather until ${date(plus.current_period_end)}.` : t`Renews on ${date(plus.current_period_end)}`;
    }
  })();

  const plusSection = overview ? (
    <SettingsSection title={t`Zrzur Feather`}>
      <RowGroup>
        {active && plus && plusActiveSubscription(plus, now) ? (
          <>
            <ControlRow first icon="seal" title={t`Zrzur Feather`} description={plusDescription} control={null} />
            {plus.source.type === "Gift" && plus.source.note ? <ControlRow icon="gift" title={t`Note from ${giverName}`} description={`“${plus.source.note}”`} control={null} /> : null}
            {badgeRow}
          </>
        ) : overview.staff ? (
          <>
            <ControlRow first icon="seal" title={t`Zrzur Feather`} description={t`Comes with your Zrzur Staff badge. Free, nothing to pay and nothing renews.`} control={null} />
            {badgeRow}
          </>
        ) : (
          <ControlRow first icon="seal" title={t`You don't have Feather`} control={null} />
        )}
      </RowGroup>
    </SettingsSection>
  ) : null;

  const feathersSection = overview ? (
    <SettingsSection title={t`Wings`} description={t`Each Wing counts towards a server's level. Move them any time; they leave a server with you.`}>
      <RowGroup>
        {feathers.length === 0 ? (
          <ControlRow first icon="lightning" title={t`No Wings yet`} control={null} />
        ) : (
          feathers.map((item, i) => {
            const server = item.server_id ? client.servers.get(item.server_id) : undefined;
            return (
              <View key={item._id} testID={`feather-${item._id}`} style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: palette.borderSubtle }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  {server ? <Avatar url={server.iconURL} name={server.name} size={28} square /> : <Icon name="lightning" size="lg" color={palette.iconNeutral} />}
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText autoDir variant="label" weight="medium" color={palette.fg} numberOfLines={1}>
                      {server ? server.name : t`Not on a server yet`}
                    </AText>
                    <AText variant="small" color={palette.muted}>
                      {item.source === "Plus"
                        ? t`Included with Feather`
                        : item.source === "Grant"
                          ? t`Given by Zrzur. Ends on ${date(item.current_period_end)}, nothing renews.`
                          : item.cancel_at_period_end
                            ? t`Cancelled, ends on ${date(item.current_period_end)}`
                            : t`Renews on ${date(item.current_period_end)}`}
                    </AText>
                  </View>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingStart: 40 }}>
                  <SmallButton label={item.server_id ? t`Move` : t`Place`} disabled={pending} onPress={() => setMoving(item)} testID={`feather-place-${item._id}`} />
                  {item.server_id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      label={t`Take off`}
                      disabled={pending}
                      onPress={() => void run(() => api.patch(`/billing/supercharges/${encodeURIComponent(item._id)}`, { unplace: true }))}
                      testID={`feather-unplace-${item._id}`}
                    />
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </RowGroup>
    </SettingsSection>
  ) : null;

  return (
    <SettingsPage title={t`Zrzur Feather`} testID="user-feather">
      <LoadLine state={billing.state} error={billing.state === "error" ? describeError(billing.error) : undefined} onRetry={billing.reload} />
      <InlineError message={error} />
      {billing.state === "ready" && !overview ? (
        <RowGroup>
          <ControlRow first icon="seal" title={t`You don't have Feather`} control={null} />
        </RowGroup>
      ) : null}
      {plusSection}
      {feathersSection}
      {billing.state === "ready" ? (
        <View style={{ flexDirection: "row" }}>
          <Button variant="tonal" size="sm" label={t`Refresh`} disabled={pending} onPress={billing.reload} testID="feather-refresh" />
        </View>
      ) : null}
      <PlaceSheet
        item={moving}
        onClose={() => setMoving(undefined)}
        onPlace={(item, server) => run(() => api.post("/billing/supercharges", { server, supercharge: item._id }))}
        pending={pending}
        error={error}
      />
    </SettingsPage>
  );
}

/** A Plus subscription running now (staff Plus can stand without one) */
function plusActiveSubscription(plus: { current_period_end: string }, now: number) {
  return new Date(plus.current_period_end).getTime() > now;
}

/** Put a Feather on a server you're in, or move it (web MoveSupercharge) */
function PlaceSheet({ item, onClose, onPlace, pending, error }: { item?: FeatherItem; onClose: () => void; onPlace: (item: FeatherItem, server: string) => Promise<boolean>; pending: boolean; error?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [filter, setFilter] = useState("");
  const [target, setTarget] = useState<string>();
  const all = useSolid(useCallback(() => client.servers.toList() as Server[], [client]));
  const servers = useMemo(
    () =>
      (all ?? [])
        .filter((server) => server.id !== item?.server_id)
        .filter((server) => textMatches(server.name, filter.trim()))
        .sort((a, b) => compareNames(a.name, b.name)),
    [all, item?.server_id, filter],
  );
  const close = () => {
    setFilter("");
    setTarget(undefined);
    onClose();
  };
  return (
    <SheetModal visible={!!item} onClose={close} testID="feather-place-sheet" handleOnly maxShare={0.88} panelStyle={{ padding: 16, paddingTop: 24, gap: 12 }}>
      <AText variant="subheading" weight="bold" color={palette.header} accessibilityRole="header">
        {item?.server_id ? t`Move wing` : t`Give wing`}
      </AText>
      <AText variant="small" color={palette.muted}>
        {t`Pick a server you're in.`}
      </AText>
      <View style={{ flexDirection: "row" }}>
        <SearchField value={filter} onChange={setFilter} placeholder={t`Search servers`} testID="feather-place-search" />
      </View>
      <ScrollView accessibilityRole="radiogroup" accessibilityLabel={t`Servers`} style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
        {servers.length === 0 ? (
          <AText variant="small" color={palette.muted} style={{ paddingVertical: 12 }}>
            {t`No servers to show.`}
          </AText>
        ) : (
          servers.map((server) => {
            const on = target === server.id;
            return (
              <Pressable
                key={server.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setTarget(server.id)}
                testID={`feather-place-server-${server.id}`}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 8, borderRadius: radius.row, backgroundColor: on ? palette.navSelected : "transparent" }}
              >
                <Avatar url={server.iconURL} name={server.name} size={28} square />
                <AText autoDir variant="label" weight="medium" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
                  {server.name}
                </AText>
                {on ? <Icon name="check" size="md" color={palette.accentText} /> : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <InlineError message={error} />
      <View style={{ gap: 8 }}>
        <Button label={t`Give`} variant="primary" fill disabled={!target || pending} status={pending ? "submitting" : "ready"} onPress={() => item && target && void onPlace(item, target).then((done) => done && close())} testID="feather-place-give" />
        <Button label={t`Cancel`} variant="tonal" fill onPress={close} />
      </View>
    </SheetModal>
  );
}

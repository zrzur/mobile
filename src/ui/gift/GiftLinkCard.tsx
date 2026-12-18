import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon } from "@/ui/Icon";
import { Button, Card } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";
import { loadBilling } from "@/ui/settings/user/billing";

import { type GiftCode, type GiftItem, fetchGift, giftLine, redeemGift } from "./gifts";

/**
 * Card for a gift link (web GiftLink, Zrzur 26.5): what it gives, from whom,
 * and Redeem. A used or refunded link says so; the buyer sees their own link
 * as waiting. Shown for a message that is nothing but the link, and on the
 * gift's own page.
 */
/** What a gift link gives, in words ("Zrzur Plus, 1 month") */
export function useGiftName() {
  const { t } = useLingui();
  return (item: GiftItem) => {
    const length = item.months === 12 ? t`1 year` : item.months === 1 ? t`1 month` : t`${item.months} months`;
    if (item.type === "Plus") return t`Zrzur Feather, ${length}`;
    return item.count === 1 ? t`1 Wing, ${length}` : t`${item.count} Wings, ${length}`;
  };
}

export const GiftLinkCard = memo(function GiftLinkCard({ code }: { code: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  // what was loaded, and for which code: another code shows "Loading…" again
  const [loaded, setLoaded] = useState<{ code: string; gift?: GiftCode; missing?: boolean }>();
  const gift = loaded?.code === code ? loaded.gift : undefined;
  const missing = loaded?.code === code && !!loaded.missing;
  const setGift = (next: GiftCode) => setLoaded({ code, gift: next });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    fetchGift(client.api, code).then(
      (answer) => live && setLoaded({ code, gift: answer }),
      () => live && setLoaded({ code, missing: true }),
    );
    return () => {
      live = false;
    };
  }, [client, code]);

  const name = useGiftName();

  const redeem = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      setGift(await redeemGift(client.api, code));
      // the Feather and Wings pages show what was given
      void loadBilling(client, true).catch(() => {});
    } catch (err) {
      setError(describeError(err));
      void fetchGift(client.api, code).then(setGift, () => {});
    } finally {
      setBusy(false);
    }
  };

  if (!gift) {
    return (
      <Card testID="gift-link-card" padding={12} style={{ maxWidth: 420, marginVertical: 4 }}>
        {missing ? (
          <View style={{ gap: 2 }}>
            <AText variant="body" weight="semibold" color={palette.fg}>
              {t`Gift link`}
            </AText>
            <AText variant="small" color={palette.muted}>
              {t`This gift link doesn't exist.`}
            </AText>
          </View>
        ) : (
          <AText variant="small" color={palette.muted}>
            {t`Loading…`}
          </AText>
        )}
      </Card>
    );
  }

  const giver = client.users.get(gift.from)?.displayName ?? "";
  const line = giftLine(gift, me);
  return (
    <Card testID="gift-link-card" padding={12} style={{ maxWidth: 420, marginVertical: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 40, alignItems: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="gift" size="hero" color={palette.accentText} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AText variant="body" weight="semibold" color={palette.fg} numberOfLines={1}>
            {name(gift.item)}
          </AText>
          <AText autoDir variant="small" color={palette.muted} numberOfLines={2}>
            {line === "refunded"
              ? t`This gift was refunded.`
              : line === "redeemedByYou"
                ? t`You redeemed this gift.`
                : line === "redeemed"
                  ? t`Someone redeemed this gift already.`
                  : line === "yours"
                    ? t`Your gift, waiting to be redeemed`
                    : t`A gift from ${giver}`}
          </AText>
          {gift.note && gift.state === "Open" ? (
            <AText autoDir variant="small" color={palette.fg2} numberOfLines={2}>
              “{gift.note}”
            </AText>
          ) : null}
        </View>
      </View>
      {gift.state === "Open" ? (
        <Button testID="gift-redeem" fill label={t`Redeem`} status={busy ? "submitting" : "ready"} onPress={() => void redeem()} />
      ) : null}
      {error ? (
        <AText variant="small" color={palette.danger} accessibilityRole="alert">
          {error}
        </AText>
      ) : null}
    </Card>
  );
});

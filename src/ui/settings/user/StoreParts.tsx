/**
 * Buying through the App Store / Google Play (proposal 0049): the Plus offer,
 * the gift link, and the footer every page that sells has (restore, what
 * renews and how to cancel, the terms). Prices are the store's own, in the
 * buyer's currency; the phone never shows a web price or a link to buy on
 * the website (store rules).
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useGiftName } from "@/ui/gift/GiftLinkCard";
import { type GiftCode, fetchMyGifts, giftLine, myGiftList } from "@/ui/gift/gifts";
import { shareText } from "@/ui/kit/share";

import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { openExternal } from "@/ui/kit/openLink";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";

import { ControlRow, SettingsSection } from "../parts";
import { buyState, manageHere, PRIVACY_URL, TERMS_URL } from "./store";
import type { useStore } from "./storeIap";

type Store = ReturnType<typeof useStore>;

/** The store's name as people know it (brand names, not translated) */
export const storeLabel = (store: Store["store"]) => (store === "apple" ? "App Store" : "Google Play");

/** Get Plus, or where the running one is managed */
export function PlusOffer({ shop, hasPlus }: { shop: Store; hasPlus: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { offer, products, store, busy } = shop;
  if (shop.state !== "ready" || !offer) return null;
  if (manageHere(offer, store)) {
    const name = storeLabel(store);
    return (
      <RowGroup>
        <ListRow
          first
          icon="seal"
          title={t`Manage subscription`}
          description={t`Your Plus renews through ${name}. Cancel or change it there.`}
          chevron="external"
          wrap
          onPress={shop.manage}
          accessibilityRole="link"
          testID="store-manage-plus"
        />
      </RowGroup>
    );
  }
  const state = buyState(offer, "plus", store);
  if (state === "elsewhere") {
    return (
      <RowGroup>
        <ControlRow first icon="info" title={t`Your Plus renews where you bought it`} description={t`Manage or cancel it there. Buying it again here would charge you twice.`} control={null} />
      </RowGroup>
    );
  }
  if (state !== "buy" || hasPlus) return null;
  const price = products[offer.plus]?.displayPrice;
  if (!price) return null;
  return (
    <Card testID="store-plus-offer">
      <View style={{ gap: 4 }}>
        <AText variant="label" weight="semibold" color={palette.fg}>
          {t`Get Zrzur Plus`}
        </AText>
        <AText variant="small" color={palette.muted}>
          {t`Bigger uploads, more servers, the Plus badge and a Feather to give a server. ${price} a month.`}
        </AText>
      </View>
      <Button
        label={t`Subscribe for ${price} a month`}
        variant="primary"
        fill
        status={busy === "plus" ? "submitting" : "ready"}
        disabled={!!busy}
        onPress={() => void shop.buy("plus")}
        testID="store-buy-plus"
      />
    </Card>
  );
}

/** Give this server a Feather (the server's Feathers page) */
export function ServerFeatherOffer({ shop, server }: { shop: Store; server: string }) {
  const { t } = useLingui();
  const { offer, products, store, busy } = shop;
  if (shop.state !== "ready" || buyState(offer, "feathers", store) !== "buy" || !offer) return null;
  const price = products[offer.feathers]?.displayPrice;
  if (!price) return null;
  return (
    <SettingsSection title={t`Give a Feather`} description={t`Your Feather counts towards this server's level for everyone. Move it to another server any time.`}>
      <View style={{ flexDirection: "row" }}>
        <Button
          label={t`Give a Feather for ${price} a month`}
          variant="primary"
          size="sm"
          icon="lightning"
          status={busy === "feathers" ? "submitting" : "ready"}
          disabled={!!busy}
          onPress={() => void shop.buy("feathers", server)}
          testID="store-give-feather"
        />
      </View>
    </SettingsSection>
  );
}

/** A month of Plus as a link to send a friend */
export function GiftOffer({ shop }: { shop: Store }) {
  const { t } = useLingui();
  const { offer, products, store, busy } = shop;
  if (shop.state !== "ready" || buyState(offer, "gift", store) !== "buy" || !offer) return null;
  const price = products[offer.gift_plus_month]?.displayPrice;
  if (!price) return null;
  return (
    <SettingsSection title={t`Give Plus`} description={t`A month of Zrzur Plus as a link you send to a friend. It works once; nothing renews.`}>
      <View style={{ flexDirection: "row" }}>
        <Button
          label={t`Buy a gift link for ${price}`}
          variant="tonal"
          size="sm"
          icon="gift"
          status={busy === "gift" ? "submitting" : "ready"}
          disabled={!!busy}
          onPress={() => void shop.buy("gift")}
          testID="store-buy-gift"
        />
      </View>
    </SettingsSection>
  );
}

/**
 * The gift links you bought, to share again (open ones first, then the
 * last few used ones). Loads again after each purchase ends.
 */
export function GiftLinks({ shop }: { shop: Store }) {
  const { t } = useLingui();
  const client = useClient();
  const me = useSelfId();
  const name = useGiftName();
  const [gifts, setGifts] = useState<GiftCode[]>([]);
  const settled = !shop.busy;
  useEffect(() => {
    if (!settled) return;
    let live = true;
    fetchMyGifts(client.api).then(
      (list) => live && Array.isArray(list) && setGifts(myGiftList(list)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [client, settled]);
  if (!gifts.length) return null;
  return (
    <SettingsSection title={t`Your gift links`}>
      <RowGroup>
        {gifts.map((gift, i) => {
          const line = giftLine(gift, me);
          const open = gift.state === "Open";
          return (
            <ListRow
              key={gift.code}
              first={i === 0}
              icon="gift"
              title={name(gift.item)}
              description={
                line === "refunded" ? t`This gift was refunded.` : line === "yours" ? t`Your gift, waiting to be redeemed` : t`Someone redeemed this gift already.`
              }
              end={open ? <ShareMark /> : undefined}
              disabled={!open}
              onPress={open ? () => void shareText({ message: gift.url, url: gift.url }) : undefined}
              accessibilityHint={open ? t`Share` : undefined}
              testID={`gift-link-${gift.code}`}
            />
          );
        })}
      </RowGroup>
    </SettingsSection>
  );
}

function ShareMark() {
  const { palette } = useTheme();
  return <Icon name="share-network" size="md" color={palette.iconMuted} />;
}

/** Restore, what renews and how to cancel, and the terms */
export function StoreFooter({ shop }: { shop: Store }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  if (shop.state !== "ready" || !shop.offer?.open || !shop.store) return null;
  const name = storeLabel(shop.store);
  return (
    <View style={{ gap: 12 }} testID="store-footer">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button
          label={t`Restore purchases`}
          variant="tonal"
          size="sm"
          status={shop.busy === "restore" ? "submitting" : "ready"}
          disabled={!!shop.busy}
          onPress={() => void shop.restore()}
          testID="store-restore"
        />
      </View>
      <AText variant="small" color={palette.muted}>
        {t`Payment goes through ${name}. Plus and Feathers renew every month at the price shown until you cancel; cancel any time in your ${name} subscriptions, and it ends with the month you paid for.`}
      </AText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        <Button label={t`Terms for paid services`} variant="text" size="sm" onPress={() => void openExternal(TERMS_URL)} testID="store-terms" />
        <Button label={t`Privacy Policy`} variant="text" size="sm" onPress={() => void openExternal(PRIVACY_URL)} testID="store-privacy" />
      </View>
    </View>
  );
}

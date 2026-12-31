/**
 * The App Store / Google Play side of buying (proposal 0049), on expo-iap.
 * `store.ts` has the pure parts; this file talks to the store module.
 *
 * A purchase is finished at the store only after the server took it, so a
 * purchase the app could not report stays at the store and is reported
 * again (`recoverStorePurchases`, on the next start or Restore purchases).
 */
import { t } from "@lingui/core/macro";
import type { Client } from "@zrzur/sdk/solid";
import {
  deepLinkToSubscriptions,
  endConnection,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  isUserCancelledError,
  type Purchase,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
} from "expo-iap";
import { useCallback, useEffect, useRef, useState } from "react";

import { useClient } from "@/client/ClientProvider";
import { showError, showToast } from "@/ui/kit/toast";

import { SUBSCRIPTIONS_ON_PHONE } from "./billing";
import {
  fetchOffer,
  isSubscription,
  itemOf,
  productId,
  purchaseReference,
  reportPurchase,
  type StoreItem,
  type StoreName,
  type StoreOffer,
  storeName,
} from "./store";

/** The Android package, for the store's own subscription page */
const PACKAGE = "cc.zrzur.app";

/** A product as the store shows it: its price in the buyer's currency */
export type StoreProduct = { id: string; displayPrice: string; offerToken?: string };

type Outcome = "done" | "pending" | "skipped" | "failed";

/** Where a Feather bought now goes: kept until the store answers */
let featherServer: string | undefined;

/**
 * Report one store purchase to the server, then finish it at the store.
 * `quiet`: no message (restoring, or catching up at start).
 */
async function settle(client: Client, store: StoreName, offer: StoreOffer, purchase: Purchase, quiet: boolean): Promise<Outcome> {
  const item = itemOf(offer, purchase.productId);
  if (!item) return "skipped";
  if (purchase.purchaseState === "pending") {
    if (!quiet) showToast(t`Waiting for the store to take the payment. It is added once it goes through.`);
    return "pending";
  }
  const reference = purchaseReference(store, purchase);
  if (!reference) return "skipped";
  try {
    await reportPurchase(client.api, store, {
      product_id: purchase.productId,
      reference,
      ...(item === "feathers" && featherServer ? { server: featherServer } : {}),
    });
  } catch (err) {
    // kept at the store and sent again later; a purchase of another
    // account is never finished here
    if (!quiet) showError(err);
    return "failed";
  }
  try {
    await finishTransaction({ purchase, isConsumable: item === "gift" });
  } catch {
    // the server has it: finishing is tried again next time
  }
  if (item === "feathers") featherServer = undefined;
  if (!quiet) {
    showToast(
      item === "plus" ? t`Zrzur Plus is yours. Thank you!` : item === "feathers" ? t`Your Feather is ready.` : t`Your gift link is ready to share.`,
      "success",
    );
  }
  return "done";
}

/**
 * Send the store's unfinished purchases to the server (bought while the app
 * was closed, or reported before a failure). Safe to repeat.
 */
export async function recoverStorePurchases(client: Client, quiet = true): Promise<number> {
  const store = storeName();
  if (!store) return 0;
  const offer = await fetchOffer(client.api, store);
  if (!offer.open) return 0;
  await initConnection();
  const purchases = await getAvailablePurchases();
  let done = 0;
  for (const purchase of purchases) {
    if ((await settle(client, store, offer, purchase, quiet)) === "done") done += 1;
  }
  return done;
}

/**
 * The store on a page: the offer, the store's prices, and buy, restore and
 * manage. `onChange` runs after a purchase went through (reload billing).
 */
export function useStore(client: Client, onChange: () => void) {
  const store = storeName();
  const [offer, setOffer] = useState<StoreOffer>();
  const [products, setProducts] = useState<Record<string, StoreProduct>>({});
  const [state, setState] = useState<"loading" | "ready" | "unavailable">(store ? "loading" : "unavailable");
  const [busy, setBusy] = useState<StoreItem | "restore">();
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);
  const offerRef = useRef<StoreOffer | undefined>(undefined);

  useEffect(() => {
    if (!store) return;
    let live = true;
    const subs: { remove(): void }[] = [];
    (async () => {
      const next = await fetchOffer(client.api, store);
      if (!live) return;
      offerRef.current = next;
      setOffer(next);
      if (!next.open) {
        setState("ready");
        return;
      }
      await initConnection();
      subs.push(
        purchaseUpdatedListener((purchase) => {
          const current = offerRef.current;
          if (!current) return;
          void settle(client, store, current, purchase, false).then((outcome) => {
            if (!live) return;
            setBusy(undefined);
            if (outcome === "done") changed.current();
          });
        }),
        purchaseErrorListener((error) => {
          if (!live) return;
          setBusy(undefined);
          if (!isUserCancelledError(error)) showToast(t`The store could not finish the purchase. Nothing was charged.`, "error");
        }),
      );
      const [subscriptions, oneTime] = await Promise.all([
        fetchProducts({ skus: [next.plus, next.feathers], type: "subs" }),
        fetchProducts({ skus: [next.gift_plus_month], type: "in-app" }),
      ]);
      if (!live) return;
      const found: Record<string, StoreProduct> = {};
      for (const product of [...((subscriptions ?? []) as unknown[]), ...((oneTime ?? []) as unknown[])]) {
        const p = product as { id: string; displayPrice: string; subscriptionOffers?: { offerTokenAndroid?: string | null }[] | null };
        found[p.id] = { id: p.id, displayPrice: p.displayPrice, offerToken: p.subscriptionOffers?.find((o) => o.offerTokenAndroid)?.offerTokenAndroid ?? undefined };
      }
      setProducts(found);
      setState("ready");
      // anything bought earlier and not reported yet
      const unfinished = await getAvailablePurchases();
      let caught = 0;
      for (const purchase of unfinished) {
        if ((await settle(client, store, next, purchase, true)) === "done") caught += 1;
      }
      if (caught && live) changed.current();
    })().catch(() => {
      if (live) setState("unavailable");
    });
    return () => {
      live = false;
      for (const sub of subs) sub.remove();
      void endConnection().catch(() => {});
    };
  }, [client, store]);

  const buy = useCallback(
    async (item: StoreItem, server?: string) => {
      if (!store || !offer) return;
      const sku = productId(offer, item);
      const product = products[sku];
      if (!product) {
        showToast(t`This is not on sale in the store right now.`, "error");
        return;
      }
      featherServer = item === "feathers" ? server : undefined;
      setBusy(item);
      try {
        if (isSubscription(item)) {
          await requestPurchase({
            type: "subs",
            request: {
              apple: { sku, appAccountToken: offer.account_token },
              google: {
                skus: [sku],
                obfuscatedAccountId: offer.account_token,
                ...(product.offerToken ? { subscriptionOffers: [{ sku, offerToken: product.offerToken }] } : {}),
              },
            },
          });
        } else {
          await requestPurchase({
            type: "in-app",
            request: {
              apple: { sku, appAccountToken: offer.account_token },
              google: { skus: [sku], obfuscatedAccountId: offer.account_token },
            },
          });
        }
      } catch (err) {
        setBusy(undefined);
        if (!isUserCancelledError(err)) showToast(t`The store could not start the purchase. Nothing was charged.`, "error");
      }
    },
    [offer, products, store],
  );

  const restore = useCallback(async () => {
    if (!store) return;
    setBusy("restore");
    try {
      await restorePurchases();
      const done = await recoverStorePurchases(client, true);
      showToast(done ? t`Your purchases are back.` : t`Nothing to restore for this account.`, done ? "success" : "note");
      if (done) changed.current();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(undefined);
    }
  }, [client, store]);

  const manage = useCallback(() => {
    void deepLinkToSubscriptions({ skuAndroid: offer?.plus, packageNameAndroid: PACKAGE }).catch(() => {
      showToast(t`Open your store's subscriptions page to manage it.`, "error");
    });
  }, [offer?.plus]);

  return { store, offer, products, state, busy, buy, restore, manage };
}

/**
 * Once after signing in: purchases the store kept for this app (bought while
 * it was closed, or not reported before) go to the server. Google refunds a
 * purchase nobody acknowledged within three days; this makes sure it is.
 */
export function StoreCatchUp() {
  const client = useClient();
  useEffect(() => {
    if (!SUBSCRIPTIONS_ON_PHONE || !storeName()) return;
    // after the app's own start, so it never slows it down
    const timer = setTimeout(() => {
      // the connection stays open: a page that sells may be using it
      void recoverStorePurchases(client).catch(() => {});
    }, 8000);
    return () => clearTimeout(timer);
  }, [client]);
  return null;
}

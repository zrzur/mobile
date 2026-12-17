/**
 * Buying Zrzur Plus, Feathers and gift links in the phone app, through the
 * App Store and Google Play (proposal 0049). Apple and Google require their
 * own payment for everything sold inside the apps, so the phone never shows
 * a web price or a link to the web shop.
 *
 * The flow: the server says what may be sold and gives the account token
 * (`GET /billing/store/<store>`); the store takes the payment; the app sends
 * what the store gave it (`POST /billing/store/<store>/purchases`); the server
 * checks it with the store and delivers it once; only then is the purchase
 * finished on the phone. A purchase the app could not report (no network,
 * the app closed) stays unfinished at the store and is reported again on
 * the next start or with Restore purchases.
 *
 * Pure parts only here, so they can be tested without the store module.
 */
import { Platform } from "react-native";

export type StoreName = "apple" | "google";

/** `GET /billing/store/<store>` */
export type StoreOffer = {
  open: boolean;
  account_token: string;
  plus: string;
  feathers: string;
  gift_plus_month: string;
  can_buy_plus: boolean;
  can_buy_feathers: boolean;
  /** where the renewing Plus is managed: apple, google or a web provider */
  plus_managed_by?: string | null;
};

/** What the phone sells */
export type StoreItem = "plus" | "feathers" | "gift";

/** The store this phone buys from (none on the web or in tests) */
export function storeName(os: string = Platform.OS): StoreName | undefined {
  if (os === "ios") return "apple";
  if (os === "android") return "google";
  return undefined;
}

export function productId(offer: StoreOffer, item: StoreItem): string {
  return item === "plus" ? offer.plus : item === "feathers" ? offer.feathers : offer.gift_plus_month;
}

export function itemOf(offer: StoreOffer, product: string): StoreItem | undefined {
  if (product === offer.plus) return "plus";
  if (product === offer.feathers) return "feathers";
  if (product === offer.gift_plus_month) return "gift";
  return undefined;
}

/** Plus and Feathers renew monthly; a gift link is bought once */
export const isSubscription = (item: StoreItem) => item !== "gift";

/** The part of a store purchase the server looks it up by */
export type StorePurchaseLike = {
  id?: string | null;
  transactionId?: string | null;
  purchaseToken?: string | null;
  productId: string;
};

/**
 * What the server asks the store about: Apple's transaction id, Google's
 * purchase token
 */
export function purchaseReference(store: StoreName, purchase: StorePurchaseLike): string | undefined {
  if (store === "google") return purchase.purchaseToken ?? undefined;
  return purchase.transactionId ?? purchase.id ?? undefined;
}

/** Whether Buy shows for an item, and if not, why */
export type BuyState = "buy" | "closed" | "owned" | "elsewhere" | "limit";

export function buyState(offer: StoreOffer | undefined, item: StoreItem, store: StoreName | undefined): BuyState {
  if (!offer?.open || !store) return "closed";
  if (item === "plus" && !offer.can_buy_plus) {
    return offer.plus_managed_by && offer.plus_managed_by !== store ? "elsewhere" : "owned";
  }
  if (item === "feathers" && !offer.can_buy_feathers) return "limit";
  return "buy";
}

/** Where to manage a renewing Plus, when it renews through this phone's store */
export function manageHere(offer: StoreOffer | undefined, store: StoreName | undefined): boolean {
  return !!store && offer?.plus_managed_by === store;
}

type RawApi = { get(path: string): Promise<unknown>; post(path: string, body?: object): Promise<unknown> };

export const fetchOffer = (api: unknown, store: StoreName) =>
  (api as RawApi).get(`/billing/store/${store}`) as Promise<StoreOffer>;

/** Report a store purchase; the same purchase again returns the same order */
export const reportPurchase = (
  api: unknown,
  store: StoreName,
  body: { product_id: string; reference: string; server?: string },
) => (api as RawApi).post(`/billing/store/${store}/purchases`, body) as Promise<{ _id: string; status: string }>;

/** Your gift links, newest first (`GET /billing/gifts`) */
export const fetchMyGifts = (api: unknown) => (api as RawApi).get("/billing/gifts") as Promise<unknown>;

/** The legal pages a subscription screen links to (App Store rule 3.1.2) */
export const TERMS_URL = "https://zrzur.com/legal/paid-services";
export const PRIVACY_URL = "https://zrzur.com/legal/privacy";

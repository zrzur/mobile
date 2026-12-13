/**
 * Gift links (Zrzur 26.5, web billing `gift` and `redeemGift`): what a link
 * gives and whether it can still be redeemed.
 */

/** What a gift link gives */
export type GiftItem = { type: "Plus"; months: number } | { type: "Wings"; count: number; months: number };

/** A gift link as the server shows it */
export type GiftCode = {
  code: string;
  item: GiftItem;
  /** buyer's user id */
  from: string;
  note?: string;
  created_at: string;
  state: "Open" | "Redeemed" | "Revoked";
  /** only for the buyer and the one who redeemed it */
  redeemed_by?: string;
  redeemed_at?: string;
  test: boolean;
  /** the link to share */
  url: string;
};

type RawApi = { get(path: string): Promise<unknown>; post(path: string, body?: object): Promise<unknown> };

export const fetchGift = (api: unknown, code: string) =>
  (api as RawApi).get(`/billing/gifts/${encodeURIComponent(code)}`) as Promise<GiftCode>;

export const redeemGift = (api: unknown, code: string) =>
  (api as RawApi).post(`/billing/gifts/${encodeURIComponent(code)}/redeem`) as Promise<GiftCode>;

/** What the card's second line says */
export type GiftLine = "refunded" | "redeemedByYou" | "redeemed" | "yours" | "from";

export function giftLine(gift: Pick<GiftCode, "state" | "redeemed_by" | "from">, me: string | undefined): GiftLine {
  if (gift.state === "Revoked") return "refunded";
  if (gift.state === "Redeemed") return gift.redeemed_by && gift.redeemed_by === me ? "redeemedByYou" : "redeemed";
  if (gift.from === me) return "yours";
  return "from";
}

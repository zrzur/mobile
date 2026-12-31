import { buyState, isSubscription, itemOf, manageHere, productId, purchaseReference, type StoreOffer, storeName } from "../store";

const offer = (over: Partial<StoreOffer> = {}): StoreOffer => ({
  open: true,
  account_token: "8d5e0f2a-1b2c-4d3e-8f40-123456789abc",
  plus: "plus_monthly",
  feathers: "feathers_monthly",
  gift_plus_month: "gift_plus_month",
  can_buy_plus: true,
  can_buy_feathers: true,
  plus_managed_by: null,
  ...over,
});

describe("store purchases (proposal 0049)", () => {
  it("buys from the phone's own store", () => {
    expect(storeName("ios")).toBe("apple");
    expect(storeName("android")).toBe("google");
    expect(storeName("web")).toBeUndefined();
  });

  it("maps products both ways", () => {
    const o = offer();
    expect(productId(o, "plus")).toBe("plus_monthly");
    expect(productId(o, "feathers")).toBe("feathers_monthly");
    expect(productId(o, "gift")).toBe("gift_plus_month");
    expect(itemOf(o, "feathers_monthly")).toBe("feathers");
    expect(itemOf(o, "someone_elses")).toBeUndefined();
    expect(isSubscription("plus")).toBe(true);
    expect(isSubscription("gift")).toBe(false);
  });

  it("sends Apple's transaction id and Google's purchase token", () => {
    const purchase = { id: "2000000001", transactionId: "2000000002", purchaseToken: "jws-or-token", productId: "plus_monthly" };
    expect(purchaseReference("apple", purchase)).toBe("2000000002");
    expect(purchaseReference("apple", { id: "2000000001", productId: "p" })).toBe("2000000001");
    expect(purchaseReference("google", purchase)).toBe("jws-or-token");
    expect(purchaseReference("google", { id: "x", productId: "p" })).toBeUndefined();
  });

  it("offers only what may be bought", () => {
    expect(buyState(undefined, "plus", "apple")).toBe("closed");
    expect(buyState(offer({ open: false }), "plus", "apple")).toBe("closed");
    expect(buyState(offer(), "plus", undefined)).toBe("closed");
    expect(buyState(offer(), "plus", "apple")).toBe("buy");
    // Plus renewing through this store: manage it, never buy it twice
    expect(buyState(offer({ can_buy_plus: false, plus_managed_by: "apple" }), "plus", "apple")).toBe("owned");
    expect(manageHere(offer({ plus_managed_by: "apple" }), "apple")).toBe(true);
    // renewing elsewhere (the other store or the web): no second one here
    expect(buyState(offer({ can_buy_plus: false, plus_managed_by: "stripe" }), "plus", "google")).toBe("elsewhere");
    expect(manageHere(offer({ plus_managed_by: "stripe" }), "google")).toBe(false);
    expect(buyState(offer({ can_buy_feathers: false }), "feathers", "google")).toBe("limit");
    expect(buyState(offer({ can_buy_plus: false }), "gift", "google")).toBe("buy");
  });
});

describe("your gift links", () => {
  const { myGiftList } = jest.requireActual("@/ui/gift/gifts") as typeof import("@/ui/gift/gifts");
  const gift = (code: string, state: "Open" | "Redeemed" | "Revoked", day: number) => ({
    code,
    state,
    item: { type: "Plus" as const, months: 1 },
    from: "me",
    created_at: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
    test: false,
    url: `https://zrzur.com/gift/${code}`,
  });

  it("puts open links first, newest first, and only the last few used ones", () => {
    const list = myGiftList([gift("a", "Redeemed", 1), gift("b", "Open", 2), gift("c", "Revoked", 3), gift("d", "Open", 4), gift("e", "Redeemed", 5), gift("f", "Redeemed", 6)], 2);
    expect(list.map((g) => g.code)).toEqual(["d", "b", "f", "e"]);
  });
});

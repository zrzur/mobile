import {
  type BillingOverview,
  type BillingPlans,
  type FeatherItem,
  billingShown,
  featherList,
  firstUnplacedGrant,
  hasGrantsOnly,
  hasUnplacedGrants,
  loadBilling,
  perksOn,
  plusActive,
  rememberOverview,
} from "../billing";

const NOW = Date.parse("2026-12-01T12:00:00Z");
const LATER = "2027-01-01T00:00:00Z";
const EARLIER = "2026-11-01T00:00:00Z";

const store: BillingPlans = { available: true, perks_available: true };
const perksOnly: BillingPlans = { available: false, perks_available: true };
const off: BillingPlans = { available: false, perks_available: false };

const feather = (source: FeatherItem["source"], server_id?: string): FeatherItem => ({
  _id: `${source}-${server_id ?? "none"}`,
  server_id,
  source,
  current_period_end: LATER,
  cancel_at_period_end: false,
});

const overview = (over: Partial<BillingOverview> = {}): BillingOverview => ({
  hide_badge: false,
  supercharges: [],
  ...over,
});

const plusOf = (type: "Purchase" | "Grant" | "Prepaid" | "Gift", end = LATER) => ({
  current_period_end: end,
  cancel_at_period_end: false,
  source: type === "Gift" ? { type, from: "u1" } : { type },
});

describe("perksOn", () => {
  it("is on while the store is open or given perks work", () => {
    expect(perksOn(store)).toBe(true);
    expect(perksOn(perksOnly)).toBe(true);
    expect(perksOn(off)).toBe(false);
    expect(perksOn(undefined)).toBe(false);
  });
});

describe("plusActive", () => {
  it("is always on for staff, even with nothing bought and the store off", () => {
    expect(plusActive(perksOnly, overview({ staff: true }), NOW)).toBe(true);
    expect(plusActive(off, overview({ staff: true }), NOW)).toBe(true);
  });

  it("counts any running Plus while the store is open", () => {
    for (const type of ["Purchase", "Grant", "Prepaid", "Gift"] as const)
      expect(plusActive(store, overview({ plus: plusOf(type) }), NOW)).toBe(true);
  });

  it("counts only given Plus while the store is off", () => {
    expect(plusActive(perksOnly, overview({ plus: plusOf("Grant") }), NOW)).toBe(true);
    expect(plusActive(perksOnly, overview({ plus: plusOf("Purchase") }), NOW)).toBe(false);
    expect(plusActive(perksOnly, overview({ plus: plusOf("Prepaid") }), NOW)).toBe(false);
    expect(plusActive(off, overview({ plus: plusOf("Grant") }), NOW)).toBe(false);
  });

  it("is off once the period ended", () => {
    expect(plusActive(store, overview({ plus: plusOf("Purchase", EARLIER) }), NOW)).toBe(false);
  });
});

describe("hasGrantsOnly", () => {
  it("is off while the store is open", () => {
    expect(hasGrantsOnly(store, overview({ staff: true }), NOW)).toBe(false);
  });

  it("finds given Plus, staff Plus or a given Feather with the store off", () => {
    expect(hasGrantsOnly(perksOnly, overview({ plus: plusOf("Grant") }), NOW)).toBe(true);
    expect(hasGrantsOnly(perksOnly, overview({ staff: true }), NOW)).toBe(true);
    expect(hasGrantsOnly(perksOnly, overview({ supercharges: [feather("Grant")] }), NOW)).toBe(true);
    expect(hasGrantsOnly(perksOnly, overview({ supercharges: [feather("Purchase")] }), NOW)).toBe(false);
    expect(hasGrantsOnly(off, overview({ supercharges: [feather("Grant")] }), NOW)).toBe(false);
  });
});

describe("hasUnplacedGrants", () => {
  it("is on only for a given Feather on no server", () => {
    expect(hasUnplacedGrants(perksOnly, overview({ supercharges: [feather("Grant")] }))).toBe(true);
    expect(hasUnplacedGrants(perksOnly, overview({ supercharges: [feather("Grant", "s1")] }))).toBe(false);
    expect(hasUnplacedGrants(perksOnly, overview({ supercharges: [feather("Purchase")] }))).toBe(false);
    expect(hasUnplacedGrants(off, overview({ supercharges: [feather("Grant")] }))).toBe(false);
  });
});

describe("firstUnplacedGrant", () => {
  it("picks a given Feather on no server, never a bought one", () => {
    const list = [feather("Purchase"), feather("Grant", "s1"), feather("Grant")];
    expect(firstUnplacedGrant(perksOnly, overview({ supercharges: list }))?._id).toBe("Grant-none");
    expect(firstUnplacedGrant(perksOnly, overview({ supercharges: list.slice(0, 2) }))).toBeUndefined();
    expect(firstUnplacedGrant(off, overview({ supercharges: list }))).toBeUndefined();
  });
});

describe("billingShown", () => {
  it("shows Plus while the store is open, so it can be bought (proposal 0049)", () => {
    expect(billingShown(store, overview(), NOW)).toBe(true);
  });

  it("hides Plus from someone with nothing while the store is closed", () => {
    expect(billingShown(perksOnly, overview(), NOW)).toBe(false);
    expect(billingShown(store, undefined, NOW)).toBe(false);
  });

  it("shows it to staff and to people who were given something", () => {
    expect(billingShown(store, overview({ staff: true }), NOW)).toBe(true);
    expect(billingShown(perksOnly, overview({ staff: true }), NOW)).toBe(true);
    expect(billingShown(perksOnly, overview({ plus: plusOf("Grant") }), NOW)).toBe(true);
    expect(billingShown(perksOnly, overview({ supercharges: [feather("Grant", "s1")] }), NOW)).toBe(true);
  });

  it("shows what was bought only while the store is open", () => {
    expect(billingShown(store, overview({ plus: plusOf("Purchase") }), NOW)).toBe(true);
    expect(billingShown(store, overview({ supercharges: [feather("Purchase")] }), NOW)).toBe(true);
    expect(billingShown(perksOnly, overview({ plus: plusOf("Purchase") }), NOW)).toBe(false);
  });

  it("hides everything where perks are off", () => {
    expect(billingShown(off, overview({ plus: plusOf("Grant") }), NOW)).toBe(false);
  });
});

describe("featherList", () => {
  const all = [feather("Plus"), feather("Purchase"), feather("Grant")];

  it("lists every Feather while the store is open", () => {
    expect(featherList(store, overview({ supercharges: all }), NOW)).toHaveLength(3);
  });

  it("keeps given Feathers, and Plus's while Plus works, with the store off", () => {
    expect(featherList(perksOnly, overview({ supercharges: all }), NOW).map((f) => f.source)).toEqual(["Grant"]);
    expect(featherList(perksOnly, overview({ supercharges: all, staff: true }), NOW).map((f) => f.source)).toEqual(["Plus", "Grant"]);
    expect(featherList(off, overview({ supercharges: all }), NOW)).toEqual([]);
  });
});

describe("loadBilling", () => {
  const client = (plans: BillingPlans, me: BillingOverview) => {
    const get = jest.fn(async (path: string) => (path === "/billing/plans" ? plans : me));
    return { get, client: { api: { get } } as never };
  };

  it("asks for your overview only where perks work, once per client", async () => {
    const on = client(store, overview({ staff: true }));
    expect(await loadBilling(on.client)).toEqual({ plans: store, overview: overview({ staff: true }) });
    await loadBilling(on.client);
    expect(on.get).toHaveBeenCalledTimes(2);

    const none = client(off, overview());
    expect(await loadBilling(none.client)).toEqual({ plans: off, overview: undefined });
    expect(none.get).toHaveBeenCalledTimes(1);
  });

  it("keeps a fresh overview from a billing call", async () => {
    const on = client(store, overview());
    await loadBilling(on.client);
    rememberOverview(on.client, overview({ hide_badge: true }));
    expect((await loadBilling(on.client)).overview?.hide_badge).toBe(true);
    expect(on.get).toHaveBeenCalledTimes(2);
  });

  it("forgets a failure, so the next call asks again", async () => {
    const get = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(off);
    const c = { api: { get } } as never;
    await expect(loadBilling(c)).rejects.toThrow("offline");
    await Promise.resolve();
    expect(await loadBilling(c)).toEqual({ plans: off, overview: undefined });
  });
});

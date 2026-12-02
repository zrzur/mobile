/**
 * Zrzur Plus and Feathers on the phone (web components/client/billing.ts
 * and billingShown.ts): the types `GET /billing/plans` and `GET /billing/@me`
 * answer with, and the one check of whether there is anything to show.
 *
 * The phone shows status only: what you have, who gave it and when it ends.
 * Nothing here buys, renews or cancels (store rules).
 */
import type { Client } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useState } from "react";

/** `GET /billing/plans`, the fields the phone reads */
export type BillingPlans = {
  /** the store is open (staff see it open as a preview) */
  available: boolean;
  /** what was given works while the store is off */
  perks_available?: boolean;
};

export type PlusSource =
  | { type: "Purchase" }
  | { type: "Gift"; from: string; note?: string | null }
  | { type: "Grant" }
  | { type: "Prepaid" };

export type PlusSubscription = {
  current_period_end: string;
  cancel_at_period_end: boolean;
  source: PlusSource;
  status?: string;
  provider_managed?: boolean;
};

/** A Feather (a server supercharge): with Plus, bought, or given by Zrzur */
export type FeatherSource = "Plus" | "Purchase" | "Grant";

export type FeatherItem = {
  _id: string;
  server_id?: string | null;
  source: FeatherSource;
  current_period_end?: string | null;
  cancel_at_period_end: boolean;
};

/** `GET /billing/@me` */
export type BillingOverview = {
  plus?: PlusSubscription | null;
  hide_badge: boolean;
  /** Plus that comes with the Zrzur Staff badge */
  staff?: boolean;
  supercharges: FeatherItem[];
};

/** The store is open (web billingAvailable) */
/**
 * Subscriptions (Feather, Wings, payments) live on the website only (owner,
 * 2026-12-02): with this off the phone loads no billing and shows none of it.
 */
export const SUBSCRIPTIONS_ON_PHONE = false;

export const storeOpen = (plans?: BillingPlans | null) => !!plans?.available;

/** What you hold works here: the store is open, or given perks are on (web perksAvailable) */
export const perksOn = (plans?: BillingPlans | null) =>
  !!plans?.available || !!plans?.perks_available;

/**
 * Whether you have Plus right now (web plusActive). Staff always do; with
 * the store off only Plus given by Zrzur counts (the server decides the same).
 */
export function plusActive(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
  now: number,
): boolean {
  if (overview?.staff) return true;
  const plus = overview?.plus;
  const end = plus?.current_period_end;
  if (!end || new Date(end).getTime() <= now) return false;
  return storeOpen(plans) || (perksOn(plans) && plus?.source.type === "Grant");
}

/** Whether you hold something given by Zrzur while the store is off (web hasGrantsOnly) */
export function hasGrantsOnly(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
  now: number,
): boolean {
  if (storeOpen(plans) || !perksOn(plans)) return false;
  return (
    plusActive(plans, overview, now) ||
    !!overview?.supercharges.some((item) => item.source === "Grant")
  );
}

/** Whether you hold given Feathers that aren't on a server (web hasUnplacedGrants) */
export function hasUnplacedGrants(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
): boolean {
  return (
    perksOn(plans) &&
    !!overview?.supercharges.some(
      (item) => item.source === "Grant" && !item.server_id,
    )
  );
}

/** A given Feather on no server, to put on one from a server's menu */
export function firstUnplacedGrant(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
): FeatherItem | undefined {
  if (!hasUnplacedGrants(plans, overview)) return undefined;
  return overview?.supercharges.find(
    (item) => item.source === "Grant" && !item.server_id,
  );
}

/**
 * Whether the phone shows Zrzur Plus at all (settings row, You sheet). The
 * web shows it while the store is open or you hold something given; the
 * phone sells nothing, so it shows it only when there is something of yours
 * to see: Plus, or a Feather.
 */
export function billingShown(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
  now: number,
): boolean {
  if (!perksOn(plans) || !overview) return false;
  if (!storeOpen(plans)) return hasGrantsOnly(plans, overview, now);
  return plusActive(plans, overview, now) || overview.supercharges.length > 0;
}

/** The Feathers that count here: with the store off, only given ones (and Plus's, while Plus is on) */
export function featherList(
  plans: BillingPlans | null | undefined,
  overview: BillingOverview | null | undefined,
  now: number,
): FeatherItem[] {
  const all = overview?.supercharges ?? [];
  if (storeOpen(plans)) return all;
  if (!perksOn(plans)) return [];
  const plus = plusActive(plans, overview, now);
  return all.filter(
    (item) => item.source === "Grant" || (item.source === "Plus" && plus),
  );
}

export type Billing = {
  plans?: BillingPlans;
  overview?: BillingOverview;
};

// one answer per client, shared by the list, the You sheet and the page
const cache = new WeakMap<object, Promise<Billing>>();

/**
 * Plans, then your overview where perks work (`/billing/@me` refuses
 * otherwise). A failure is not kept: the next mount asks again.
 */
export function loadBilling(client: Client, fresh?: boolean): Promise<Billing> {
  const known = cache.get(client);
  if (known && !fresh) return known;
  const api = client.api as unknown as { get(path: string): Promise<unknown> };
  const next = (api.get("/billing/plans") as Promise<BillingPlans>).then(
    async (plans) => ({
      plans,
      overview: perksOn(plans)
        ? ((await api.get("/billing/@me")) as BillingOverview)
        : undefined,
    }),
  );
  cache.set(client, next);
  next.catch(() => {
    if (cache.get(client) === next) cache.delete(client);
  });
  return next;
}

/** Keep a fresh overview a billing call answered with */
export function rememberOverview(client: Client, overview: BillingOverview) {
  const known = cache.get(client);
  cache.set(
    client,
    (known ?? Promise.resolve<Billing>({})).then(
      (billing) => ({ ...billing, overview }),
      () => ({ overview }),
    ),
  );
}

/** Whether to show Zrzur Plus here (the settings row and the You sheet) */
export function useBillingShown(client: Client): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!SUBSCRIPTIONS_ON_PHONE) return;
    let live = true;
    loadBilling(client)
      .then(
        ({ plans, overview }) =>
          live && setShown(billingShown(plans, overview, Date.now())),
      )
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client]);
  return shown;
}

/**
 * "Give Wings" in a server's menu (web ServerContextMenu): only while you
 * hold a given Feather that isn't on a server, since the phone sells none.
 * `place` puts it on the server and keeps the answer.
 */
export function useUnplacedGrant(client: Client, visible: boolean) {
  const [item, setItem] = useState<FeatherItem>();
  useEffect(() => {
    if (!visible || !SUBSCRIPTIONS_ON_PHONE) return;
    let live = true;
    loadBilling(client)
      .then(({ plans, overview }) => live && setItem(firstUnplacedGrant(plans, overview)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, visible]);
  const place = useCallback(
    async (server: string) => {
      if (!item) return;
      const api = client.api as unknown as { post(path: string, body: unknown): Promise<unknown> };
      const overview = (await api.post("/billing/supercharges", { server, supercharge: item._id })) as BillingOverview;
      rememberOverview(client, overview);
      setItem(overview.supercharges.find((next) => next.source === "Grant" && !next.server_id));
    },
    [client, item],
  );
  return { item, place };
}

/** Plans and overview for the Plus page, with a reload */
export function useBilling(client: Client) {
  const [billing, setBilling] = useState<Billing>();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [error, setError] = useState<unknown>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    loadBilling(client, tick > 0)
      .then((next) => {
        if (!live) return;
        setBilling(next);
        setState("ready");
      })
      .catch((err) => {
        if (!live) return;
        setError(err);
        setState("error");
      });
    return () => {
      live = false;
    };
  }, [client, tick]);
  const reload = useCallback(() => {
    setState("loading");
    setTick((n) => n + 1);
  }, []);
  const store = useCallback(
    (overview: BillingOverview) => {
      rememberOverview(client, overview);
      setBilling((b) => ({ ...b, overview }));
    },
    [client],
  );
  return { ...billing, state, error, reload, store };
}

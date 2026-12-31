import type { Client } from "@zrzur/sdk/solid";

import type { BillingPlans } from "./wings";

// GET /billing/plans once per client; a failure is tried again next time
const plansCache = new WeakMap<object, Promise<BillingPlans>>();

export function fetchBillingPlans(client: Client): Promise<BillingPlans> {
  let pending = plansCache.get(client);
  if (!pending) {
    pending = (client.api.get("/billing/plans" as never) as Promise<BillingPlans>).then((p) => ({ ...p, levels: p?.levels ?? [] }));
    pending.catch(() => plansCache.delete(client));
    plansCache.set(client, pending);
  }
  return pending;
}

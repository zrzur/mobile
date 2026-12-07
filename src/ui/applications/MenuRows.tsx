import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect } from "react";

import { useClient } from "@/client/ClientProvider";
import { GroupRow, RowGroup } from "@/ui/app/parts";

import { fetchReview } from "./api";
import { useApplicationsOn, useForms, useReviews } from "./hooks";
import { openForms } from "./logic";
import { usePendingCount } from "./store";

/**
 * The server menu's entries (proposal 0011, "Where it shows"): Apply when a
 * form is open, and Review applications for reviewers with the number
 * waiting. Hidden while applications are off.
 */
export function ApplicationMenuRows({ serverId, visible, go }: { serverId: string; visible: boolean; go: (run: () => void) => void }) {
  const { t } = useLingui();
  const client = useClient();
  const on = useApplicationsOn(serverId);
  const { forms } = useForms(serverId, on && visible);
  const access = useReviews(serverId);
  const pending = usePendingCount(access.reviewer ? serverId : undefined);
  useEffect(() => {
    // the counter: the server says how many wait (one row is enough to ask)
    if (visible && on && access.reviewer) void fetchReview(client, serverId, { status: "Pending", limit: 1 }).catch(() => undefined);
  }, [client, serverId, visible, on, access.reviewer]);
  const open = openForms(forms).length > 0;
  if (!on || (!open && !access.reviewer)) return null;
  const to = (tab?: "review") => go(() => router.push({ pathname: "/applications/[serverId]", params: tab ? { serverId, tab } : { serverId } }));
  return (
    <RowGroup>
      {open ? <GroupRow first icon="clipboard-check" label={t({ message: "Apply", context: "applications" })} chevron testID="applications-entry" onPress={() => to()} /> : null}
      {access.reviewer ? (
        <GroupRow first={!open} icon="tray" label={t`Review applications`} value={pending ? String(pending) : undefined} chevron testID="applications-review-entry" onPress={() => to("review")} />
      ) : null}
    </RowGroup>
  );
}

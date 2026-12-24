import { useLocalSearchParams } from "expo-router";

import { ApplicationsScreen } from "@/ui/applications/ApplicationsScreen";

/** A server's applications: apply, your own, review and forms (`form` opens that form to apply; `tab` one tab) */
export default function Applications() {
  const { serverId, form, tab } = useLocalSearchParams<{ serverId: string; form?: string; tab?: string }>();
  const initialTab = tab === "review" || tab === "forms" ? tab : undefined;
  return <ApplicationsScreen serverId={serverId} formId={form || undefined} initialTab={initialTab} />;
}

import { useLocalSearchParams } from "expo-router";

import { JoinByLinkScreen } from "@/ui/auth/JoinByLink";

/** Signed out with an invite: make the account and join in one step (web: InvitePage form) */
export default function Join() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return <JoinByLinkScreen code={typeof code === "string" ? code : ""} />;
}

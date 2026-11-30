import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { BadgeMark } from "@/ui/profile/parts";
import { useBadgeText } from "@/ui/settings/user/profile-badge-text";

/** Server flags (SDK ServerFlags): Official = 1, Verified = 2 */
const OFFICIAL = 1;
const VERIFIED = 2;

/** The status badges a server's flags give it, Official first (web: ServerStatusBadges) */
export function serverBadgeIds(flags: number | undefined): ("server_official" | "server_verified")[] {
  const ids: ("server_official" | "server_verified")[] = [];
  if ((flags ?? 0) & OFFICIAL) ids.push("server_official");
  if ((flags ?? 0) & VERIFIED) ids.push("server_verified");
  return ids;
}

/**
 * Official and Verified marks before a server's name (web: ServerStatusBadges
 * in the server sidebar header and Server info). Only these trusted flags
 * are shown; nothing for a server without them.
 */
export function ServerBadges({ flags, size = 16 }: { flags: number | undefined; size?: number }) {
  const { t } = useLingui();
  const text = useBadgeText();
  const ids = serverBadgeIds(flags);
  if (!ids.length) return null;
  return (
    <View
      testID="server-badges"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${t`Server badges`}: ${ids.map((id) => text(id).name).join(", ")}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
    >
      {ids.map((id) => (
        <BadgeMark key={id} id={id} size={size} />
      ))}
    </View>
  );
}

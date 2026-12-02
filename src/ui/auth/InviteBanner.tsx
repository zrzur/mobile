import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { API_URL, fetchInstanceConfig } from "@/lib/apiUrl";
import { peekLink, pendingInviteCode } from "@/notifications/pending";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText, AuthButton } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { useInvite } from "@/ui/invite/InviteCard";
import { memberCount } from "@/ui/invite/inviteLogic";
import { fileUrl, useCdn } from "@/ui/invite/media";

/**
 * Signed out with an invite link (web auth InvitePage): the server it is for
 * stands above the sign-in form, so the person knows what they join; the
 * invite opens by itself once they are in. When the server offers the short
 * path (`join_by_link`), "Join" makes the account and joins in one step
 * (web InvitePage onJoin).
 */
export function InviteBanner() {
  const [code] = useState(() => pendingInviteCode(peekLink()));
  return code ? <InviteBannerCard code={code} /> : null;
}

function InviteBannerCard({ code }: { code: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const cdn = useCdn();
  const { load } = useInvite(code);
  const [short, setShort] = useState(false);
  useEffect(() => {
    let live = true;
    fetchInstanceConfig(API_URL).then(
      (config) => live && setShort(config.joinByLink),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  if (load.state !== "ready") return null;
  const data = load.data;
  const icon = data.server_icon ? fileUrl(cdn, "icons", data.server_icon) : undefined;
  return (
    <View testID="auth-invite" style={{ gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.borderSoft }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar url={icon} name={data.server_name} size={48} square />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AText variant="small" color={palette.muted} numberOfLines={1}>
          {data.custom_link ? t`You've been invited to join` : t`${data.user_name} invited you`}
        </AText>
        <AText autoDir variant="bodyLarge" weight="bold" color={palette.header} numberOfLines={1}>
          {data.server_name}
        </AText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="users" size="sm" color={palette.muted} />
          <AText variant="small" color={palette.muted}>
            {t`Members: ${memberCount(data.member_count, i18n.locale)}`}
          </AText>
        </View>
        {short ? null : (
          <AText variant="small" color={palette.fg2}>
            {t`Log in or create an account, and the invite opens.`}
          </AText>
        )}
      </View>
    </View>
      {short ? (
        // a row, like FlowActions: the button fills the width
        <View style={{ flexDirection: "row" }}>
          <AuthButton onPress={() => router.push({ pathname: "/join", params: { code } })} testID="auth-invite-join">
            {data.server_access === "Approval" ? t`Ask to join` : t`Join ${data.server_name}`}
          </AuthButton>
        </View>
      ) : null}
    </View>
  );
}

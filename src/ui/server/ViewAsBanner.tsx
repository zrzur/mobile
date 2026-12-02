import { useLingui } from "@lingui/react/macro";
import { type Server, stopViewingAs, viewingAs, viewServerAs } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback } from "react";
import { Pressable, View } from "react-native";

import { useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit";
import { ControlRow } from "@/ui/settings/parts";

/** The view as roles of this server, as plain data (the roles' names and colours) */
function useViewAs(serverId: string) {
  const server = useServer(serverId);
  const json = useSolid(
    useCallback(() => {
      const view = viewingAs(serverId);
      if (!view) return "";
      const roles = view.roleIds.flatMap((id) => {
        const role = server?.roles.get(id);
        return role ? [{ id, name: role.name, colour: role.colour ?? undefined }] : [];
      });
      return JSON.stringify(roles);
    }, [serverId, server]),
  );
  return json ? (JSON.parse(json) as { id: string; name: string; colour?: string }[]) : undefined;
}

/**
 * Shown over a server's channels while it is viewed as roles (web
 * ViewAsBanner): which roles, and the way back to your own view. Only what
 * the app shows changes; the server still uses your own rights.
 */
export function ViewAsBanner({ serverId }: { serverId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const roles = useViewAs(serverId);
  if (!roles) return null;
  return (
    <View
      testID="view-as-banner"
      accessibilityRole="summary"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginHorizontal: 8,
        marginTop: 8,
        marginBottom: 4,
        paddingVertical: 6,
        paddingStart: 10,
        paddingEnd: 4,
        borderRadius: radius.md,
        backgroundColor: palette.navSelected,
      }}
    >
      <Icon name="eye" size="md" color={palette.fg} />
      <AText variant="small" color={palette.fg} style={{ flex: 1 }}>
        {t`Viewing as`}{" "}
        {roles.length ? (
          roles.map((role, i) => (
            <AText key={role.id} variant="small" weight="bold" color={role.colour && /^#[0-9a-f]{6}$/i.test(role.colour) ? role.colour : palette.fg}>
              {role.name}
              {i < roles.length - 1 ? ", " : ""}
            </AText>
          ))
        ) : (
          <AText variant="small" weight="bold" color={palette.fg}>
            @everyone
          </AText>
        )}
      </AText>
      <Pressable
        testID="view-as-exit"
        accessibilityRole="button"
        onPress={stopViewingAs}
        hitSlop={4}
        style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: 12, justifyContent: "center", borderRadius: radius.sm, backgroundColor: pressed ? palette.navHover : "transparent" })}
      >
        <AText variant="small" weight="semibold" color={palette.accent}>
          {t`Exit`}
        </AText>
      </Pressable>
    </View>
  );
}

/**
 * "View server as this role" in a role's settings (web ViewAsRoleRow):
 * leaves settings and shows the server as members with only these roles see
 * it. No roles is @everyone.
 */
export function ViewAsRoleRow({ server, roleIds, first }: { server: Server; roleIds: string[]; first?: boolean }) {
  const { t } = useLingui();
  const view = () => {
    viewServerAs(server.id, roleIds);
    router.dismissTo(`/server/${server.id}`);
  };
  return (
    <ControlRow
      first={first}
      icon="eye"
      title={t`View server as this role`}
      description={t`See the channels and actions members with this role have. Only your view changes.`}
      control={<Button testID="view-as-role" label={t`View as role`} variant="tonal" size="sm" onPress={view} />}
    />
  );
}

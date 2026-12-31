import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Button, Chip } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";

import { LINKED_ROLE_SERVICES, LINKED_SERVICE_NAMES, type LinkedRole, linkedRolesApi, linkedServiceOf } from "./linkedRolesApi";

function useLinkedRoles(serverId: string) {
  const client = useClient();
  const [list, setList] = useState<LinkedRole[]>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    linkedRolesApi.list(client.api, serverId).then(
      (answer) => live && setList(Array.isArray(answer) ? answer : []),
      () => live && setList([]),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, tick]);
  return { list, reload: () => setTick((n) => n + 1) };
}

/** In a role's settings: which linked account members need to take it (web LinkedRoleRow) */
export function LinkedRoleRow({ serverId, roleId }: { serverId: string; roleId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const { list, reload } = useLinkedRoles(serverId);
  const [error, setError] = useState<string>();
  const [chosen, setChosen] = useState<string>();
  const current = chosen ?? linkedServiceOf(list, roleId);

  const change = async (service: string) => {
    setError(undefined);
    setChosen(service);
    try {
      if (service) await linkedRolesApi.set(client.api, serverId, roleId, service);
      else await linkedRolesApi.remove(client.api, serverId, roleId);
      reload();
    } catch (err) {
      setChosen(undefined);
      setError(describeError(err));
    }
  };

  return (
    <View testID="linked-role-row" style={{ gap: 8, paddingVertical: 4 }}>
      {/* the section above is titled "Linked role": the chips need no second title */}
      <View accessibilityRole="radiogroup" accessibilityLabel={t`Linked role service`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[{ value: "", label: t`Off` }, ...LINKED_ROLE_SERVICES.map((s) => ({ value: s as string, label: LINKED_SERVICE_NAMES[s] }))].map((o) => (
          <Chip key={o.value || "off"} radio selected={o.value === current} label={o.label} onPress={() => void change(o.value)} />
        ))}
      </View>
      <AText variant="small" color={error ? palette.danger : palette.muted} accessibilityRole={error ? "alert" : undefined}>
        {error ??
          t`Members take this role themselves once they link an account on this service, and lose it when they unlink. Only for roles without moderator permissions.`}
      </AText>
    </View>
  );
}

/**
 * For a member, in their identity on this server: the linked roles they can
 * take, and the ones they have (web MemberLinkedRoles). Nothing when the
 * server has none.
 */
export function MemberLinkedRoles({ server, memberRoles }: { server: Server; memberRoles: string[] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const { list } = useLinkedRoles(server.id);
  const [have, setHave] = useState<string[]>(memberRoles);
  const [busy, setBusy] = useState<string>();
  const [failed, setFailed] = useState<{ role: string; text: string }>();
  const roles = (list ?? []).filter((l) => server.roles.get(l.role));
  if (!roles.length) return null;

  const toggle = async (linked: LinkedRole) => {
    const has = have.includes(linked.role);
    setBusy(linked.role);
    setFailed(undefined);
    try {
      if (has) {
        await linkedRolesApi.unclaim(client.api, server.id, linked.role);
        setHave((l) => l.filter((id) => id !== linked.role));
      } else {
        await linkedRolesApi.claim(client.api, server.id, linked.role);
        setHave((l) => [...l, linked.role]);
      }
    } catch (err) {
      const service = LINKED_SERVICE_NAMES[linked.service] ?? linked.service;
      // taking it fails when the account is not linked (web MemberLinkedRoles)
      setFailed({ role: linked.role, text: has ? describeError(err) : t`Link your ${service} account first in Settings, Connections.` });
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <View testID="member-linked-roles" accessibilityLabel={t`Linked roles`} style={{ gap: 10, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.borderSubtle }}>
      <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
        {t`Linked roles`}
      </AText>
      {roles.map((linked) => {
        const service = LINKED_SERVICE_NAMES[linked.service] ?? linked.service;
        const has = have.includes(linked.role);
        return (
          <View key={linked.role} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AText autoDir variant="body" color={palette.fg} numberOfLines={1}>
                {server.roles.get(linked.role)?.name ?? ""}
              </AText>
              <AText variant="small" color={failed?.role === linked.role ? palette.danger : palette.fg2}>
                {failed?.role === linked.role ? failed.text : t`Needs a linked ${service} account`}
              </AText>
            </View>
            <Button size="sm" variant={has ? "tonal" : "primary"} label={has ? t`Drop` : t`Take`} disabled={busy === linked.role} onPress={() => void toggle(linked)} />
          </View>
        );
      })}
    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { fetchSettings, saveSettings } from "@/ui/applications/api";
import { useApplicationsAvailable } from "@/ui/applications/hooks";
import { BOUNDS } from "@/ui/applications/logic";
import { useSettings } from "@/ui/applications/store";
import type { ApplicationsSettings } from "@/ui/applications/types";
import { Button, Chip } from "@/ui/kit";
import { PickerSheet, SelectField } from "@/ui/kit/Select";

import { ControlRow, InlineError, SettingsSection, Toggle } from "../parts";
import { FieldLabel } from "./controls";

/**
 * Overview › Applications (proposal 0011, "Turning it on"): the switch,
 * the roles that review every form without reviewers of its own, and the
 * channel told about new and decided applications. Each change saves at
 * once. The forms themselves are made on the Applications page.
 */
export function ApplicationsSection({ server }: { server: Server }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const available = useApplicationsAvailable();
  const manage = server.havePermission("ManageServer");
  const stored = useSettings(server.id);
  const info = useFields(server, (s) => ({
    roles: s.orderedRoles.map((role) => ({ id: role.id, name: role.name })),
    channels: s.channels.filter((c) => c.type === "TextChannel").map((c) => ({ id: c.id, name: c.name ?? "" })),
  }));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (available) void fetchSettings(client, server.id).catch((err) => setError(describeError(err)));
  }, [client, server.id, available]);

  if (!available || !info) return null;
  const now: ApplicationsSettings = stored ?? { enabled: false, reviewer_roles: [] };
  const on = now.enabled;

  async function send(change: Partial<ApplicationsSettings>) {
    if (!manage || pending) return;
    setPending(true);
    setError(undefined);
    try {
      const next = { ...now, ...change };
      // an empty log channel is left out (it removes it)
      const body: ApplicationsSettings = { enabled: next.enabled, reviewer_roles: next.reviewer_roles ?? [], ...(next.log_channel ? { log_channel: next.log_channel } : {}) };
      await saveSettings(client, server.id, body);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPending(false);
    }
  }

  const reviewers = now.reviewer_roles ?? [];
  const logName = info.channels.find((c) => c.id === now.log_channel)?.name;

  return (
    <SettingsSection title={t({ message: "Applications", context: "server-settings" })} description={t`Forms people fill in to apply: staff, a team, verification.`} readOnly={manage ? undefined : t`Manage server`}>
      <View style={{ gap: 16 }}>
        <RowGroup>
          <ControlRow
            first
            icon="clipboard-check"
            title={t`Applications`}
            description={t`Members get an "Apply" entry in the server's menu when a form is open.`}
            control={<Toggle label={t`Applications`} value={on} disabled={!manage || pending || stored === undefined} onChange={(enabled) => void send({ enabled })} testID="applications-switch" />}
          />
          {on ? (
            <View style={{ borderTopWidth: 1, borderTopColor: palette.borderSubtle, paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
              <FieldLabel hint={t`New and decided applications are posted there.`}>{t`Log channel`}</FieldLabel>
              <SelectField label={t`Log channel`} value={logName ? `#${logName}` : ""} placeholder={t`None`} disabled={!manage} onPress={() => setPicking(true)} testID="applications-log-channel" />
            </View>
          ) : null}
        </RowGroup>
        {on ? (
          <View style={{ gap: 8 }}>
            <FieldLabel hint={t`They review every form that names no reviewers of its own. People with Manage server always review.`}>{t`Reviewer roles`}</FieldLabel>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {info.roles.map((role) => {
                const chosen = reviewers.includes(role.id);
                return (
                  <Chip
                    key={role.id}
                    label={role.name}
                    selected={chosen}
                    disabled={!manage || pending || (!chosen && reviewers.length >= BOUNDS.reviewerRoles)}
                    onPress={() => void send({ reviewer_roles: chosen ? reviewers.filter((r) => r !== role.id) : [...reviewers, role.id] })}
                    testID={`applications-reviewer-${role.id}`}
                  />
                );
              })}
            </View>
          </View>
        ) : null}
        {on ? (
          <View style={{ alignItems: "flex-start" }}>
            <Button size="sm" variant="tonal" icon="clipboard-check" label={t`Manage forms`} onPress={() => router.push({ pathname: "/applications/[serverId]", params: { serverId: server.id, tab: "forms" } })} testID="applications-manage-forms" />
          </View>
        ) : null}
        <InlineError message={error} />
      </View>
      <PickerSheet
        visible={picking}
        title={t`Log channel`}
        value={now.log_channel ?? ""}
        options={[{ value: "", label: t`None` }, ...info.channels.map((c) => ({ value: c.id, label: `#${c.name}` }))]}
        onPick={(log_channel) => void send({ log_channel: log_channel || undefined })}
        onClose={() => setPicking(false)}
      />
    </SettingsSection>
  );
}

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { Client } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { Button } from "@/ui/kit/Button";
import { NoteBox } from "@/ui/kit/States";
import { copyToClipboard } from "@/ui/kit/share";
import { ControlRow, Toggle } from "@/ui/settings/parts";
import { RowTool } from "@/ui/settings/server/controls";
import { PickerSheet, SelectField } from "@/ui/kit/Select";

import { shareLink } from "./eventFormat";
import { INVITATION_EXPIRES, INVITATION_USES, invitationBody, invitationLink, MAX_INVITATIONS, typedLinkName } from "./eventOrganiser";
import { createInvitation, deleteInvitation, fetchInvitations, removeEventLink, setEventLink } from "./eventsStore";
import { InfoRow, Panel, Section } from "./parts";
import type { EventInvitation, ServerEvent } from "./types";

/** Where the short links live: the invite address, else zrzur.cc (web linkBase) */
export const shortLinkBase = (client: Client) => ((client.configuration as { invite?: string } | undefined)?.invite || "https://zrzur.cc").replace(/\/$/, "");

/**
 * Organisers: the share link of an event (make it, name it, open it to
 * people outside the server, take it away) and, for an event that is for
 * invited people, its invitation links (web: EventShare).
 */
export function EventShare({ event, serverId }: { event: ServerEvent; serverId: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string>();
  const [name, setName] = useState<string>();
  const [uses, setUses] = useState(0);
  const [expires, setExpires] = useState(0);
  const [picker, setPicker] = useState<"uses" | "expires">();
  const [invitations, setInvitations] = useState<EventInvitation[]>();

  const base = shortLinkBase(client);
  const link = event.link ?? undefined;
  const publicAllowed = (client.configuration?.features as { server_event_public_links?: boolean } | undefined)?.server_event_public_links === true;
  const invitedOnly = event.visibility === "Invited";
  const typed = typedLinkName(name, event.link);

  const loadInvitations = async () => setInvitations(await fetchInvitations(client, serverId, event._id));

  useEffect(() => {
    if (!invitedOnly) return;
    let live = true;
    fetchInvitations(client, serverId, event._id).then(
      (list) => live && setInvitations(list),
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, event._id, invitedOnly]);

  const act = async (action: () => Promise<unknown>) => {
    setError(undefined);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = (key: string, text: string) => {
    copyToClipboard(text).then(
      () => setCopied(key),
      () => setCopied(`failed:${key}`),
    );
    setTimeout(() => setCopied(undefined), 2500);
  };

  const until = (invitation: EventInvitation) =>
    invitation.expires_at ? new Intl.DateTimeFormat(i18n.locale || "en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(invitation.expires_at)) : undefined;

  const usesLabel = (n: number) => (n ? String(n) : t`No limit`);
  const expiresLabel = (s: number) => (s === 3600 ? t`1 hour` : s === 86400 ? t`1 day` : s === 604800 ? t`7 days` : t`Until the event`);
  const count = invitations?.length ?? 0;

  return (
    <View testID="event-share-panel" style={{ gap: 32 }}>
      <Section title={t({ message: "Sharing", context: "scheduled events" })}>
        {!link ? (
          <RowGroup>
            <InfoRow
              first
              icon="link"
              title={t`Make a share link`}
              text={t`A short link that opens this event. Only people who can already see the event can open it.`}
              disabled={busy}
              onPress={() => void act(() => setEventLink(client, serverId, event._id, {}))}
              testID="event-link-make"
            />
          </RowGroup>
        ) : (
          <>
            <Panel>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingStart: 12, borderRadius: radius.md, backgroundColor: palette.frame }}>
                <AText testID="event-link" selectable variant="small" color={palette.fg} style={{ flex: 1, writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>
                  {shareLink(base, link)}
                </AText>
                <Button size="sm" variant="ghost" icon="copy" label={copied === "link" ? t`Copied` : t({ message: "Copy", context: "scheduled events" })} onPress={() => copy("link", shareLink(base, link))} testID="event-link-copy" />
              </View>
              {copied === "failed:link" ? <NoteBox tone="danger" inline>{t`The link could not be copied. Select it and copy it.`}</NoteBox> : null}
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <TextField testID="event-link-name" label={t`Name in the link`} maxLength={40} value={typed} onChangeText={setName} autoCapitalize="none" autoCorrect={false} />
                </View>
                <Button
                  size="md"
                  variant="tonal"
                  label={t({ message: "Save", context: "scheduled events" })}
                  disabled={busy || typed === (link.name ?? "")}
                  onPress={() => void act(() => setEventLink(client, serverId, event._id, { name: typed })).then(() => setName(undefined))}
                  testID="event-link-name-save"
                />
              </View>
            </Panel>
            <RowGroup>
              {publicAllowed && event.status !== "Draft" ? (
                <ControlRow
                  first
                  icon="globe"
                  title={t`People outside the server can open it`}
                  description={t`They see the title, the time, the cover and the server's name. Never who is coming.`}
                  control={<Toggle testID="event-link-public" label={t`People outside the server can open it`} value={event.link_public === true} disabled={busy} onChange={(on) => void act(() => setEventLink(client, serverId, event._id, { public: on }))} />}
                />
              ) : null}
              <InfoRow
                first={!(publicAllowed && event.status !== "Draft")}
                icon="x-circle"
                danger
                title={t`Remove the link`}
                text={t`The link stops working at once.`}
                disabled={busy}
                onPress={() =>
                  void act(async () => {
                    await removeEventLink(client, serverId, event._id);
                    setName(undefined);
                  })
                }
                testID="event-link-remove"
              />
            </RowGroup>
          </>
        )}
      </Section>

      {invitedOnly ? (
        <Section title={t`Invitation links`} description={t`A member of the server who opens one joins the invited people.`}>
          {count ? (
            <View testID="event-invitations">
              <RowGroup>
                {(invitations ?? []).map((invitation, i) => {
                  const used = invitation.max_uses ? t`Used ${invitation.uses} of ${invitation.max_uses}` : t`${plural(invitation.uses, { one: "Used # time", other: "Used # times" })}`;
                  const end = until(invitation);
                  return (
                    <InfoRow
                      key={invitation.code}
                      first={i === 0}
                      icon="link"
                      title={invitationLink(base, invitation.code)}
                      text={end ? `${used} · ${t`until ${until(invitation)}`}` : used}
                      testID="event-invitation"
                      end={
                        <View style={{ flexDirection: "row" }}>
                          <RowTool icon={copied === invitation.code ? "check" : "copy"} label={t`Copy the invitation link`} onPress={() => copy(invitation.code, invitationLink(base, invitation.code))} testID="event-invitation-copy" />
                          <RowTool
                            icon="trash"
                            label={t`Remove the invitation link`}
                            disabled={busy}
                            onPress={() =>
                              void act(async () => {
                                await deleteInvitation(client, serverId, event._id, invitation.code);
                                await loadInvitations();
                              })
                            }
                            testID="event-invitation-remove"
                          />
                        </View>
                      }
                    />
                  );
                })}
              </RowGroup>
            </View>
          ) : null}
          <Panel>
            <View style={{ gap: 8 }}>
              <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
                {t`How many people`}
              </AText>
              <SelectField label={t`How many people`} value={usesLabel(uses)} onPress={() => setPicker("uses")} testID="event-invitation-uses" />
            </View>
            <View style={{ gap: 8 }}>
              <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
                {t`Works for`}
              </AText>
              <SelectField label={t`Works for`} value={expiresLabel(expires)} onPress={() => setPicker("expires")} testID="event-invitation-expires" />
            </View>
            <View style={{ flexDirection: "row" }}>
              <Button
                size="md"
                variant="tonal"
                icon="plus"
                label={t`New invitation link`}
                disabled={busy || count >= MAX_INVITATIONS}
                onPress={() =>
                  void act(async () => {
                    await createInvitation(client, serverId, event._id, invitationBody(uses, expires));
                    await loadInvitations();
                  })
                }
                testID="event-invitation-make"
              />
            </View>
            {count >= MAX_INVITATIONS ? (
              <AText variant="small" color={palette.fg2}>
                {t`An event has at most 10 invitation links.`}
              </AText>
            ) : null}
          </Panel>
          <PickerSheet visible={picker === "uses"} title={t`How many people`} value={uses} options={INVITATION_USES.map((n) => ({ value: n as number, label: usesLabel(n) }))} onPick={setUses} onClose={() => setPicker(undefined)} />
          <PickerSheet
            visible={picker === "expires"}
            title={t`Works for`}
            value={expires}
            options={INVITATION_EXPIRES.map((s) => ({ value: s as number, label: expiresLabel(s) }))}
            onPick={setExpires}
            onClose={() => setPicker(undefined)}
          />
        </Section>
      ) : null}

      {error ? (
        <NoteBox tone="danger" inline>
          {error}
        </NoteBox>
      ) : null}

    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Button, Chip, Icon, IconButton } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";

import { ControlRow, InlineError, SettingsSection, Toggle } from "../parts";
import { FieldLabel } from "./controls";
import { TicketRules } from "./TicketRules";
import { PickerSheet, SelectField } from "@/ui/kit/Select";
import { draftOf, MAX_TYPES, newTypeId, sameDraft, type TicketsDraft, type TicketsSettings, ticketsBody, toggleRole, typesReady } from "./ticketsLogic";
import { radius } from "@/theme/tokens";
import { LevelNote, PausedBadge } from "@/ui/server/LevelLock";
import { lockedByLevel, perkLimit, usePerks } from "@/ui/server/perks";
import { openChannel } from "@/ui/server/tickets/OpenTicketSheet";
import { ticketBoard, ticketBoardLine } from "@/ui/server/tickets/ticketLogic";

type Role = { id: string; name: string; colour?: string | null };

/**
 * Overview › Tickets (web: TicketsSettings): members open a private channel
 * with the server's staff. The switch saves at once; where tickets go, who
 * answers, the kinds of ticket, the entry's name and the first message are
 * saved together with Save.
 */
export function TicketsSection({ server }: { server: Server }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const manage = server.havePermission("ManageServer");
  // proposal 0007: how many kinds this server's level allows (saved ones past it are paused)
  const perks = usePerks(server.id);
  const maxTypes = perkLimit(perks, "ticket_types", MAX_TYPES);
  const info = useFields(server, (s) => ({
    roles: s.orderedRoles.map((role) => ({ id: role.id, name: role.name, colour: role.colour })) as Role[],
    categories: (s.categories ?? []).map((category) => ({ id: category.id, title: category.title })),
  }));
  const [stored, setStored] = useState<TicketsSettings | null | undefined>(undefined);
  const [draft, setDraft] = useState<TicketsDraft>(draftOf(undefined));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [loadError, setLoadError] = useState<string>();
  const [picking, setPicking] = useState(false);

  // the SDK does not keep `tickets` yet: read the server's own answer
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    (client.api.get(`/servers/${server.id as ""}` as never) as Promise<{ tickets?: TicketsSettings | null }>)
      .then((raw) => {
        if (!live) return;
        setStored(raw.tickets ?? null);
        setDraft(draftOf(raw.tickets));
      })
      .catch((err: unknown) => {
        if (live) setLoadError(describeError(err));
      });
    return () => {
      live = false;
    };
  }, [client, server.id, attempt]);
  const load = () => setAttempt((n) => n + 1);

  if (!info) return null;
  const on = stored?.enabled === true;
  const dirty = !sameDraft(draft, draftOf(stored));

  async function send(enabled: boolean, values: TicketsDraft) {
    if (!manage || pending) return;
    setPending(true);
    setError(undefined);
    try {
      const tickets = ticketsBody(enabled, values, stored);
      const answer = (await client.api.patch(`/servers/${server.id as ""}` as never, { tickets } as never)) as { tickets?: TicketsSettings | null } | undefined;
      const next = answer && "tickets" in answer ? (answer.tickets ?? null) : { ...tickets };
      setStored(next);
      setDraft(draftOf(next));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPending(false);
    }
  }

  const setType = (id: string, change: Partial<TicketsDraft["types"][number]>) =>
    setDraft((now) => ({ ...now, types: now.types.map((type) => (type.id === id ? { ...type, ...change } : type)) }));

  const roleChips = (chosen: string[], toggle: (id: string) => void, prefix: string) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {info.roles.map((role) => (
        <Chip key={role.id} label={role.name} selected={chosen.includes(role.id)} disabled={!manage} onPress={() => toggle(role.id)} testID={`${prefix}-${role.id}`} />
      ))}
    </View>
  );

  const categoryName = info.categories.find((category) => category.id === draft.category)?.title ?? t`No category`;

  return (
    <>
    <SettingsSection
      title={t({ message: "Tickets", context: "server-settings" })}
      description={t`Members open a private channel with your staff.`}
      readOnly={manage ? undefined : t`Manage server`}
    >
      <View style={{ gap: 16 }}>
        <RowGroup>
          <ControlRow
            first
            icon="ticket"
            title={t`Tickets`}
            description={t`Members get an "Open a ticket" entry in the server's menu.`}
            control={<Toggle label={t`Tickets`} value={on} disabled={!manage || pending || stored === undefined} onChange={() => void send(!on, draftOf(stored))} testID="tickets-switch" />}
          />
          {on ? (
            <View style={{ borderTopWidth: 1, borderTopColor: palette.borderSubtle, paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
              <FieldLabel hint={t`Where a new ticket appears in the channel list.`}>{t`Category for new tickets`}</FieldLabel>
              <SelectField label={t`Category for new tickets`} value={categoryName} disabled={!manage} onPress={() => setPicking(true)} testID="tickets-category" />
            </View>
          ) : null}
        </RowGroup>

        {loadError ? (
          <View style={{ gap: 8, alignItems: "flex-start" }}>
            <InlineError message={loadError} />
            <Button size="sm" variant="tonal" label={t`Try again`} onPress={() => {
                setLoadError(undefined);
                load();
              }} />
          </View>
        ) : null}

        {on ? (
          <>
            <View style={{ gap: 8 }}>
              <SubTitle title={t`Who answers`} text={t`The roles that see and answer tickets.`} />
              {info.roles.length ? (
                roleChips(draft.staff_roles, (id) => setDraft((now) => ({ ...now, staff_roles: toggleRole(now.staff_roles, id) })), "tickets-staff")
              ) : (
                <AText variant="small" color={palette.fg2}>
                  {t`This server has no roles yet. Until it does, only people who can see every channel answer tickets.`}
                </AText>
              )}
            </View>

            <View style={{ gap: 8 }}>
              <SubTitle
                title={t`Kinds of ticket`}
                text={t`With kinds, a member chooses one when opening a ticket, and each kind can go to roles of its own. Without any, there is one kind of ticket.`}
              />
              {draft.types.map((type, index) => (
                <View key={type.id} testID={`tickets-type-${index}`} style={{ gap: 8, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.borderSubtle }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TextField label={t`Name`} maxLength={32} editable={manage} value={type.name} placeholder={t`Support`} onChangeText={(name) => setType(type.id, { name })} />
                    </View>
                    {index >= maxTypes ? <PausedBadge testID={`tickets-type-${index}-paused`} /> : null}
                    <IconButton icon="trash" size="menu" danger disabled={!manage} label={t`Remove this kind`} onPress={() => setDraft((now) => ({ ...now, types: now.types.filter((one) => one.id !== type.id) }))} />
                  </View>
                  {info.roles.length ? (
                    <>
                      <AText variant="caption" weight="bold" color={palette.fg2}>
                        {t`Answered by (none: the roles above)`}
                      </AText>
                      {roleChips(type.staff_roles, (id) => setType(type.id, { staff_roles: toggleRole(type.staff_roles, id) }), `tickets-type-${index}-role`)}
                    </>
                  ) : null}
                </View>
              ))}
              {draft.types.length >= maxTypes && maxTypes < MAX_TYPES && lockedByLevel(perks) ? (
                <LevelNote testID="tickets-types-level" text={t`More kinds of ticket need a Level 3 server. Kinds past the limit stay saved and are paused.`} />
              ) : null}
              {draft.types.length < maxTypes ? (
                <View style={{ alignItems: "flex-start" }}>
                  <Button
                    size="sm"
                    variant="tonal"
                    icon="plus"
                    label={t`Add a kind`}
                    disabled={!manage}
                    testID="tickets-add-type"
                    onPress={() => setDraft((now) => ({ ...now, types: [...now.types, { id: newTypeId(), name: "", staff_roles: [] }] }))}
                  />
                </View>
              ) : null}
            </View>

            <TicketRules server={server} draft={draft} manage={manage} set={(change) => setDraft((now) => ({ ...now, ...change }))} />

            <View style={{ gap: 8 }}>
              <SubTitle title={t`Name of the entry`} text={t`What members see in the server's menu. Empty: "Open a ticket".`} />
              <TextField
                label={t`Name of the entry`}
                maxLength={32}
                editable={manage}
                value={draft.label}
                placeholder={t`Open a ticket`}
                testID="tickets-label"
                onChangeText={(label) => setDraft((now) => ({ ...now, label }))}
              />
            </View>

            <View style={{ gap: 8 }}>
              <SubTitle title={t`First message in a ticket`} />
              <TextField
                label={t`First message in a ticket`}
                multiline
                maxLength={500}
                editable={manage}
                value={draft.message}
                placeholder={t`Tell us what you need and we will answer here.`}
                helper={`${draft.message.length}/500`}
                style={{ minHeight: 80, textAlignVertical: "top" }}
                onChangeText={(message) => setDraft((now) => ({ ...now, message }))}
              />
            </View>

            {dirty ? (
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <Button variant="ghost" label={t`Reset`} disabled={pending} onPress={() => setDraft(draftOf(stored))} />
                <Button label={t`Save`} status={pending ? "submitting" : "ready"} disabled={!typesReady(draft)} testID="tickets-save" onPress={() => void send(true, draft)} />
              </View>
            ) : null}
          </>
        ) : null}

        <AText variant="small" color={palette.fg2}>
          {t`A ticket is a private channel: only the member who opened it, the roles you pick and the people who see every channel can read it.`}
        </AText>
        <InlineError message={error} />
      </View>

      <PickerSheet
        visible={picking}
        title={t`Category for new tickets`}
        value={draft.category || "none"}
        options={[{ value: "none", label: t`No category` }, ...info.categories.map((category) => ({ value: category.id, label: category.title }))]}
        onPick={(value) => setDraft((now) => ({ ...now, category: value === "none" ? "" : value }))}
        onClose={() => setPicking(false)}
        testID="tickets-category-sheet"
      />
    </SettingsSection>
    <TicketBoard server={server} />
    </>
  );
}

/**
 * The tickets of a server that the viewer can see (web: TicketBoard): how
 * many are open, taken and closed, and each ticket with its state.
 */
function TicketBoard({ server }: { server: Server }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  // the SDK keeps each channel's ticket; names are read here so a member loading later shows
  const board = useFields(server, (s) => {
    const nameOf = (id: string | undefined) => (id ? (client.serverMembers.getByKey({ server: s.id, user: id })?.displayName ?? client.users.get(id)?.displayName ?? "") : "");
    const found = ticketBoard(s.channels.filter((c) => c.ticket).map((c) => ({ id: c.id, name: c.name ?? "", ticket: { ...c.ticket! } })));
    return {
      ...found,
      tickets: found.tickets.map((c) => ({ id: c.id, name: c.name, opener: nameOf(c.ticket.openerId), taker: nameOf(c.ticket.claimedById), ticket: c.ticket })),
    };
  });
  if (!board?.total) return null;
  const count = (value: number, label: string, testID?: string) => (
    <View style={{ flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: palette.frame, gap: 2 }}>
      <AText testID={testID} variant="title" weight="bold" color={palette.header}>
        {String(value)}
      </AText>
      <AText variant="small" color={palette.fg2}>
        {label}
      </AText>
    </View>
  );
  return (
    <SettingsSection title={t`Tickets you can see`} description={t`Open, taken and closed tickets, newest first.`}>
      <View testID="ticket-board" style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {count(board.open, t`Open`, "board-open")}
          {count(board.taken, t`Taken`, "board-taken")}
          {count(board.closed, t`Closed`)}
        </View>
        <RowGroup>
          {board.tickets.map((c, i) => {
            const names: Record<string, string> = { [c.ticket.openerId]: c.opener, ...(c.ticket.claimedById ? { [c.ticket.claimedById]: c.taker } : {}) };
            const line = ticketBoardLine(c.ticket, (id) => (id ? (names[id] ?? "") : ""), { closed: t`Closed`, takenBy: (name) => t`Taken by ${name}`, waiting: t`Waiting` });
            return (
              <Pressable
                key={c.id}
                testID="ticket-board-row"
                accessibilityRole="button"
                accessibilityHint={line}
                onPress={() => openChannel(c.id)}
                style={({ pressed }) => ({ minHeight: 56, paddingVertical: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.divider, backgroundColor: pressed ? palette.navSelected : "transparent" })}
              >
                <Icon name="ticket" size="lg" color={palette.iconNeutral} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AText autoDir variant="label" weight="medium" color={palette.fg} numberOfLines={1}>
                    {c.name}
                  </AText>
                  <AText variant="small" color={palette.muted} numberOfLines={2}>
                    {line}
                  </AText>
                </View>
                <Icon name="caret-right" size="md" color={palette.iconMuted} />
              </Pressable>
            );
          })}
        </RowGroup>
      </View>
    </SettingsSection>
  );
}

/** A sub-heading inside the section (web: a SettingsSection title and description) */
function SubTitle({ title, text }: { title: string; text?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <AText variant="smallLoose" weight="semibold" color={palette.fg}>
        {title}
      </AText>
      {text ? (
        <AText variant="smallLoose" color={palette.fg2}>
          {text}
        </AText>
      ) : null}
    </View>
  );
}

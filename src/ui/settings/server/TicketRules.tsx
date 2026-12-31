import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";
import { Chip } from "@/ui/kit";
import { PickerSheet, SelectField } from "@/ui/kit/Select";
import { AText } from "@/ui/kit/Text";

import { ControlRow, Toggle } from "../parts";
import { FieldLabel } from "./controls";
import { MAX_OPEN, MAX_PER_HOUR, sampleName, type TicketRulesDraft, toggleRole } from "./ticketsLogic";

type Picker = "max_open" | "per_hour" | "closed_category" | "log_channel" | "bot" | null;

const NAME_PARTS = ["{number}", "{user}", "{kind}"];

/**
 * Every rule of the server's tickets (web: tickets/TicketRules): what a
 * ticket's channel is called, how many a member keeps open and opens an
 * hour, who may open one, what closing does, where the server notes it all
 * and the bot connected to tickets. Saved with the tickets' Save.
 */
export function TicketRules({ server, draft, set, manage }: { server: Server; draft: TicketRulesDraft; set: (change: Partial<TicketRulesDraft>) => void; manage: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [picker, setPicker] = useState<Picker>(null);
  const info = useFields(server, (s) => ({
    roles: s.orderedRoles.map((role) => ({ id: role.id, name: role.name })),
    categories: (s.categories ?? []).map((category) => ({ id: category.id, title: category.title })),
    // ticket channels are not where the log goes
    channels: s.channels.filter((c) => c.type === "TextChannel" && !(c as unknown as { ticket?: unknown }).ticket).map((c) => ({ id: c.id, name: c.name ?? "" })),
  }));

  // the server's bots, for the ticket bot (web: fetchAllMembers, bots only)
  const [bots, setBots] = useState<{ id: string; name: string }[]>();
  useEffect(() => {
    let live = true;
    server
      .fetchMembers()
      .then(({ members }) => {
        if (!live) return;
        setBots(members.filter((m) => m.user?.bot).map((m) => ({ id: m.id.user, name: m.displayName ?? m.user?.displayName ?? m.id.user })));
      })
      .catch(() => live && setBots([]));
    return () => {
      live = false;
    };
  }, [server]);

  if (!info) return null;
  const numbers = (max: number) => Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  const categoryName = (id: string) => info.categories.find((c) => c.id === id)?.title;
  const channelName = (id: string) => {
    const name = info.channels.find((c) => c.id === id)?.name;
    return name ? `#${name}` : undefined;
  };
  const botName = (id: string) => bots?.find((b) => b.id === id)?.name ?? id;
  const insert = (part: string) => set({ name_format: (draft.name_format + part).slice(0, 32) });

  const subtitle = (title: string, text?: string) => (
    <View style={{ gap: 2 }}>
      <AText variant="bodyTight" weight="semibold" color={palette.header} accessibilityRole="header">
        {title}
      </AText>
      {text ? (
        <AText variant="small" color={palette.fg2}>
          {text}
        </AText>
      ) : null}
    </View>
  );

  const pick = (field: Exclude<Picker, null>, label: string, value: string) => (
    <View style={{ gap: 8 }}>
      <FieldLabel>{label}</FieldLabel>
      <SelectField label={label} value={value} disabled={!manage} onPress={() => setPicker(field)} testID={`tickets-${field}`} />
    </View>
  );

  return (
    <>
      <View style={{ gap: 8 }}>
        {subtitle(t`Ticket channels`, t`The name a new ticket's channel gets. Closed tickets are called closed-0042.`)}
        <TextField
          label={t`Name of a new ticket`}
          maxLength={32}
          editable={manage}
          value={draft.name_format}
          placeholder="ticket-{number}"
          autoCapitalize="none"
          autoComplete="off"
          testID="tickets-name-format"
          onChangeText={(name_format) => set({ name_format })}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <AText variant="small" color={palette.fg2}>
            {t`Fill in:`}
          </AText>
          {NAME_PARTS.map((part) => (
            <Pressable
              key={part}
              accessibilityRole="button"
              accessibilityLabel={part}
              disabled={!manage}
              onPress={() => insert(part)}
              style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: 10, justifyContent: "center", borderRadius: radius.sm, borderWidth: 1, borderColor: palette.borderSubtle, backgroundColor: pressed ? palette.navSelected : palette.field })}
            >
              <AText variant="small" color={palette.fg}>
                {part}
              </AText>
            </Pressable>
          ))}
        </View>
        <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: palette.navSelected }}>
          <Icon name="hash" size="md" color={palette.fg} />
          <AText variant="label" weight="medium" color={palette.fg} testID="tickets-name-sample" style={{ writingDirection: "ltr" }}>
            {sampleName(draft.name_format, t`support`, "sara")}
          </AText>
        </View>
      </View>

      <View style={{ gap: 12 }}>
        {subtitle(t`Limits`)}
        {pick("max_open", t`Open tickets per member`, String(draft.max_open))}
        <AText variant="small" color={palette.fg2}>
          {t`With one, opening again takes them to the ticket they have.`}
        </AText>
        {pick("per_hour", t`New tickets per member in an hour`, String(draft.per_hour))}
        <AText variant="small" color={palette.fg2}>
          {t`Keeps one member from filling the channel list.`}
        </AText>
      </View>

      <View style={{ gap: 8 }}>
        {subtitle(t`Who can open a ticket`, t`No role chosen: every member. With roles: only members who have one of them.`)}
        {info.roles.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {info.roles.map((role) => (
              <Chip key={role.id} label={role.name} selected={draft.open_roles.includes(role.id)} disabled={!manage} onPress={() => set({ open_roles: toggleRole(draft.open_roles, role.id) })} testID={`tickets-open-role-${role.id}`} />
            ))}
          </View>
        ) : (
          <AText variant="small" color={palette.fg2}>
            {t`This server has no roles yet: every member can.`}
          </AText>
        )}
      </View>

      <View style={{ gap: 12 }}>
        {subtitle(t`Closing`)}
        {pick("closed_category", t`Closed tickets go to`, categoryName(draft.closed_category) ?? t`They stay where they are`)}
        <AText variant="small" color={palette.fg2}>
          {t`Keeps open tickets apart from finished ones.`}
        </AText>
        <RowGroup>
          <ControlRow
            first
            icon="lock-simple"
            title={t`Only the team closes tickets`}
            description={t`The member who opened it can't close it.`}
            control={<Toggle label={t`Only the team closes tickets`} value={draft.staff_close_only} disabled={!manage} onChange={() => set({ staff_close_only: !draft.staff_close_only })} testID="tickets-staff-close-only" />}
          />
          <ControlRow
            icon="star"
            title={t`Ask how the help was`}
            description={t`A member closing their ticket gives 1 to 5 stars.`}
            control={<Toggle label={t`Ask how the help was`} value={!draft.no_rating} disabled={!manage} onChange={() => set({ no_rating: !draft.no_rating })} testID="tickets-rating" />}
          />
        </RowGroup>
      </View>

      <View style={{ gap: 8 }}>
        {subtitle(t`Ticket log`, t`The server writes a line there when a ticket is opened, taken, closed or opened again, with who did it.`)}
        {pick("log_channel", t`Log channel`, channelName(draft.log_channel) ?? t`No log`)}
      </View>

      <View style={{ gap: 8 }}>
        {subtitle(t`Ticket bot`, t`A bot of this server joins every ticket. It can open tickets for members, close, take and remind, and it answers the buttons and menus of your own on the ticket messages.`)}
        {bots && !bots.length && !draft.bot ? (
          <AText variant="small" color={palette.fg2}>
            {t`Add a bot to the server first (Apps).`}
          </AText>
        ) : (
          pick("bot", t`Connected bot`, draft.bot ? botName(draft.bot) : t`No bot`)
        )}
      </View>

      <PickerSheet visible={picker === "max_open"} title={t`Open tickets per member`} value={String(draft.max_open)} options={numbers(MAX_OPEN)} onPick={(v) => set({ max_open: Number(v) })} onClose={() => setPicker(null)} />
      <PickerSheet visible={picker === "per_hour"} title={t`New tickets per member in an hour`} value={String(draft.per_hour)} options={numbers(MAX_PER_HOUR)} onPick={(v) => set({ per_hour: Number(v) })} onClose={() => setPicker(null)} />
      <PickerSheet
        visible={picker === "closed_category"}
        title={t`Closed tickets go to`}
        value={draft.closed_category || "stay"}
        options={[{ value: "stay", label: t`They stay where they are` }, ...info.categories.map((c) => ({ value: c.id, label: c.title }))]}
        onPick={(v) => set({ closed_category: v === "stay" ? "" : v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === "log_channel"}
        title={t`Log channel`}
        value={draft.log_channel || "none"}
        options={[{ value: "none", label: t`No log` }, ...info.channels.map((c) => ({ value: c.id, label: `#${c.name}` }))]}
        onPick={(v) => set({ log_channel: v === "none" ? "" : v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === "bot"}
        title={t`Connected bot`}
        value={draft.bot || "none"}
        options={[
          { value: "none", label: t`No bot` },
          ...(bots ?? []).map((b) => ({ value: b.id, label: b.name })),
          // a bot no longer among the members still shows what is saved
          ...(draft.bot && !(bots ?? []).some((b) => b.id === draft.bot) ? [{ value: draft.bot, label: draft.bot }] : []),
        ]}
        onPick={(v) => set({ bot: v === "none" ? "" : v })}
        onClose={() => setPicker(null)}
      />
    </>
  );
}

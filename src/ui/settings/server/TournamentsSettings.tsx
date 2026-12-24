import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { Select } from "@/ui/kit/Select";
import { Loading } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelBadge } from "@/ui/server/LevelLock";
import { limitLocked, perkLimit, usePerks } from "@/ui/server/perks";
import { fetchServerTournaments, fetchSettings, saveSettings } from "@/ui/tournaments/api";
import { PeopleField } from "@/ui/tournaments/PeopleField";
import { useServerTournaments, useSettings } from "@/ui/tournaments/store";
import type { TournamentSettings } from "@/ui/tournaments/types";

import { ConfirmDialog, ControlRow, InlineError, SaveBar, SettingsPage, SettingsSection, Toggle } from "../parts";
import { FieldLabel } from "./controls";

/** Most default referees the contract allows (a server's level may allow fewer) */
const MOST_REFEREES = 20;
const NONE = "";

type Draft = { announce: string; participantRole: string; championRole: string; referees: string[]; publicByDefault: boolean };

const draftOf = (s: TournamentSettings | null | undefined): Draft => ({
  announce: s?.announce_channel ?? NONE,
  participantRole: s?.participant_role ?? NONE,
  championRole: s?.champion_role ?? NONE,
  referees: s?.referees ?? [],
  publicByDefault: s?.public_by_default ?? false,
});

/** The body of PATCH /servers/<id> `{ tournaments }`: the whole settings (they replace the old ones) */
export function settingsBody(enabled: boolean, d: Draft): TournamentSettings {
  return {
    enabled,
    ...(d.announce ? { announce_channel: d.announce } : {}),
    ...(d.participantRole ? { participant_role: d.participantRole } : {}),
    ...(d.championRole ? { champion_role: d.championRole } : {}),
    referees: d.referees,
    public_by_default: d.publicByDefault,
  };
}

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Server settings › Tournaments (proposal 0006, "Turning it on"): the
 * switch, and what every new tournament starts with (announcement channel,
 * the participants' and champion's roles, default referees, listed on
 * Discover). Off by default; turning it off cancels the tournaments that
 * are not over, so it asks first when there are any.
 */
export function TournamentsSettingsPage({ server }: { server: Server }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const manage = useFields(server, (s) => s.havePermission("ManageServer")) ?? false;
  const perks = usePerks(server.id);
  const stored = useSettings(server.id);
  const tournaments = useServerTournaments(server.id);
  const open = tournaments.filter((x) => x.status !== "Finished" && x.status !== "Cancelled").length;
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [loadError, setLoadError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [confirmOff, setConfirmOff] = useState(false);
  const maxRefs = perkLimit(perks, "tournament_referees", MOST_REFEREES);

  useEffect(() => {
    let live = true;
    fetchSettings(client, server.id).catch((err: unknown) => live && setLoadError(describeError(err)));
    // the open tournaments, so turning off can say what it cancels
    fetchServerTournaments(client, server.id).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, server.id, attempt]);

  const info = useFields(server, (s) => ({
    text: s.channels.filter((c) => !c.isVoice).map((c) => ({ id: c.id, name: c.name ?? "" })),
    roles: s.orderedRoles.map((r) => ({ id: r.id, name: r.name })),
  }));

  const base = draftOf(stored);
  const shown = draft ?? base;
  const on = stored?.enabled === true;
  const dirty = !!draft && !same(draft, base);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft({ ...shown, [key]: value });

  const send = async (enabled: boolean, values: Draft) => {
    setSaving(true);
    setError(undefined);
    try {
      await saveSettings(client, server.id, settingsBody(enabled, values));
      setDraft(undefined);
    } catch (err) {
      setError(describeError(err));
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const flip = () => {
    if (on && open > 0) setConfirmOff(true);
    else void send(!on, base).catch(() => undefined);
  };

  const channelOptions = [{ value: NONE, label: t`No announcements` }, ...(info?.text ?? []).map((c) => ({ value: c.id, label: `#${c.name}` }))];
  const roleOptions = [{ value: NONE, label: t`No role` }, ...(info?.roles ?? []).map((r) => ({ value: r.id, label: r.name }))];

  return (
    <SettingsPage
      title={t`Tournaments`}
      description={t`Run game tournaments in this server: registration, check-in, brackets, match rooms and a champion.`}
      testID="server-tournaments"
      footer={<SaveBar dirty={dirty} saving={saving && dirty} error={dirty ? error : undefined} onReset={() => setDraft(undefined)} onSave={() => void send(on, shown).catch(() => undefined)} />}
    >
      {stored === undefined && !loadError ? <Loading /> : null}
      {loadError ? (
        <View style={{ gap: 8, alignItems: "flex-start" }}>
          <InlineError message={loadError} />
          <Button size="sm" variant="tonal" label={t`Try again`} onPress={() => {
              setLoadError(undefined);
              setAttempt((n) => n + 1);
            }} />
        </View>
      ) : null}

      {stored !== undefined ? (
        <SettingsSection title="" readOnly={manage ? undefined : t`Manage server`}>
          <RowGroup>
            <ControlRow
              first
              icon="game-controller"
              title={t`Tournaments`}
              description={on ? t`A Tournaments entry shows beside the channels.` : t`Off: nobody sees tournaments in this server.`}
              control={<Toggle label={t`Tournaments`} value={on} disabled={!manage || saving} onChange={flip} testID="tournaments-switch" />}
            />
          </RowGroup>
          {!dirty ? <InlineError message={error} /> : null}
        </SettingsSection>
      ) : null}

      {on ? (
        <>
          <SettingsSection title={t`New tournaments start with`} description={t`Organisers can change each of these per tournament.`} readOnly={manage ? undefined : t`Manage server`}>
            <View style={{ gap: 16 }}>
              <View style={{ gap: 8 }}>
                <FieldLabel hint={t`Registration, the start, results and the champion are posted here.`}>{t`Announcements`}</FieldLabel>
                <Select label={t`Announcements`} value={shown.announce} options={channelOptions} onChange={(v) => set("announce", v)} disabled={!manage} testID="tournaments-announce" />
              </View>
              <View style={{ gap: 8 }}>
                <FieldLabel hint={t`Everyone registered gets it while the tournament runs.`}>{t`Participant role`}</FieldLabel>
                <Select label={t`Participant role`} value={shown.participantRole} options={roleOptions} onChange={(v) => set("participantRole", v)} disabled={!manage} testID="tournaments-participant-role" />
              </View>
              <View style={{ gap: 8 }}>
                <FieldLabel hint={t`The winners get it.`}>{t`Champion role`}</FieldLabel>
                <Select label={t`Champion role`} value={shown.championRole} options={roleOptions} onChange={(v) => set("championRole", v)} disabled={!manage} testID="tournaments-champion-role" />
              </View>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <FieldLabel hint={t`They settle disputes, set results and can disqualify. Up to ${maxRefs}.`}>{t`Referees`}</FieldLabel>
                  </View>
                  {limitLocked(perks, "tournament_referees", MOST_REFEREES) ? <LevelBadge testID="tournaments-referees-lock" /> : null}
                </View>
                <PeopleField serverId={server.id} value={shown.referees} onChange={(ids) => set("referees", ids)} max={maxRefs} addLabel={t`Add a referee`} pickTitle={t`Referees`} disabled={!manage} testID="tournaments-referees" />
              </View>
            </View>
          </SettingsSection>

          <SettingsSection title={t`Discover`} readOnly={manage ? undefined : t`Manage server`}>
            <RowGroup>
              <ControlRow
                first
                icon="compass"
                title={t`List new tournaments on Discover`}
                description={t`Anyone on Zrzur can find them and join the server to enter.`}
                control={<Toggle label={t`List new tournaments on Discover`} value={shown.publicByDefault} disabled={!manage} onChange={(v) => set("publicByDefault", v)} testID="tournaments-public" />}
              />
            </RowGroup>
          </SettingsSection>

          <AText variant="small" color={palette.fg2}>
            {t`Who runs tournaments: the owner and roles with "Manage tournaments" (Roles › Permissions).`}
          </AText>
        </>
      ) : null}

      <ConfirmDialog
        visible={confirmOff}
        title={t`Turn tournaments off?`}
        text={open === 1 ? t`1 tournament is not over. Turning tournaments off cancels it for everyone.` : t`${open} tournaments are not over. Turning tournaments off cancels them for everyone.`}
        confirm={t`Turn off and cancel`}
        onConfirm={() => send(false, base)}
        onClose={() => setConfirmOff(false)}
      />
    </SettingsPage>
  );
}

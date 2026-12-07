import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId, useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { MemberPickerSheet } from "@/ui/settings/channel/MemberPickerSheet";

import { addSubstitute, removeSubstitute, swapPlayer } from "./api";
import { LIMITS, substituteSeats } from "./logic";
import { useLoadUsers, usePersonName } from "./PeopleField";
import type { Participant, Tournament } from "./types";

/**
 * A team's substitutes (proposal 0006, "What Discord communities ask
 * for"): the captain invites up to two (invitations count), withdraws an
 * invitation, takes one off, or swaps one in for a player between matches
 * (the player becomes the substitute). An invitation shows as pending until
 * the person accepts it on the tournament's page. A substitute can step
 * down. Everyone in the team sees them.
 */
export function Substitutes({ tournament: tt, entry }: { tournament: Tournament; entry: Participant }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const server = useServer(tt.server);
  const nameOf = usePersonName();
  const [picking, setPicking] = useState(false);
  const [swapping, setSwapping] = useState<string>();
  const [out, setOut] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const subs = entry.substitutes ?? [];
  const pending = entry.invited_substitutes ?? [];
  useLoadUsers([...subs, ...pending]);
  const captain = entry.captain === me;
  const open = tt.status !== "Finished" && tt.status !== "Cancelled";
  if (tt.team_size < 2 || (!subs.length && !pending.length && !(captain && open))) return null;
  const players = entry.members.filter((id) => id !== entry.captain);

  const act = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(undefined);
    try {
      await action();
      setSwapping(undefined);
      setOut(undefined);
      setPicking(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <View style={{ gap: 8 }} testID="entry-substitutes">
      <AText variant="caption" weight="semibold" color={palette.fg2}>
        {t`Substitutes (${substituteSeats(entry)} of ${LIMITS.substitutes})`}
      </AText>
      {subs.map((id) => (
        <View key={id} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }} testID={`substitute-${id}`}>
            <Icon name="arrows-down-up" size="sm" color={palette.fg2} />
            <AText autoDir variant="label" color={palette.fg} style={{ flex: 1 }} numberOfLines={1}>
              {nameOf(id, tt.server)}
            </AText>
            {captain && open && players.length ? <Button size="sm" variant="tonal" label={t`Swap in`} testID={`substitute-swap-${id}`} onPress={() => setSwapping(swapping === id ? undefined : id)} /> : null}
            {(captain && open) || id === me ? (
              <Button
                size="sm"
                variant="ghost"
                icon="x"
                label={id === me && !captain ? t`Step down` : t`Remove`}
                accessibilityLabel={id === me && !captain ? t`Step down as substitute` : t`Remove ${nameOf(id, tt.server)}`}
                status={busy === `remove-${id}` ? "submitting" : "ready"}
                testID={`substitute-remove-${id}`}
                onPress={() => void act(`remove-${id}`, () => removeSubstitute(client, tt.server, tt._id, entry._id, id))}
              />
            ) : null}
          </View>
          {swapping === id ? (
            <View style={{ gap: 8 }} testID="substitute-swap">
              <AText variant="small" color={palette.fg2}>
                {t`Who sits out? They become a substitute.`}
              </AText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {players.map((p) => (
                  <Chip key={p} label={nameOf(p, tt.server)} radio selected={out === p} testID={`substitute-out-${p}`} onPress={() => setOut(p)} />
                ))}
              </View>
              <Button
                label={out ? t`${nameOf(id, tt.server)} plays for ${nameOf(out, tt.server)}` : t`Choose who sits out`}
                disabled={!out}
                status={busy === "swap" ? "submitting" : "ready"}
                testID="substitute-swap-send"
                onPress={() => out && void act("swap", () => swapPlayer(client, tt.server, tt._id, entry._id, out, id))}
              />
            </View>
          ) : null}
        </View>
      ))}
      {pending.map((id) => (
        <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }} testID={`substitute-invited-${id}`}>
          <Icon name="envelope" size="sm" color={palette.muted} />
          <AText autoDir variant="label" color={palette.muted} style={{ flex: 1 }} numberOfLines={1}>
            {t`${nameOf(id, tt.server)} (invited)`}
          </AText>
          {captain ? (
            <Button
              size="sm"
              variant="ghost"
              icon="x"
              label={t`Withdraw`}
              accessibilityLabel={t`Withdraw the invitation to ${nameOf(id, tt.server)}`}
              status={busy === `remove-${id}` ? "submitting" : "ready"}
              testID={`substitute-withdraw-${id}`}
              onPress={() => void act(`remove-${id}`, () => removeSubstitute(client, tt.server, tt._id, entry._id, id))}
            />
          ) : null}
        </View>
      ))}
      {captain && pending.length ? (
        <AText variant="small" color={palette.fg2}>
          {t`An invited substitute joins once they accept on the tournament's page.`}
        </AText>
      ) : null}
      {captain && open && substituteSeats(entry) < LIMITS.substitutes && server ? (
        <View style={{ flexDirection: "row" }}>
          <Button size="sm" variant="tonal" icon="user-plus" label={t`Invite a substitute`} testID="substitute-add" onPress={() => setPicking(true)} />
        </View>
      ) : null}
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
      {server && captain ? (
        <MemberPickerSheet
          server={server}
          visible={picking}
          title={t`Invite a substitute`}
          exclude={[...entry.members, ...entry.invited, ...subs, ...pending]}
          busy={busy?.startsWith("add-") ? busy.slice(4) : undefined}
          error={error}
          onPick={(member) => void act(`add-${member.id.user}`, () => addSubstitute(client, tt.server, tt._id, entry._id, member.id.user))}
          onClose={() => setPicking(false)}
          testID="substitute-picker"
        />
      ) : null}
    </View>
  );
}

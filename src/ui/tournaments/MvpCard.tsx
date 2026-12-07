import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { useNow } from "@/ui/events/useNow";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { RadioDot } from "@/ui/kit/Checkbox";
import { Card, SheetHeader } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { Sheet } from "@/ui/kit/Sheet";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { isolate } from "@/ui/kit/bidi";

import { fetchMvp, voteMvp } from "./api";
import { useTournamentLabels } from "./labels";
import { Block } from "./parts";
import { useLoadUsers, usePersonName } from "./PeopleField";
import type { Participant, Tournament, TournamentMvp } from "./types";

/** Entries whose players may vote and be voted for (the server's `played`) */
const played = (p: Participant) => p.status === "Registered" || p.status === "CheckedIn" || p.status === "Eliminated";

/** How many vote counts the card shows */
const TOP = 5;

/**
 * The most valuable player (proposal 0006, "What Discord communities ask
 * for"): after the final everyone who played votes once for another player;
 * the vote closes a few days later and the winner gets a trophy on their
 * profile. Shows the result once there is one.
 */
export function MvpCard(props: { tournament: Tournament; participants: Participant[] }) {
  // the vote is only after the end: before it, no card and no clock
  if (props.tournament.status !== "Finished") return null;
  return <FinishedMvp {...props} />;
}

function FinishedMvp({ tournament: tt, participants }: { tournament: Tournament; participants: Participant[] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const labels = useTournamentLabels();
  const nameOf = usePersonName();
  const [state, setState] = useState<TournamentMvp | null>();
  const [picking, setPicking] = useState(false);
  const now = useNow(60_000);
  const finished = tt.status === "Finished";
  useEffect(() => {
    if (!finished) return;
    let live = true;
    fetchMvp(client, tt.server, tt._id).then(
      (value) => live && setState(value),
      // an older tournament without an end time, or a node without the vote
      () => live && setState(null),
    );
    return () => {
      live = false;
    };
  }, [client, tt.server, tt._id, finished, tt.mvp]);
  const counts = state?.counts ?? [];
  useLoadUsers([...counts.slice(0, TOP).map((c) => c.user), ...(state?.mvp ? [state.mvp] : tt.mvp ? [tt.mvp] : [])]);
  if (!finished || (!state && !tt.mvp)) return null;

  const winner = state?.mvp ?? tt.mvp;
  const open = !!state && !winner && !tt.mvp_closed && Date.parse(state.closes_at) > now;
  const players = participants.filter(played).flatMap((p) => p.members);
  const canVote = open && !!me && players.includes(me);

  return (
    <Block title={t`Most valuable player`} testID="mvp">
      <Card gap={8}>
        {winner ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }} testID="mvp-winner">
            <Icon name="medal" size="xl" color={palette.warningText} />
            <AText autoDir variant="subheadingTight" weight="bold" color={palette.header} style={{ flex: 1 }}>
              {nameOf(winner, tt.server)}
            </AText>
          </View>
        ) : (
          <AText variant="label" color={palette.fg2}>
            {open ? t`Everyone who played votes for another player until ${labels.when(state!.closes_at)}.` : t`The vote is closed.`}
          </AText>
        )}
        {counts.slice(0, TOP).map((c) => (
          <View key={c.user} testID={`mvp-count-${c.user}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
            <AText autoDir variant="label" weight={c.user === state?.mine ? "bold" : "regular"} color={palette.fg} style={{ flex: 1 }} numberOfLines={1}>
              {nameOf(c.user, tt.server)}
            </AText>
            <AText variant="label" color={palette.fg2}>
              {t`${plural(c.votes, { one: "# vote", other: "# votes" })}`}
            </AText>
          </View>
        ))}
        {canVote && state?.mine ? (
          // one vote, kept: the backend refuses a second one (already_voted)
          <AText autoDir variant="label" color={palette.fg2} testID="mvp-voted">
            {t`You voted for ${isolate(nameOf(state.mine, tt.server))}.`}
          </AText>
        ) : canVote ? (
          <Button variant="primary" icon="medal" label={t`Vote`} testID="mvp-vote" onPress={() => setPicking(true)} />
        ) : null}
      </Card>
      {canVote && !state?.mine ? (
        <VoteSheet
          visible={picking}
          tournament={tt}
          candidates={[...new Set(players)].filter((id) => id !== me)}
          mine={state?.mine ?? undefined}
          onVoted={(value) => {
            setState(value);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </Block>
  );
}

function VoteSheet({ visible, tournament: tt, candidates, mine, onVoted, onClose }: { visible: boolean; tournament: Tournament; candidates: string[]; mine?: string; onVoted: (v: TournamentMvp) => void; onClose: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const nameOf = usePersonName();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  useLoadUsers(visible ? candidates.slice(0, 200) : []);
  const q = query.trim().toLowerCase();
  const shown = candidates
    .map((id) => ({ id, name: nameOf(id, tt.server) }))
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 100);
  const vote = async (user: string) => {
    setBusy(user);
    setError(undefined);
    try {
      onVoted(await voteMvp(client, tt.server, tt._id, user));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} testID="mvp-sheet">
      <View style={{ gap: 12 }}>
        <SheetHeader title={t`Vote for the most valuable player`} />
        {candidates.length > 8 ? <TextField testID="mvp-search" label={t`Search players`} value={query} onChangeText={setQuery} autoCapitalize="none" /> : null}
        {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
        <RowGroup>
          {shown.map((c, i) => (
            <ListRow
              key={c.id}
              first={i === 0}
              testID={`mvp-candidate-${c.id}`}
              leading={<RadioDot on={c.id === mine} />}
              title={c.name}
              autoDir
              disabled={!!busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: c.id === mine, busy: busy === c.id }}
              onPress={() => void vote(c.id)}
            />
          ))}
        </RowGroup>
      </View>
    </Sheet>
  );
}

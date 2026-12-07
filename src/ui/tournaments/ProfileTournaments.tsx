import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { AText } from "@/ui/kit/Text";
import { Chip, ChipText, Section, useInk } from "@/ui/profile/parts";

import { PAGE, profileTournaments } from "./api";
import { useTournamentsAvailable } from "./hooks";
import { useTournamentLabels } from "./labels";
import { openTournament } from "./parts";
import type { ProfileTournaments as Data } from "./types";

/** At most this many tournaments under the trophies */
const SHOWN = 5;

/** A profile's tournaments; `more` reads the next page (30 at a time) while there may be one */
export type ProfileData = Data & { more?: () => void };

/**
 * A person's tournaments for their profile (GET /users/<id>/tournaments,
 * which keeps to the profile's privacy): undefined while unknown or when
 * there is nothing to show.
 */
export function useProfileTournaments(userId: string, wanted: boolean): ProfileData | undefined {
  const client = useClient();
  const available = useTournamentsAvailable();
  const [data, setData] = useState<{ for: string; value: Data | null; full: boolean }>();
  const busy = useRef(false);
  useEffect(() => {
    if (!wanted || !available) return;
    let live = true;
    profileTournaments(client, userId).then(
      (value) => live && setData({ for: userId, value, full: value.entries.length >= PAGE.profile }),
      () => live && setData({ for: userId, value: null, full: false }),
    );
    return () => {
      live = false;
    };
  }, [client, userId, wanted, available]);
  const value = data?.for === userId ? data.value : null;
  const after = value?.entries[value.entries.length - 1]?.participant._id;
  const more = useCallback(() => {
    if (busy.current || !after) return;
    busy.current = true;
    profileTournaments(client, userId, after)
      .then(
        (page) =>
          setData((old) =>
            old?.for === userId && old.value
              ? { for: userId, value: { entries: [...old.value.entries, ...page.entries.filter((e) => !old.value!.entries.some((o) => o.participant._id === e.participant._id))], trophies: old.value.trophies }, full: page.entries.length >= PAGE.profile }
              : old,
          ),
        () => undefined,
      )
      .finally(() => {
        busy.current = false;
      });
  }, [client, userId, after]);
  if (!value || (!value.entries.length && !value.trophies.length)) return undefined;
  return data?.full ? { ...value, more } : value;
}

/** Tournaments on the profile: the trophies first, then the latest tournaments played */
export function ProfileTournaments({ data, first }: { data: ProfileData; first: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const labels = useTournamentLabels();
  const [shown, setShown] = useState(SHOWN);
  const won = new Set(data.trophies.map((e) => e.tournament._id));
  const all = data.entries.filter((e) => !won.has(e.tournament._id));
  const played = all.slice(0, shown);
  const showMore = () => {
    setShown((n) => n + SHOWN);
    // past what is loaded: the next page
    if (shown + SHOWN > all.length) data.more?.();
  };
  return (
    <Section first={first} title={t`Tournaments`}>
      {data.trophies.length ? (
        <View testID="profile-trophies" accessibilityLabel={t`Trophies`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {data.trophies.map((e) => (
            <Chip
              key={e.tournament._id}
              testID={`profile-trophy-${e.tournament._id}`}
              label={e.champion || !e.mvp ? t`Champion of ${e.tournament.name}` : t`Most valuable player of ${e.tournament.name}`}
              leading={<Icon name={e.champion || !e.mvp ? "crown" : "medal"} size="sm" color={ink.ink} />}
              onPress={() => openTournament(e.tournament.server, e.tournament._id)}
            >
              <ChipText strong>{e.tournament.name}</ChipText>
            </Chip>
          ))}
        </View>
      ) : null}
      {played.length ? (
        <View style={{ gap: 4 }}>
          {played.map((e) => (
            <Pressable
              key={e.tournament._id}
              testID={`profile-tournament-${e.tournament._id}`}
              accessibilityRole="button"
              onPress={() => openTournament(e.tournament.server, e.tournament._id)}
              style={({ pressed }) => ({ minHeight: 44, borderRadius: radius.row, paddingHorizontal: 8, marginHorizontal: -8, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? ink.chipPressed : "transparent" })}
            >
              <Icon name="game-controller" size="md" color={ink.ink2} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AText autoDir variant="label" weight="semibold" color={ink.ink} numberOfLines={1}>
                  {e.tournament.name}
                </AText>
                <AText variant="small" color={ink.ink2} numberOfLines={1}>
                  {[e.tournament.game?.name, e.participant?.name !== e.tournament.name && e.tournament.team_size > 1 ? e.participant?.name : "", labels.participant(e.participant.status).label].filter(Boolean).join(" · ")}
                </AText>
              </View>
            </Pressable>
          ))}
          {all.length > shown || data.more ? (
            <Chip testID="profile-tournaments-more" label={t`Show more tournaments`} onPress={showMore}>
              <ChipText>{t`Show more`}</ChipText>
            </Chip>
          ) : null}
        </View>
      ) : null}
    </Section>
  );
}

import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { Chip, ChipText, Section } from "@/ui/profile/parts";

import { userTeams } from "./api";
import { useTeamsAvailable } from "./hooks";
import { useTeamLabels } from "./labels";
import { TeamLogo } from "./parts";
import { TeamTag, openTeam } from "./TeamTag";
import type { Team, TeamRole } from "./types";

type Entry = { team: Team; role: TeamRole };

/**
 * A person's teams for their profile (GET /users/<id>/teams, which keeps to
 * the profile's privacy): undefined while unknown or when there are none.
 */
export function useProfileTeams(userId: string, wanted: boolean): Entry[] | undefined {
  const client = useClient();
  const available = useTeamsAvailable();
  const [data, setData] = useState<{ for: string; value: Entry[] }>();
  useEffect(() => {
    if (!wanted || !available) return;
    let live = true;
    userTeams(client, userId).then(
      (value) => live && setData({ for: userId, value }),
      () => live && setData({ for: userId, value: [] }),
    );
    return () => {
      live = false;
    };
  }, [client, userId, wanted, available]);
  const value = data?.for === userId ? data.value : undefined;
  return value?.length ? value : undefined;
}

/** Teams on the profile: a chip per team with its logo, tag, name and role */
export function ProfileTeams({ data, first, onLeave }: { data: Entry[]; first: boolean; onLeave?: () => void }) {
  const { t } = useLingui();
  const labels = useTeamLabels();
  return (
    <Section first={first} title={t`Teams`}>
      <View testID="profile-teams" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {data.map((e) => (
          <Chip
            key={e.team._id}
            testID={`profile-team-${e.team._id}`}
            label={`${e.team.name}, ${labels.role(e.role)}`}
            leading={<TeamLogo team={e.team} size={16} />}
            onPress={() => {
              onLeave?.();
              openTeam(e.team._id);
            }}
          >
            <TeamTag team={{ id: e.team._id, tag: e.team.tag, colour: e.team.tag_colour ?? undefined }} inert />
            <ChipText strong>{`${e.team.name} · ${labels.role(e.role)}`}</ChipText>
          </Chip>
        ))}
      </View>
    </Section>
  );
}

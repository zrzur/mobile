import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { Button } from "@/ui/kit/Button";
import { Choices, InlineError, SettingsSection } from "@/ui/settings/parts";

import { setShownTeam, userTeams } from "./api";
import { useTeamsAvailable } from "./hooks";
import { useShownTeam } from "./store";
import type { Team } from "./types";

const NONE = "none";

/**
 * Profile settings › Team tag (proposal 0008): the tag of one of your teams
 * beside your name, or none. As the web app's Edit profile.
 */
export function TeamTagSetting() {
  const { t } = useLingui();
  const client = useClient();
  const me = useSelfId();
  const available = useTeamsAvailable();
  const shown = useShownTeam(me);
  const [teams, setTeams] = useState<Team[]>();
  const [picked, setPicked] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!me || !available) return;
    let live = true;
    userTeams(client, me).then(
      (list) => live && setTeams(list.map((x) => x.team)),
      () => live && setTeams([]),
    );
    return () => {
      live = false;
    };
  }, [client, me, available]);

  const value = picked ?? shown?.id ?? NONE;
  const choose = async (next: string) => {
    if (!me || next === value) return;
    setPicked(next);
    setError(undefined);
    try {
      await setShownTeam(client, me, next === NONE ? null : (teams?.find((x) => x._id === next) ?? null));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPicked(undefined);
    }
  };

  if (!available) return null;
  return (
    <SettingsSection title={t`Team tag`} description={t`The tag of one of your teams beside your name, in chats, member lists and your profile.`}>
      <View style={{ gap: 12 }} testID="settings-team-tag">
        {teams?.length ? (
          <Choices
            label={t`Show tag`}
            value={value}
            options={[{ value: NONE, title: t`Don't show a tag` }, ...teams.map((x) => ({ value: x._id, title: `[${x.tag}] ${x.name}` }))]}
            onChange={(next) => void choose(next)}
          />
        ) : teams ? (
          <Button size="sm" variant="tonal" label={t`Join or create a team to show its tag.`} onPress={() => router.push("/teams")} testID="settings-team-tag-none" />
        ) : null}
        {error ? <InlineError message={error} /> : null}
        {teams?.length ? (
          <View style={{ alignItems: "flex-start" }}>
            <Button size="sm" variant="text" label={t`Your teams`} onPress={() => router.push("/teams")} testID="settings-team-tag-teams" />
          </View>
        ) : null}
      </View>
    </SettingsSection>
  );
}

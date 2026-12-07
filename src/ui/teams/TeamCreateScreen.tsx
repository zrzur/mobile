import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { KeyboardSafeScreen, KeyboardScrollView } from "@/ui/kit/keyboard";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { createTeam } from "./api";
import { useTeamLabels } from "./labels";
import { FREE, LANGUAGES, LIMITS, REGIONS, draftProblem, normaliseTag } from "./logic";
import { Block } from "./parts";
import { TeamTag } from "./TeamTag";
import type { TeamDraft, TeamDraftProblem } from "./types";

/** A caption over chips */
function Caption({ children, hint }: { children: string; hint?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <AText variant="caption" weight="semibold" color={palette.fg2}>
        {children}
      </AText>
      {hint ? (
        <AText variant="small" color={palette.muted}>
          {hint}
        </AText>
      ) : null}
    </View>
  );
}

/**
 * Create a team (proposal 0008): name, tag, description, games, region and
 * languages. The logo, banner, tag colour and recruiting are set on the web.
 */
export function TeamCreateScreen() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const insets = useSafeAreaInsets();
  const labels = useTeamLabels();
  const [draft, setDraft] = useState<TeamDraft>({ name: "", tag: "", description: "", games: [], languages: [] });
  const [game, setGame] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = <K extends keyof TeamDraft>(key: K, value: TeamDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const problem = draftProblem(draft);
  const bad = (field: TeamDraftProblem) => (tried && problem === field ? labels.problem(field) : undefined);

  const addGame = () => {
    const name = game.trim().slice(0, LIMITS.game);
    if (!name || draft.games.includes(name) || draft.games.length >= LIMITS.games) return;
    set("games", [...draft.games, name]);
    setGame("");
  };

  const submit = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setError(undefined);
    try {
      const team = await createTeam(client, draft);
      router.replace({ pathname: "/team/[id]", params: { id: team._id } });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView testID="team-create" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      <ScreenHeader back modal>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
          {t`Create a team`}
        </AText>
      </ScreenHeader>
      <KeyboardSafeScreen inset={insets.bottom}>
        <KeyboardScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 32 }}>
          <Block title={t`Name and tag`}>
            <TextField testID="team-create-name" label={t`Team name`} value={draft.name} onChangeText={(v) => set("name", v)} maxLength={LIMITS.name} error={bad("name")} />
            <TextField
              testID="team-create-tag"
              label={t`Tag`}
              helper={t`A tag has 2 to 4 letters (A–Z or Arabic) or digits.`}
              value={draft.tag}
              onChangeText={(v) => set("tag", normaliseTag(v))}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={4}
              error={bad("tag")}
            />
            {draft.tag ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <AText variant="small" color={palette.fg2}>
                  {t`Beside your name:`}
                </AText>
                <TeamTag team={{ id: "draft", tag: draft.tag }} inert testID="team-create-preview" />
              </View>
            ) : null}
          </Block>
          <Block title={t`About the team`}>
            <TextField
              testID="team-create-description"
              label={t`Description`}
              helper={t`What you play, when you play and what you are looking for.`}
              value={draft.description}
              onChangeText={(v) => set("description", v)}
              maxLength={LIMITS.description}
              multiline
              error={bad("description")}
            />
            <Caption hint={t`Up to ${LIMITS.games} games.`}>{t`Games`}</Caption>
            {draft.games.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {draft.games.map((g) => (
                  <Chip key={g} label={g} selected onPress={() => set("games", draft.games.filter((x) => x !== g))} testID={`team-create-game-${g}`} />
                ))}
              </View>
            ) : null}
            {draft.games.length < LIMITS.games ? (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <TextField
                  testID="team-create-game"
                  containerStyle={{ flex: 1 }}
                  label={t`Add a game`}
                  placeholder={t`e.g. EA SPORTS FC, Valorant, Chess`}
                  value={game}
                  onChangeText={setGame}
                  onSubmitEditing={addGame}
                  maxLength={LIMITS.game}
                />
                <Button size="sm" variant="tonal" icon="plus" label={t`Add`} disabled={!game.trim()} testID="team-create-game-add" onPress={addGame} />
              </View>
            ) : null}
            <Caption>{t`Region`}</Caption>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <Chip radio label={t`Any region`} selected={!draft.region} onPress={() => set("region", undefined)} testID="team-create-region-none" />
              {REGIONS.map((r) => (
                <Chip key={r} radio label={labels.region(r)} selected={draft.region === r} onPress={() => set("region", r)} testID={`team-create-region-${r}`} />
              ))}
            </ScrollView>
            <Caption>{t`Languages`}</Caption>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {LANGUAGES.map((code) => {
                const on = draft.languages.includes(code);
                return (
                  <Chip
                    key={code}
                    label={labels.language(code)}
                    selected={on}
                    onPress={() => set("languages", on ? draft.languages.filter((x) => x !== code) : [...draft.languages, code])}
                    testID={`team-create-language-${code}`}
                  />
                );
              })}
            </View>
          </Block>
          <NoteBox tone="info">{t`You become the captain. A person can be in up to ${FREE.teamsPerUser} teams.`}</NoteBox>
          {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
        </KeyboardScrollView>
        <View style={{ flexDirection: "row", gap: 8, padding: 16, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
          <Button grow label={t`Create team`} status={busy ? "submitting" : "ready"} disabled={busy} testID="team-create-submit" onPress={() => void submit()} />
        </View>
      </KeyboardSafeScreen>
    </SafeAreaView>
  );
}

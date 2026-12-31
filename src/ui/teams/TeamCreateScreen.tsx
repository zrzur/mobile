import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { toAuthError } from "@/auth/flow";
import { humanFileSize } from "@/chat/limits";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { KeyboardSafeScreen, KeyboardScrollView } from "@/ui/kit/keyboard";
import { Loading, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { ControlRow, Toggle } from "@/ui/settings/parts";

import { createTeam, editTeam, fetchTeam, uploadTeamFile } from "./api";
import { useTeamLabels } from "./labels";
import { FREE, LANGUAGES, LIMITS, PLUS, REGIONS, TAG_COLOURS, draftProblem, editChanges, fileUrl, logoSizeCap, logoTooLarge, lookDraftOf, normaliseTag, teamHasPlus } from "./logic";
import { Block, FeatherHint } from "./parts";
import { TeamTag } from "./TeamTag";
import type { Team, TeamDraft, TeamDraftProblem, TeamLookDraft } from "./types";

type Picked = { uri: string; name: string; type: string; size?: number };

/** A picture from the library, cropped as the server's own (Overview) */
async function pick(aspect: [number, number]): Promise<Picked | undefined> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect, quality: 0.92 });
  if (result.canceled) return undefined;
  const a = result.assets[0];
  return { uri: a.uri, name: a.fileName ?? "image.jpg", type: a.mimeType ?? "image/jpeg", size: a.fileSize };
}

/** What uploads: the picked file without the size we read */
const fileOf = ({ uri, name, type }: Picked) => ({ uri, name, type });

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

/** Create a team (proposal 0008): name, tag, description, games, region and languages */
export function TeamCreateScreen() {
  return <TeamForm editing={false} />;
}

/** Edit a team (the captain): also the logo, banner, tag colour and recruiting */
export function TeamEditScreen({ teamId }: { teamId: string }) {
  const client = useClient();
  const [team, setTeam] = useState<Team>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let live = true;
    fetchTeam(client, teamId).then(
      (found) => live && setTeam(found),
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
  }, [client, teamId]);
  return <TeamForm editing team={team} loadError={error} />;
}

function TeamForm({ editing, team, loadError }: { editing: boolean; team?: Team; loadError?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView testID={editing ? "team-edit" : "team-create"} style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      <ScreenHeader back modal>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
          {editing ? t`Edit team` : t`Create a team`}
        </AText>
      </ScreenHeader>
      {loadError ? (
        <View style={{ padding: 16 }}>
          <NoteBox tone="danger">{loadError}</NoteBox>
        </View>
      ) : editing && !team ? (
        <Loading />
      ) : (
        <Fields key={team?._id ?? "new"} team={team} media={client.configuration?.features?.autumn?.url} inset={insets.bottom} />
      )}
    </SafeAreaView>
  );
}

function Fields({ team, media, inset }: { team?: Team; media?: string; inset: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTeamLabels();
  const [draft, setDraft] = useState<TeamDraft>(() =>
    team
      ? { name: team.name, tag: team.tag, description: team.description ?? "", games: [...team.games], region: team.region ?? undefined, languages: [...team.languages] }
      : { name: "", tag: "", description: "", games: [], languages: [] },
  );
  const [look, setLook] = useState<TeamLookDraft>(() => lookDraftOf(team));
  const [game, setGame] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // a logo refused for its size (before upload, or by the server), and whether Feather allows a larger one
  const [logoRefused, setLogoRefused] = useState<{ text: string; feather: boolean }>();
  const set = <K extends keyof TeamDraft>(key: K, value: TeamDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setL = <K extends keyof TeamLookDraft>(key: K, value: TeamLookDraft[K]) => setLook((d) => ({ ...d, [key]: value }));
  const problem = draftProblem(draft);
  const bad = (field: TeamDraftProblem) => (tried && problem === field ? labels.problem(field) : undefined);
  // the captain's Feather raises these; the server's perks say what holds now
  const paidLooks = !!team?.perks?.team_banner;
  const maxQuestions = team?.perks?.team_questions ?? FREE.questions;
  const logoCap = logoSizeCap(team);

  const pickLogo = async () => {
    const picked = await pick([1, 1]);
    if (!picked) return;
    if (logoCap !== undefined && logoTooLarge(picked.size, logoCap)) {
      const size = humanFileSize(picked.size ?? 0);
      const max = humanFileSize(logoCap);
      setLogoRefused({ text: t`This logo is ${size}. A team logo can be at most ${max}.`, feather: !teamHasPlus(team) });
      return;
    }
    setLogoRefused(undefined);
    setL("logo", picked);
  };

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
    setLogoRefused(undefined);
    try {
      if (!team) {
        const made = await createTeam(client, draft);
        router.replace({ pathname: "/team/[id]", params: { id: made._id } });
        return;
      }
      const uploads: { logo?: string; banner?: string } = {};
      if (look.logo && look.logo !== "remove") uploads.logo = await uploadTeamFile(client, "icons", fileOf(look.logo));
      if (look.banner && look.banner !== "remove") uploads.banner = await uploadTeamFile(client, "banners", fileOf(look.banner));
      await editTeam(client, team._id, editChanges(team, draft, look, uploads));
      router.back();
    } catch (err) {
      const failed = toAuthError(err);
      if (failed.type === "TeamLogoTooLarge") {
        // the server refused the logo for its size: drop it and say why next to it
        const plusMax = failed.body.plus_max;
        setLogoRefused({ text: describeError(err), feather: typeof plusMax === "number" && !teamHasPlus(team) });
        setL("logo", undefined);
      } else setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const logoUrl = look.logo === "remove" ? undefined : look.logo ? look.logo.uri : fileUrl(media, team?.logo, "icons");
  const bannerUrl = look.banner === "remove" ? undefined : look.banner ? look.banner.uri : fileUrl(media, team?.banner, "banners");

  return (
    <KeyboardSafeScreen inset={inset}>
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
              <TeamTag team={{ id: "draft", tag: draft.tag, colour: paidLooks ? look.tagColour || undefined : undefined }} inert testID="team-create-preview" />
            </View>
          ) : null}
        </Block>

        {team ? (
          <Block title={t`Pictures`} testID="team-edit-pictures">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <Avatar url={logoUrl} name={draft.name} size={56} square />
              <Button size="sm" variant="tonal" icon="image" label={t`Upload logo`} testID="team-edit-logo" onPress={() => void pickLogo()} />
              {logoUrl ? <Button size="sm" variant="text" label={t`Remove`} testID="team-edit-logo-remove" onPress={() => setL("logo", "remove")} /> : null}
            </View>
            {logoRefused ? (
              <View style={{ gap: 4 }} testID="team-edit-logo-refused">
                <NoteBox tone="danger">{logoRefused.text}</NoteBox>
                {logoRefused.feather ? <FeatherHint label={t`Larger logos with Feather`} testID="team-edit-logo-feather-hint" /> : null}
              </View>
            ) : null}
            <Caption hint={paidLooks ? t`A still picture.` : undefined}>{t`Team banner`}</Caption>
            {paidLooks ? (
              <View style={{ gap: 8 }}>
                {bannerUrl ? <Image source={{ uri: bannerUrl }} contentFit="cover" accessibilityIgnoresInvertColors style={{ height: 96, borderRadius: radius.md, backgroundColor: palette.field }} /> : null}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button size="sm" variant="tonal" icon="image" label={t`Upload banner`} testID="team-edit-banner" onPress={() => void pick([3, 1]).then((p) => p && setL("banner", p))} />
                  {bannerUrl ? <Button size="sm" variant="text" label={t`Remove`} testID="team-edit-banner-remove" onPress={() => setL("banner", "remove")} /> : null}
                </View>
              </View>
            ) : (
              <FeatherHint label={t`Banner and tag colour with Feather`} testID="team-edit-feather-hint" />
            )}
            {paidLooks ? (
              <>
                <Caption>{t`Tag colour`}</Caption>
                <View accessibilityRole="radiogroup" accessibilityLabel={t`Tag colour`} style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityLabel={t`Default colour`}
                    accessibilityState={{ checked: !look.tagColour }}
                    onPress={() => setL("tagColour", "")}
                    testID="team-edit-colour-none"
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: radius.md, borderWidth: 2, borderColor: !look.tagColour ? palette.fg : palette.borderStrong, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="prohibit" size="menu" color={palette.iconMuted} />
                    </View>
                  </Pressable>
                  {TAG_COLOURS.map((c) => {
                    const on = look.tagColour.toUpperCase() === c;
                    return (
                      <Pressable key={c} accessibilityRole="radio" accessibilityLabel={c} accessibilityState={{ checked: on }} onPress={() => setL("tagColour", c)} testID={`team-edit-colour-${c}`} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                        <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: c, borderWidth: 2, borderColor: on ? palette.fg : "transparent", alignItems: "center", justifyContent: "center" }}>
                          {on ? <Icon name="check" size="md" color={palette.knob} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
          </Block>
        ) : null}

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

        {team ? (
          <Block title={t`Recruiting`} testID="team-edit-recruiting">
            <RowGroup>
              <ControlRow
                first
                title={t`Open for applications`}
                description={t`The team shows in "Recruiting now" on Discover, and players can apply from its page.`}
                control={<Toggle value={look.open} onChange={(v) => setL("open", v)} label={t`Open for applications`} testID="team-edit-open" />}
              />
            </RowGroup>
            <TextField
              testID="team-edit-note"
              label={t`Note for players (optional)`}
              placeholder={t`e.g. We play weekday evenings and need a goalkeeper.`}
              value={look.note}
              onChangeText={(v) => setL("note", v)}
              maxLength={LIMITS.note}
              multiline
            />
            <Caption hint={t`Asked when someone applies.`}>{t`Questions`}</Caption>
            {look.questions.map((q, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <TextField
                  testID={`team-edit-question-${i}`}
                  containerStyle={{ flex: 1 }}
                  label={t`Question ${i + 1}`}
                  value={q}
                  onChangeText={(v) => setL("questions", Object.assign([...look.questions], { [i]: v }))}
                  maxLength={LIMITS.question}
                />
                <Button size="sm" variant="text" label={t`Remove`} accessibilityLabel={t`Remove question ${i + 1}`} testID={`team-edit-question-remove-${i}`} onPress={() => setL("questions", look.questions.filter((_, j) => j !== i))} />
              </View>
            ))}
            {look.questions.length < maxQuestions ? (
              <Button size="sm" variant="tonal" icon="plus" label={t`Add a question`} testID="team-edit-question-add" onPress={() => setL("questions", [...look.questions, ""])} />
            ) : maxQuestions < PLUS.questions ? (
              <FeatherHint label={t`Up to ${PLUS.questions} questions with Feather`} testID="team-edit-questions-hint" />
            ) : null}
          </Block>
        ) : (
          <NoteBox tone="info">{t`You become the captain. A person can be in up to ${FREE.teamsPerUser} teams.`}</NoteBox>
        )}
        {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
      </KeyboardScrollView>
      <View style={{ flexDirection: "row", gap: 8, padding: 16, paddingBottom: 16 + inset, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
        <Button
          grow
          label={team ? t`Save` : t`Create team`}
          status={busy ? "submitting" : "ready"}
          disabled={busy}
          testID={team ? "team-edit-save" : "team-create-submit"}
          onPress={() => void submit()}
        />
      </View>
    </KeyboardSafeScreen>
  );
}

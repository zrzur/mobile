import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { MessageContent } from "@/chat/MessageContent";
import { longDate } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { KeyboardScrollView } from "@/ui/kit/keyboard";
import { Card } from "@/ui/kit/Layout";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { Loading, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { openUserMenu, useOpenProfile } from "@/ui/profile/store";
import { LevelNote } from "@/ui/server/LevelLock";
import { useNow } from "@/ui/events/useNow";
import { usePerks } from "@/ui/server/perks";
import { ConfirmDialog } from "@/ui/settings/parts";

import { addNote, decide, fetchApplication, vote, withdraw } from "./api";
import { BOUNDS, daysBetween, tally, ulidTime, votesAllowed } from "./logic";
import { usePerson, useRoleNames, StatusPill } from "./parts";
import { useApplicant, useApplication } from "./store";
import type { Application } from "./types";

/**
 * One application (proposal 0011, "Flow" 3–5). The applicant sees their
 * answers, its state and the reason, and can withdraw it while it waits.
 * A reviewer also sees who applied (member and account age, roles), the
 * votes and private notes (Level 3), and accepts or refuses with a reason
 * the applicant is told.
 */
export function ApplicationScreen({ serverId, applicationId }: { serverId: string; applicationId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const a = useApplication(applicationId);
  const [reviewer, setReviewer] = useState(false);
  const [loadError, setLoadError] = useState<string>();

  const load = () =>
    fetchApplication(client, serverId, applicationId).then((view) => {
      setReviewer(view.reviewer === true);
      setLoadError(undefined);
    });
  useEffect(() => {
    let live = true;
    fetchApplication(client, serverId, applicationId).then(
      (view) => {
        if (!live) return;
        setReviewer(view.reviewer === true);
        setLoadError(undefined);
      },
      (err) => live && setLoadError(describeError(err)),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, applicationId]);
  const pull = usePullRefresh(load);
  const mine = !!a && a.user === me;

  return (
    <SafeAreaView testID="application-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="clipboard-check" size="lg" color={palette.fg2} />
        <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {a?.title || t`Application`}
        </AText>
      </ScreenHeader>
      {!a ? (
        <View style={{ padding: 16 }}>{loadError ? <NoteBox tone="danger" title={t`This application is not there any more, or you can't see it.`}>{loadError}</NoteBox> : <Loading />}</View>
      ) : (
        <KeyboardScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }} refreshControl={pull.control} onScroll={pull.onScroll} scrollEventThrottle={16}>
          {loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : null}
          <Summary application={a} showUser={reviewer && !mine} />
          <Answers application={a} />
          {a.reason ? (
            <Card gap={4} testID="application-reason">
              <AText variant="label" weight="semibold" color={palette.fg2}>
                {a.status === "Accepted" ? t`Note from the reviewers` : t`Reason`}
              </AText>
              <AText autoDir variant="bodyLoose" color={palette.fg}>
                {a.reason}
              </AText>
            </Card>
          ) : null}
          {reviewer && !mine ? <Review application={a} /> : null}
          {mine && a.status === "Pending" ? <Withdraw application={a} /> : null}
        </KeyboardScrollView>
      )}
    </SafeAreaView>
  );
}

/** The state, when, and (for reviewers) who applied */
function Summary({ application: a, showUser }: { application: Application; showUser: boolean }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const person = usePerson(showUser ? a.user : undefined);
  const applicant = useApplicant(showUser ? a.user : undefined);
  const roleNames = useRoleNames(a.server);
  const openProfile = useOpenProfile();
  const now = useNow(60_000);
  const created = ulidTime(a.user);
  const joined = applicant?.member?.joined_at ? Date.parse(applicant.member.joined_at) : undefined;
  const roles = roleNames(applicant?.member?.roles ?? []);
  const sent = a.created_at ? longDate(new Date(a.created_at), i18n.locale) : "";
  const decided = a.decided_at ? longDate(new Date(a.decided_at), i18n.locale) : "";
  return (
    <Card gap={12} testID="application-summary">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <StatusPill status={a.status} testID="application-status" />
        <AText variant="small" color={palette.muted} style={{ flexShrink: 1 }}>
          {decided ? t`Sent ${sent} · decided ${decided}` : t`Sent ${sent}`}
        </AText>
      </View>
      {showUser ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar url={person.avatar} name={person.name} size={44} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AText
              autoDir
              variant="bodyLarge"
              weight="semibold"
              color={palette.fg}
              numberOfLines={1}
              accessibilityRole="button"
              onPress={() => openProfile(a.user, a.server)}
              onLongPress={() => openUserMenu(a.user, a.server)}
              testID="application-user"
            >
              {person.name}
            </AText>
            <AText variant="small" color={palette.muted}>
              {[
                created !== undefined ? t`Account ${plural(daysBetween(created, now), { one: "# day old", other: "# days old" })}` : "",
                joined !== undefined ? t`Member for ${plural(daysBetween(joined, now), { one: "# day", other: "# days" })}` : applicant ? t`No longer a member` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </AText>
          </View>
        </View>
      ) : null}
      {showUser && roles.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} accessibilityLabel={t`Roles`}>
          {roles.map((name) => (
            <Chip key={name} label={name} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** The answers as they were shown when the person applied (mentions work, formatting is theirs) */
function Answers({ application: a }: { application: Application }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View style={{ gap: 12 }} testID="application-answers">
      <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
        {t`Answers`}
      </AText>
      {a.answers.length ? (
        a.answers.map((answer) => (
          <Card key={answer.question} gap={4}>
            <AText autoDir variant="small" weight="semibold" color={palette.fg2}>
              {answer.label}
            </AText>
            {answer.value ? (
              <MessageContent content={answer.value} serverId={a.server} />
            ) : (
              <AText variant="body" color={palette.muted}>
                {t`No answer`}
              </AText>
            )}
          </Card>
        ))
      ) : (
        <AText variant="body" color={palette.muted}>
          {t`No answers.`}
        </AText>
      )}
    </View>
  );
}

/** Votes, private notes, and the decision */
function Review({ application: a }: { application: Application }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const perks = usePerks(a.server);
  const extras = votesAllowed(perks);
  const count = tally(a.votes, me);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [deciding, setDeciding] = useState<"accept" | "refuse">();
  const [reason, setReason] = useState("");
  const pending = a.status === "Pending";

  const run = async (key: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <View style={{ gap: 24 }}>
      {extras ? (
        <View style={{ gap: 8 }} testID="application-votes">
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Votes`}
          </AText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip
              icon="check"
              label={t({ message: `Yes · ${count.yes}`, context: "application vote" })}
              selected={count.mine === "Yes"}
              disabled={!pending || !!busy}
              onPress={() => void run("vote", () => vote(client, a.server, a._id, "Yes"))}
              testID="vote-yes"
            />
            <Chip
              icon="x"
              label={t({ message: `No · ${count.no}`, context: "application vote" })}
              selected={count.mine === "No"}
              disabled={!pending || !!busy}
              onPress={() => void run("vote", () => vote(client, a.server, a._id, "No"))}
              testID="vote-no"
            />
          </View>
        </View>
      ) : null}

      {extras ? (
        <View style={{ gap: 8 }} testID="application-notes">
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Notes for reviewers`}
          </AText>
          {(a.notes ?? []).map((n, i) => (
            <NoteRow key={`${n.user}-${n.at}-${i}`} user={n.user} text={n.text} at={n.at ? longDate(new Date(n.at), i18n.locale) : ""} />
          ))}
          <TextField
            label={t`Add a note`}
            hideLabel
            placeholder={t`Only reviewers see notes`}
            value={note}
            onChangeText={setNote}
            maxLength={BOUNDS.note}
            multiline
            testID="note-field"
          />
          <View style={{ alignItems: "flex-start" }}>
            <Button
              size="sm"
              variant="tonal"
              label={t`Add note`}
              disabled={!note.trim()}
              status={busy === "note" ? "submitting" : "ready"}
              onPress={() =>
                void run("note", async () => {
                  await addNote(client, a.server, a._id, note.trim());
                  setNote("");
                })
              }
              testID="note-add"
            />
          </View>
        </View>
      ) : (
        <LevelNote testID="application-votes-level" text={t`Votes and private notes for reviewers need a Level 3 server.`} />
      )}

      {error ? <NoteBox tone="danger">{error}</NoteBox> : null}

      {pending ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button grow variant="danger" label={t`Refuse`} disabled={!!busy} onPress={() => setDeciding("refuse")} testID="application-refuse" />
          <Button grow label={t`Accept`} disabled={!!busy} onPress={() => setDeciding("accept")} testID="application-accept" />
        </View>
      ) : null}

      <ConfirmDialog
        visible={!!deciding}
        danger={deciding === "refuse"}
        title={deciding === "accept" ? t`Accept this application?` : t`Refuse this application?`}
        text={deciding === "accept" ? t`The form's roles are given, and the applicant is told.` : t`The applicant is told, with your reason if you give one.`}
        confirm={deciding === "accept" ? t`Accept` : t`Refuse`}
        onClose={() => {
          setDeciding(undefined);
          setReason("");
        }}
        onConfirm={async () => {
          if (!deciding) return;
          await decide(client, a.server, a._id, deciding, reason);
          setDeciding(undefined);
          setReason("");
        }}
      >
        <TextField label={t`Reason (optional)`} value={reason} onChangeText={setReason} maxLength={BOUNDS.reason} multiline testID="decision-reason" />
      </ConfirmDialog>
    </View>
  );
}

function NoteRow({ user, text, at }: { user: string; text: string; at: string }) {
  const { palette } = useTheme();
  const person = usePerson(user);
  return (
    <Card gap={4} padding={12}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Avatar url={person.avatar} name={person.name} size={20} />
        <AText autoDir variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
          {person.name}
        </AText>
        <AText variant="caption" color={palette.muted}>
          {at}
        </AText>
      </View>
      <AText autoDir variant="body" color={palette.fg}>
        {text}
      </AText>
    </Card>
  );
}

/** The applicant takes back a pending application */
function Withdraw({ application: a }: { application: Application }) {
  const { t } = useLingui();
  const client = useClient();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <View style={{ alignItems: "flex-start" }}>
        <Button variant="outline" danger label={t`Withdraw application`} onPress={() => setAsking(true)} testID="application-withdraw" />
      </View>
      <ConfirmDialog
        visible={asking}
        title={t`Withdraw this application?`}
        text={t`The reviewers will not decide on it. You can apply again later.`}
        confirm={t`Withdraw`}
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          await withdraw(client, a.server, a._id);
          setAsking(false);
        }}
      />
    </>
  );
}

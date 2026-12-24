import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useServer, useFields } from "@/client/hooks";
import { longDate } from "@/chat/time";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { Avatar } from "@/ui/Avatar";
import { PressableRow } from "@/ui/kit/Press";
import { Pill, type PillTone } from "@/ui/kit/Pill";
import { AText } from "@/ui/kit/Text";

import type { Blocker, DraftProblem, QuestionKind } from "./logic";
import { useApplicant } from "./store";
import type { Application, ApplicationStatus } from "./types";

/** A status's words and tone */
export function useStatusLabel() {
  const { t } = useLingui();
  return (status: ApplicationStatus): { label: string; tone: PillTone } => {
    switch (status) {
      case "Pending":
        return { label: t({ message: "Pending", context: "application status" }), tone: "warning" };
      case "Accepted":
        return { label: t({ message: "Accepted", context: "application status" }), tone: "success" };
      case "Refused":
        return { label: t({ message: "Refused", context: "application status" }), tone: "danger" };
      case "Withdrawn":
        return { label: t({ message: "Withdrawn", context: "application status" }), tone: "neutral" };
    }
  };
}

export function StatusPill({ status, testID }: { status: ApplicationStatus; testID?: string }) {
  const label = useStatusLabel()(status);
  return <Pill label={label.label} tone={label.tone} testID={testID} />;
}

/** The names of a question kind in the editor */
export function useKindLabel() {
  const { t } = useLingui();
  return (kind: QuestionKind): string => {
    switch (kind) {
      case "short":
        return t`Short answer`;
      case "paragraph":
        return t`Long answer`;
      case "one":
        return t`One choice`;
      case "many":
        return t`Several choices`;
      case "confirm":
        return t`Check box`;
    }
  };
}

/** Role names of a server, for the requirement line and the applicant's roles */
export function useRoleNames(serverId: string | undefined) {
  const server = useServer(serverId);
  const names = useFields(server, (s) => Object.fromEntries(s.orderedRoles.map((r) => [r.id, r.name])) as Record<string, string>);
  return (ids: string[]) => ids.map((id) => names?.[id]).filter((n): n is string => !!n);
}

/** "A or B" in the reader's language (plain commas where Intl.ListFormat is missing) */
export function orList(items: string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { type: "disjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** Why one may not apply now, as a sentence */
export function useBlockerText(serverId: string | undefined) {
  const { t, i18n } = useLingui();
  const roleNames = useRoleNames(serverId);
  return (b: Blocker): string => {
    switch (b.kind) {
      case "closed":
        return t`This form is closed for now.`;
      case "pending":
        return t`You already have an application waiting for a decision.`;
      case "cooldown": {
        const date = longDate(new Date(b.until), i18n.locale);
        return t`You can apply again on ${date}.`;
      }
      case "accountAge": {
        return t`Your account needs to be at least ${plural(b.days, { one: "# day old", other: "# days old" })}.`;
      }
      case "memberAge": {
        return t`You need to be a member for at least ${plural(b.days, { one: "# day", other: "# days" })}.`;
      }
      case "roles": {
        const names = orList(roleNames(b.roles), i18n.locale);
        return names ? t`You need one of these roles: ${names}.` : t`You need a role this form asks for.`;
      }
    }
  };
}

/** What keeps a form draft from being saved, as a sentence */
export function useDraftProblemText() {
  const { t } = useLingui();
  return (p: DraftProblem): string => {
    switch (p.kind) {
      case "title":
        return t`Give the form a title.`;
      case "questions":
        return t`Add at least one question.`;
      case "tooManyQuestions": {
        const max = p.max;
        return t`This server's forms ask at most ${max} questions.`;
      }
      case "question": {
        const n = p.index + 1;
        if (p.problem === "label") return t`Question ${n} needs its words.`;
        if (p.problem === "options") return t`Question ${n} needs at least two choices.`;
        if (p.problem === "option") return t`A choice of question ${n} is empty.`;
        return t`Question ${n} has the same choice twice.`;
      }
      case "tooManyRoles": {
        const max = p.max;
        return t`This server can give at most ${max} roles on accept.`;
      }
      case "number": {
        const { min, max } = p;
        return t`Use a whole number from ${min} to ${max}.`;
      }
    }
  };
}

/**
 * A person as the app knows them (the user cache, else what the list
 * carried): the name to show and the picture. Fetches them once if unknown.
 */
export function usePerson(userId: string | undefined): { name: string; avatar?: string } {
  const client = useClient();
  const applicant = useApplicant(userId);
  const user = useSolid(useCallback(() => (userId ? client.users.get(userId) : undefined), [client, userId]));
  const f = useFields(user, (u) => ({ name: u.displayName ?? u.username, avatar: u.avatarURL }));
  useEffect(() => {
    if (userId && !user && !applicant?.user) void client.users.fetch(userId).catch(() => undefined);
  }, [client, userId, user, applicant]);
  const raw = applicant?.user;
  return { name: f?.name ?? raw?.display_name ?? raw?.username ?? "…", avatar: f?.avatar };
}

/** One application in a list: who (for reviewers) or which form, when, and its status */
export function ApplicationRow({ application: a, first, showUser, onPress }: { application: Application; first?: boolean; showUser: boolean; onPress: () => void }) {
  const { i18n } = useLingui();
  const { palette } = useTheme();
  const person = usePerson(showUser ? a.user : undefined);
  const when = a.created_at ? longDate(new Date(a.created_at), i18n.locale) : "";
  return (
    <PressableRow
      testID={`application-row-${a._id}`}
      accessibilityRole="button"
      highlight={palette.navSelected}
      onPress={onPress}
      style={{ minHeight: 56, paddingVertical: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: palette.divider }}
    >
      {showUser ? <Avatar url={person.avatar} name={person.name} size={36} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AText autoDir variant="bodyTight" weight="medium" color={palette.fg} numberOfLines={1}>
          {showUser ? person.name : a.title}
        </AText>
        <AText autoDir variant="small" color={palette.muted} numberOfLines={1}>
          {showUser ? `${a.title} · ${when}` : when}
        </AText>
      </View>
      <StatusPill status={a.status} />
    </PressableRow>
  );
}

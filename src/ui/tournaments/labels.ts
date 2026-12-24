/**
 * The words of tournaments in the person's language: formats, regions,
 * statuses, decisions, round names and the editor's problems.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import type { PillTone } from "@/ui/kit/Pill";

import type { DraftProblem, RoundName } from "./logic";
import type { ParticipantStatus, ResultDecision, TournamentFormat, TournamentRegion, TournamentStatus } from "./types";

export function useTournamentLabels() {
  const { t, i18n } = useLingui();
  const format = (f: TournamentFormat) =>
    ({
      SingleElimination: t`Single elimination`,
      DoubleElimination: t`Double elimination`,
      RoundRobin: t`League (round robin)`,
      GroupsKnockout: t`Groups, then knockout`,
    })[f] ?? f;
  const formatText = (f: TournamentFormat) =>
    ({
      SingleElimination: t`Lose once and you are out. Top seeds meet late.`,
      DoubleElimination: t`A second chance in the losers' bracket, then one grand final.`,
      RoundRobin: t`Everyone plays everyone. The table decides.`,
      GroupsKnockout: t`Small leagues first, then the best of each group play knockout.`,
    })[f] ?? "";
  const region = (r: TournamentRegion) =>
    ({
      All: t({ message: "All regions", context: "tournament region" }),
      Gulf: t({ message: "Gulf", context: "tournament region" }),
      Levant: t({ message: "Levant", context: "tournament region" }),
      Egypt: t({ message: "Egypt", context: "tournament region" }),
      Maghreb: t({ message: "Maghreb", context: "tournament region" }),
    })[r] ?? r;
  const status = (s: TournamentStatus): { label: string; tone: PillTone } =>
    ({
      Draft: { label: t({ message: "Draft", context: "tournament status" }), tone: "neutral" as PillTone },
      Registration: { label: t`Registration open`, tone: "accent" as PillTone },
      CheckIn: { label: t`Check-in`, tone: "warning" as PillTone },
      Running: { label: t({ message: "Live", context: "tournament status" }), tone: "success" as PillTone },
      Finished: { label: t({ message: "Finished", context: "tournament status" }), tone: "neutral" as PillTone },
      Cancelled: { label: t({ message: "Cancelled", context: "tournament status" }), tone: "danger" as PillTone },
    })[s] ?? { label: s, tone: "neutral" };
  const participant = (s: ParticipantStatus): { label: string; tone: PillTone } =>
    ({
      Pending: { label: t`Waiting for approval`, tone: "warning" as PillTone },
      Registered: { label: t({ message: "Registered", context: "tournament participant" }), tone: "accent" as PillTone },
      Waitlisted: { label: t`On the waiting list`, tone: "warning" as PillTone },
      CheckedIn: { label: t`Checked in`, tone: "success" as PillTone },
      Eliminated: { label: t`Eliminated`, tone: "neutral" as PillTone },
      Disqualified: { label: t`Disqualified`, tone: "danger" as PillTone },
      Withdrawn: { label: t`Withdrawn`, tone: "neutral" as PillTone },
    })[s] ?? { label: s, tone: "neutral" };
  const decision = (d: ResultDecision) =>
    ({
      Agreed: t`Both sides agreed`,
      Referee: t`Set by a referee`,
      NoShow: t`No-show`,
      Bye: t`Bye`,
      Disqualified: t({ message: "Disqualification", context: "tournament result" }),
    })[d] ?? d;
  const round = (r: RoundName) =>
    r.kind === "final" ? t`Final` : r.kind === "semi" ? t`Semi-finals` : r.kind === "quarter" ? t`Quarter-finals` : t`Round ${r.n}`;
  const bestOf = (n: number) => (n === 1 ? t`One game` : t`Best of ${n}`);
  const teamSize = (n: number) => (n === 1 ? t`Solo` : plural(n, { one: "Teams of #", other: "Teams of #" }));
  const problem = (p: DraftProblem, caps: { participants: number; teamSize: number; commentators?: number }): string => {
    const max = caps.participants;
    const team = caps.teamSize;
    switch (p) {
      case "name":
        return t`Give the tournament a name (up to 64 characters).`;
      case "game":
        return t`Name the game (up to 48 characters).`;
      case "format":
        return t`This format needs a Level 3 server. Pick another one.`;
      case "team-size":
        return t`Players per team: from 1 to ${team}.`;
      case "participants":
        return t`Places: from 2 to ${max}.`;
      case "dates-order":
        return t`Registration has to open before it closes, and close before the start.`;
      case "starts-past":
        return t`The start has to be in the future.`;
      case "checkin":
        return t`Check-in: from 5 to 180 minutes before the start.`;
      case "groups":
        return t`Groups: from 2 to 32.`;
      case "advance":
        return t`From each group, 1 to 4 go on to the knockout.`;
      case "groups-too-many":
        return t`Too many groups for the places: each group needs at least two players.`;
      case "rules":
        return t`The rules can be up to 4000 characters.`;
      case "prize":
        return t`The prize can be up to 200 characters.`;
      case "account-age":
        return t`Account age: from 0 to 3650 days.`;
      case "no-show":
        return t`No-show time: from 5 to 60 minutes.`;
      case "commentators": {
        const most = caps.commentators ?? 2;
        return t`Name 1 to ${most} commentators, or turn the commentary off.`;
      }
      case "questions":
        return t`Each question needs a text of up to 48 characters.`;
      case "rules-acceptance":
        return t`Write the rules first: players accept them when they register.`;
      case "veto":
        return t`List 2 to 15 different maps, one per line: enough for the bans and the longest series.`;
      case "round-days":
        return t`A round lasts 1 to 14 days.`;
    }
  };
  /** "Sat, 12 Dec, 18:00" in the person's language; another year than this one shows it ("12 Dec 2027, 18:00") */
  const when = (iso: string | undefined | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const thisYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleString(i18n.locale, thisYear ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  /** A decision of the log (TournamentLogAction) in words */
  const logAction = (action: string) =>
    (
      {
        Create: t({ message: "Created the tournament", context: "tournament log" }),
        Edit: t({ message: "Edited the tournament", context: "tournament log" }),
        Open: t({ message: "Opened registration", context: "tournament log" }),
        CheckIn: t({ message: "Opened check-in", context: "tournament log" }),
        Start: t({ message: "Started the tournament", context: "tournament log" }),
        Finish: t({ message: "Finished the tournament", context: "tournament log" }),
        Cancel: t({ message: "Cancelled the tournament", context: "tournament log" }),
        Referees: t({ message: "Changed the referees", context: "tournament log" }),
        Approve: t({ message: "Approved an entry", context: "tournament log" }),
        Reject: t({ message: "Turned down an entry", context: "tournament log" }),
        Disqualify: t({ message: "Disqualified an entry", context: "tournament log" }),
        Seeds: t({ message: "Set the seeding", context: "tournament log" }),
        Resolve: t({ message: "Set a match result", context: "tournament log" }),
        NoShow: t({ message: "Decided a no-show", context: "tournament log" }),
        Promote: t({ message: "Moved an entry up from the waiting list", context: "tournament log" }),
        Stream: t({ message: "Set a stream link", context: "tournament log" }),
        Commentary: t({ message: "Changed the commentary", context: "tournament log" }),
        Veto: t({ message: "Took a map veto step", context: "tournament log" }),
        Schedule: t({ message: "Agreed a match time", context: "tournament log" }),
        Clone: t({ message: "Made the next edition", context: "tournament log" }),
        Mvp: t({ message: "Named the MVP", context: "tournament log" }),
        Substitute: t({ message: "Changed a team's substitutes", context: "tournament log" }),
      } as Record<string, string>
    )[action] ?? t({ message: "Made a change", context: "tournament log" });
  return { format, formatText, region, status, participant, decision, round, bestOf, teamSize, problem, when, logAction };
}

export type TournamentLabels = ReturnType<typeof useTournamentLabels>;

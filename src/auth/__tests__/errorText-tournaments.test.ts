import { i18n } from "@lingui/core";

import { errorText } from "../errorText";
import { AuthError } from "../flow";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

const err = (type: string, body: Record<string, unknown> = {}) => new AuthError("Unknown", type, { type, body });

describe("tournament errors (proposal 0006)", () => {
  it.each([
    ["TournamentConflict", { reason: "team_full" }, "This team is already full."],
    ["TournamentConflict", { reason: "decided" }, "This result can't be changed any more: a match it leads to has already started or been decided."],
    ["TournamentConflict", { reason: "own_match" }, "You play in this match, so another referee has to decide it."],
    ["TournamentConflict", { reason: "too_many_invites" }, "This team has too many open invitations. Withdraw one first."],
    ["TournamentInvalid", { field: "max_participants", reason: "channel_budget" }, "The match rooms for this many places would not fit in the server's channel limit. Choose fewer places."],
    ["TournamentConflict", { reason: "no_room" }, "The commentary room isn't there right now."],
    ["CommentaryRoomFull", { max: 25 }, "The commentary room is full (25 listeners). Try again in a moment."],
    ["CommentaryRoomFull", { max: 25, instance: true }, "Zrzur's live rooms are full right now. Try again later."],
    ["TournamentConflict", { reason: "daily_limit" }, "The broadcast time for today is used up; it opens again tomorrow. Level 3 has no limit."],
    ["TournamentConflict", { reason: "instance_busy" }, "Zrzur is busy right now. Try again later."],
    ["TournamentConflict", { reason: "something_new" }, "That can't be done right now. The tournament may have moved on in the meantime."],
    ["TournamentIneligible", { reason: "account_age" }, "Your account is too new to enter this tournament."],
    ["TournamentInvalid", { field: "url", reason: "not_https" }, "Use an https:// link."],
    ["TournamentInvalid", { field: "referees", reason: "not_a_member" }, "Every referee has to be a member of this server."],
    ["TournamentInvalid", { field: "referees", reason: "duplicate" }, "A referee is on the list twice."],
    ["TournamentInvalid", { field: "referees", reason: "too_many" }, "Too many referees for this server's level."],
    ["TournamentInvalid", { field: "commentators", reason: "not_a_member" }, "Every commentator has to be a member of this server."],
    ["TournamentConflict", { reason: "already_voted" }, "You have already voted for the MVP. The vote can't be changed."],
    ["CommentaryRoomFull", { max: 1 }, "The commentary room is full (1 listener). Try again in a moment."],
    ["CommentaryRoomFull", { max: 50 }, "The commentary room is full (50 listeners). Try again in a moment."],
    ["TooManyTournaments", { max: 1 }, "This server already runs 1 tournament at once, the most it can. Finish or cancel one first."],
    ["LevelRequired", { level: 3, feature: "tournament_formats" }, "This needs a Level 3 server. Wings on the website unlock it; everything saved stays as it is."],
  ])("%s %j", (type, body, text) => {
    expect(errorText(i18n, err(type, body))).toBe(text);
  });
});

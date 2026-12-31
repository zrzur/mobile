import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";

/**
 * Tournament errors (proposal 0006; backend revolt_result::ErrorType):
 * TournamentConflict { reason }, TournamentIneligible { reason },
 * TournamentInvalid { field, reason }, CommentaryRoomFull { max },
 * TooManyTournaments { max }. Each reason a person can meet has its own
 * sentence; anything else gets the type's general one.
 */

const CONFLICT: Record<string, MessageDescriptor> = {
  status: msg`That can't be done at this stage of the tournament.`,
  already_registered: msg`You are already in this tournament.`,
  not_registered: msg`You are not in this tournament.`,
  team_full: msg`This team is already full.`,
  not_invited: msg`This invitation is no longer open.`,
  not_captain: msg`Only the team's captain can do that.`,
  captain: msg`The captain can't leave the team. Withdraw the team instead.`,
  not_enough_participants: msg`There are not enough entries to start yet.`,
  matches_open: msg`Some matches are still open. Settle them first.`,
  decided: msg`This result can't be changed any more: a match it leads to has already started or been decided.`,
  own_match: msg`You play in this match, so another referee has to decide it.`,
  too_many_invites: msg`This team has too many open invitations. Withdraw one first.`,
  full: msg`Every place is taken and the waiting list is full.`,
  no_checkin: msg`Check-in is not open.`,
  has_entries: msg`People have already entered: this can't be changed any more.`,
  commentary_off: msg`Commentary is off for this tournament.`,
  no_room: msg`The commentary room isn't there right now.`,
  daily_limit: msg`The broadcast time for today is used up; it opens again tomorrow. Level 3 has no limit.`,
  instance_busy: msg`Zrzur is busy right now. Try again later.`,
  busy: msg`Someone changed this at the same moment. Try again.`,
  not_your_turn: msg`It's the other side's turn.`,
  veto_over: msg`The map choice is already over.`,
  no_veto: msg`This match has no map choice.`,
  match_in_play: msg`Your team is in a match right now. Swap players between matches.`,
  already_voted: msg`You have already voted for the MVP. The vote can't be changed.`,
};

const INELIGIBLE: Record<string, MessageDescriptor> = {
  members_only: msg`Only members of this server can enter.`,
  account_age: msg`Your account is too new to enter this tournament.`,
  banned: msg`You can't enter this tournament.`,
  bot: msg`Bots can't enter tournaments.`,
  closed: msg`Registration is closed.`,
};

const INVALID: Record<string, MessageDescriptor> = {
  name: msg`Give the tournament a name (up to 64 characters).`,
  game_name: msg`Name the game (up to 48 characters).`,
  starts_at: msg`The start must be in the future, at most a year ahead.`,
  registration_closes_at: msg`Registration has to open before it closes, and close before the start.`,
  url: msg`Use an https:// link.`,
  winner: msg`The winner must be one of the two sides.`,
  score: msg`That score can't end this match.`,
  user: msg`That person is not a member of this server.`,
  referees: msg`Too many referees for this server's level.`,
  "referees:not_a_member": msg`Every referee has to be a member of this server.`,
  "referees:duplicate": msg`A referee is on the list twice.`,
  commentators: msg`Choose one or two commentators.`,
  "commentators:not_a_member": msg`Every commentator has to be a member of this server.`,
  reason: msg`Write a reason.`,
  team_name: msg`Give the team a name (up to 32 characters).`,
  "max_participants:channel_budget": msg`The match rooms for this many places would not fit in the server's channel limit. Choose fewer places.`,
  accept_rules: msg`Accept the rules to enter.`,
  answers: msg`Answer the organiser's questions.`,
  "answers:too_long": msg`An answer can be up to 100 characters.`,
  "answers:unknown": msg`The questions changed in the meantime. Open the tournament again.`,
  questions: msg`Each question needs a text of up to 48 characters, and there can be up to 5.`,
  rules_acceptance: msg`Write the rules first: players accept them when they register.`,
  veto: msg`List 2 to 15 different maps: enough for the bans and the longest series.`,
  round_days: msg`A round lasts 1 to 14 days, in league and group play only.`,
  map: msg`That map is no longer in the choice.`,
  "at:past": msg`Choose a time in the future.`,
  "at:out_of_round": msg`Choose a time inside this round's days.`,
  "match:not_league": msg`Only league and group matches get a time agreed.`,
  "user:yourself": msg`You can't vote for yourself.`,
  "user:not_a_player": msg`Only players of this tournament can be chosen.`,
  "user:already_voted": msg`You have already voted for the MVP. The vote can't be changed.`,
  out: msg`Only a player of the team other than the captain can sit out.`,
  in: msg`Only one of the team's substitutes can come in.`,
};

export function tournamentErrorText(type: string, body: Record<string, unknown>): MessageDescriptor | undefined {
  const reason = typeof body.reason === "string" ? body.reason : "";
  const max = typeof body.max === "number" ? body.max : undefined;
  switch (type) {
    case "TournamentConflict":
      return CONFLICT[reason] ?? msg`That can't be done right now. The tournament may have moved on in the meantime.`;
    case "TournamentIneligible":
      return INELIGIBLE[reason] ?? msg`You can't enter this tournament.`;
    case "TournamentInvalid": {
      const field = typeof body.field === "string" ? body.field : "";
      return INVALID[`${field}:${reason}`] ?? INVALID[field] ?? msg`Something in the form isn't right. Check the fields and try again.`;
    }
    case "CommentaryRoomFull":
      // every live room of the instance is in use: a higher level does not help
      if (body.instance === true) return msg`Zrzur's live rooms are full right now. Try again later.`;
      return max !== undefined ? msg`${plural(max, { one: "The commentary room is full (# listener). Try again in a moment.", other: "The commentary room is full (# listeners). Try again in a moment." })}` : msg`The commentary room is full. Try again in a moment.`;
    case "TooManyTournaments":
      return max !== undefined ? msg`${plural(max, { one: "This server already runs # tournament at once, the most it can.", other: "This server already runs # tournaments at once, the most it can." })} Finish or cancel one first.` : msg`This server already runs as many tournaments as it can.`;
    default:
      return undefined;
  }
}

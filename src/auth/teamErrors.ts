import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { humanFileSize } from "@/chat/limits";

/**
 * Team errors (proposal 0008; backend revolt_result::ErrorType): the same
 * sentences as the web app's i18n/errors.tsx. Anything not named here falls
 * back to the type's general sentence.
 */
const CONFLICT: Record<string, MessageDescriptor> = {
  already_member: msg`You're already in this team.`,
  not_member: msg`This person isn't in the team.`,
  pending: msg`There's already a request waiting.`,
  refused_recently: msg`This team said no recently. Try again later.`,
  expired: msg`This request has expired.`,
  not_pending: msg`This request was already answered.`,
  captain_must_hand_over: msg`Make someone else captain before you leave.`,
  not_recruiting: msg`This team isn't looking for players right now.`,
  confirm_name: msg`Type the team's name to confirm.`,
  team_chat: msg`The team chat couldn't be changed.`,
};

const INVALID: Record<string, MessageDescriptor> = {
  filtered: msg`This name or tag can't be used. Choose another one.`,
  reserved: msg`This name or tag can't be used. Choose another one.`,
  characters: msg`This has characters a team can't use.`,
  too_many: msg`There are too many of these.`,
  count: msg`There are too many of these.`,
  length: msg`This is too long or too short.`,
};

export function teamErrorText(type: string, body: Record<string, unknown>): MessageDescriptor | undefined {
  const max = typeof body.max === "number" ? body.max : undefined;
  const reason = typeof body.reason === "string" ? body.reason : "";
  switch (type) {
    case "PlusRequired":
      return msg`This needs the captain's Feather.`;
    case "TeamsDisabled":
      return msg`Teams are off at the moment.`;
    case "TeamNameTaken":
      return msg`Another team already has this name or tag.`;
    case "TooManyTeams":
      return max ? msg`You can be in up to ${max} teams.` : msg`You're in as many teams as you can be.`;
    case "TeamLogoTooLarge": {
      // the backend names the free cap in bytes (team_logo_size)
      const size = max ? humanFileSize(max) : undefined;
      return size ? msg`This logo is too large. A team logo can be at most ${size}.` : msg`This logo is too large.`;
    }
    case "TeamFull":
      return max ? msg`This team is full: it has ${max} members.` : msg`This team is full.`;
    case "TeamRoleRequired":
      return body.role === "Captain" ? msg`Only the captain can do this.` : msg`Only the captain or a co-captain can do this.`;
    case "TeamInvalid":
      return INVALID[reason] ?? msg`Something you entered isn't valid. Check it and try again.`;
    case "TeamConflict":
      return CONFLICT[reason] ?? msg`This can't be done right now.`;
    default:
      return undefined;
  }
}

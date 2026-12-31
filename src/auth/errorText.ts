import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";

import { i18n as appI18n } from "@/i18n/i18n";

import { type AuthError, toAuthError } from "./flow";
import { teamErrorText } from "./teamErrors";
import { tournamentErrorText } from "./tournamentErrors";

/** The web app's wording for each server error type (`i18n/errors.tsx`) */
const BY_TYPE = {
  InvalidCredentials: msg`Provided email or password is wrong.`,
  CaptchaFailed: msg`The security check didn't work. Please try again.`,
  UnverifiedAccount: msg`This account is not activated! Please check your account's inbox and try again.`,
  LockedOut: msg`You have been locked out for entering a wrong password multiple times. Please wait a couple minutes and try again.`,
  ShortPassword: msg`The password is too short.`,
  CompromisedPassword: msg`This password has previously appeared in security leaks, please use another password.`,
  InvalidSession: msg`Please log in again.`,
  NotAuthenticated: msg`Please log in again.`,
  InvalidToken: msg`This link has expired or was already used. Ask for a new one.`,
  EmailFailed: msg`The email couldn't be sent. Try again in a few minutes.`,
  MissingInvite: msg`You need an invite to sign up.`,
  InvalidInvite: msg`This invite has expired or doesn't exist.`,
  Blacklisted: msg`This email address can't be used.`,
  BlockedByShield: msg`This sign up is marked as spam.`,
  DisallowedMFAMethod: msg`This way of confirming isn't allowed here. Choose another one.`,
  UsernameTaken: msg`This username is already taken.`,
  InvalidUsername: msg`This username is not allowed.`,
  AlreadyOnboarded: msg`Your user has already been created? Try logging in again or refreshing the app.`,
  AgeRequirementNotMet: msg`Sorry, Zrzur is only for people aged 16 and older.`,
  AgeNotDeclared: msg`Add your month and year of birth to continue.`,
  AgeChangeNotAllowed: msg`Your age can't be changed this way. If it is wrong, write to privacy@zrzur.com.`,
  InternalError: msg`Something went wrong on our side. Try again in a moment.`,
  DatabaseError: msg`Something went wrong on our side. Try again in a moment.`,
  IncorrectData: msg`Something you entered isn't valid. Check it and try again.`,
  InvalidProperty: msg`Something you entered isn't valid. Check it and try again.`,
  OperationFailed: msg`That didn't work. Try again in a moment.`,
  Network: msg`Can't reach Zrzur. Check your connection.`,
  AlreadyInServer: msg`You're already part of this server.`,
  Banned: msg`You are banned from this server.`,
  MissingPermission: msg`You do not have permission to do this.`,
  MissingUserPermission: msg`You do not have permission to do this.`,
  NotElevated: msg`Your role ranking is too low to take this action.`,
  NotFound: msg`Could not find what you requested.`,
  CannotGiveMissingPermissions: msg`You cannot give yourself missing permissions.`,
  // someone's privacy settings refused the action (server 2026-11-30)
  DirectMessagesRestricted: msg`This person's privacy settings don't let you message them. Try sending a friend request.`,
  FriendRequestsRestricted: msg`This person's privacy settings don't let you send them a friend request.`,
  GroupInvitesRestricted: msg`This person's privacy settings don't let you add them to group chats.`,
  // the rest of the web's plain sentences (i18n/errors.tsx, 26.4.0)
  AlreadyFriends: msg`Already friends with this user.`,
  AlreadyInGroup: msg`You're already part of this group.`,
  AlreadyPinned: msg`This message is already pinned.`,
  AlreadySentRequest: msg`You've already sent a request to this user.`,
  Blocked: msg`You have this user blocked.`,
  BlockedByOther: msg`This user has blocked you.`,
  BotIsPrivate: msg`This bot is private and can only be added by the creator.`,
  CannotEditMessage: msg`Cannot edit this message.`,
  CannotJoinCall: msg`You cannot join this call.`,
  CannotRemoveYourself: msg`You cannot remove yourself.`,
  CannotReportYourself: msg`You cannot report yourself.`,
  CannotTimeoutYourself: msg`You cannot timeout yourself.`,
  DiscriminatorChangeRatelimited: msg`You changed your username twice today. Try again tomorrow.`,
  DuplicateNonce: msg`This has already been sent.`,
  EmptyMessage: msg`This message is empty and has not been sent.`,
  E2eeRequired: msg`This chat is end-to-end encrypted. Write here from Zrzur on the web or on your computer.`,
  FileTypeNotAllowed: msg`This file type is not allowed.`,
  ImageProcessingFailed: msg`Failed to process the image you provided.`,
  NoEffect: msg`That action had no effect.`,
  ReachedMaximumBots: msg`You've reached your personal bot limit.`,
  SoundAlreadyAdded: msg`This sound is on the soundboard already.`,
  SoundLibraryUnavailable: msg`The sound library isn't ready yet. Try again in a minute.`,
  ServerEventFull: msg`All seats are taken and there is no waiting list.`,
  ServerEventReasonRequired: msg`This event is private. Write why you need its list of people; your access is noted in the audit log.`,
  ServerEventInvalid: msg`This event can't be saved like this. Check the fields and try again.`,
  ThreadsDisabled: msg`Threads are off in this server. Existing ones can only be read.`,
  ForumsDisabled: msg`Forums are off in this server. Existing posts can only be read.`,
  PluginsDisabled: msg`Plugins aren't available on Zrzur right now.`,
  ForumThreadRequired: msg`Webhooks in a forum post into a thread, so name one when sending.`,
  PayloadTooLarge: msg`Your message is too long, please remove some characters and try again.`,
  TotpAlreadyEnabled: msg`Multi-factor authentication is already enabled for this account.`,
  FeatureDisabled: msg`This feature is currently disabled.`,
  GiftCodeUsed: msg`This gift link was redeemed already, or refunded.`,
  InvalidOperation: msg`This can't be done right now. Check what you entered and try again.`,
} as const;

/** A refused right the server names gets its own sentence (web i18n/errors.tsx) */
const BY_PERMISSION = {
  // proposal 0011: reviewing applications
  ApplicationReviewer: msg`Only the reviewers of this form can do that.`,
  CreateThreads: msg`You can't start threads in this channel.`,
  CreateForumPosts: msg`You can't start posts in this forum.`,
  SendMessageInThreads: msg`You can't write in this thread.`,
  CreatePolls: msg`You can't start polls in this channel.`,
  ManageTournaments: msg`You can't run tournaments in this server.`,
} as const;

const FALLBACK = msg`Something went wrong. Try again in a moment.`;

/** Why one may not apply with a form (proposal 0011, ApplicationIneligible) */
function applicationIneligible(i18n: I18n, body: Record<string, unknown>): string {
  switch (body.reason) {
    case "account_age":
      return i18n._(msg`Your account is too new for this form.`);
    case "member_age":
      return i18n._(msg`You haven't been a member long enough for this form.`);
    case "roles":
      return i18n._(msg`You need a role this form asks for.`);
    case "cooldown": {
      const until = typeof body.until === "string" ? Date.parse(body.until) : NaN;
      if (Number.isFinite(until)) {
        const date = new Date(until).toLocaleDateString(i18n.locale);
        return i18n._(msg`You can apply with this form again on ${date}.`);
      }
      return i18n._(msg`You can't apply with this form again yet.`);
    }
    case "timed_out":
      return i18n._(msg`You can't apply while you are timed out.`);
    case "bot":
      return i18n._(msg`Bots can't apply.`);
    default:
      return i18n._(msg`You can't apply with this form.`);
  }
}

/** An application request that does not fit where things stand (ApplicationConflict) */
function applicationConflict(i18n: I18n, reason: unknown): string {
  switch (reason) {
    case "already_pending":
      return i18n._(msg`You already have an application waiting for a decision.`);
    case "form_full":
      return i18n._(msg`This form has too many applications waiting. Try again later.`);
    case "form_closed":
      return i18n._(msg`This form is closed for now.`);
    case "own_application":
      return i18n._(msg`You can't decide on your own application.`);
    case "not_pending":
      return i18n._(msg`This application was already decided or withdrawn.`);
    case "not_a_member":
      return i18n._(msg`The applicant is no longer a member, so the roles can't be given.`);
    default:
      return i18n._(msg`This can't be done with the application now.`);
  }
}

/** The server's applications settings it did not take (ApplicationInvalid { field, reason }) */
function applicationInvalid(i18n: I18n, body: Record<string, unknown>): string {
  if (body.reason === "too_many") return i18n._(msg`Choose at most 10 reviewer roles.`);
  if (body.reason === "unknown_role") return i18n._(msg`One of the chosen roles is no longer on this server.`);
  if (body.reason === "unknown_channel") return i18n._(msg`The log channel is no longer on this server.`);
  return i18n._(msg`Something in the form is not right. Check it and try again.`);
}

/** The creation caps (web 11-28: i18n/errors.tsx), each with its own sentence */
function capText(
  i18n: I18n,
  type: string,
  body: Record<string, unknown>,
  max: number | undefined,
): string | undefined {
  switch (type) {
    case "TooManyServerCreations": {
      if (max === undefined) return undefined;
      if (body.days === 1) {
        return i18n._(msg`You've made ${max} servers today, the most for one day. Try again tomorrow.`);
      }
      if (typeof body.resets_at === "number") {
        const date = new Date(body.resets_at).toLocaleDateString(i18n.locale, { dateStyle: "long" });
        return i18n._(msg`You've made ${max} servers this week, the most for one week. You can make another on ${date}.`);
      }
      return i18n._(msg`You've made ${max} servers this week, the most for one week. Try again in a few days.`);
    }
    case "TooManyOwnedServers":
      return max === undefined
        ? undefined
        : i18n._(msg`You own ${max} servers, the most one person can own. Delete one or give it to someone else first.`);
    case "TooManyFriends": {
      const limit = max ?? 1000;
      return i18n._(msg`You have ${limit} friends, the most one person can have. Remove a friend first.`);
    }
    case "FriendHasTooManyFriends": {
      const limit = max ?? 1000;
      return i18n._(msg`They have ${limit} friends already, the most one person can have.`);
    }
    case "TooManyInvites": {
      const limit = max ?? 999;
      return i18n._(msg`This server has ${limit} invite links already. Delete an old one first.`);
    }
    case "TooManyCategories": {
      const limit = max ?? 50;
      return i18n._(msg`This server has ${limit} categories already, the most it can have.`);
    }
    case "TooManyCategoryChannels": {
      const limit = max ?? 50;
      return i18n._(msg`This category has ${limit} channels already. Put the channel in another category.`);
    }
    case "GroupTooLarge":
      return max === undefined ? undefined : i18n._(msg`This group is too large, you can have up to ${max} users.`);
    case "TooManySounds":
      return max === undefined ? undefined : i18n._(msg`The soundboard has ${max} sounds already. Remove one first.`);
    case "TooManySpeakers":
      return max === undefined ? undefined : i18n._(msg`The stage has ${max} speakers already. Send one back to the listeners first.`);
    case "TooManyChannelWebhooks":
      return max === undefined ? undefined : i18n._(msg`This channel has as many webhooks as it can have (${max}). Delete one first.`);
    case "TooManyServerWebhooks":
      return max === undefined ? undefined : i18n._(msg`This server has as many webhooks as it can have (${max}). Delete one first.`);
    case "TooManyServerEvents":
      return max === undefined ? undefined : i18n._(msg`This server already has ${max} upcoming events. Cancel or delete one first.`);
    case "TooManyServerEventDrafts":
      return max === undefined ? undefined : i18n._(msg`This server already has ${max} event drafts. Publish or delete one first.`);
    case "TooManyPendingFriendRequests":
      return max === undefined ? undefined : i18n._(msg`You've sent too many friend requests, the maximum is ${max}`);
    case "ServerEventOverCapacity": {
      const capacity = typeof body.capacity === "number" ? body.capacity : undefined;
      return capacity === undefined ? undefined : i18n._(msg`All ${capacity} seats are taken. Confirm to seat one more person.`);
    }
    default:
      return undefined;
  }
}

/** The plain-words message for an error, in the current language */
export function errorText(i18n: I18n, error: AuthError): string {
  if (error.type === "FailedValidation") {
    const text = JSON.stringify(error.body).toLowerCase();
    if (text.includes("username")) {
      return i18n._(msg`Usernames take letters, digits and _ . - only, with no spaces or vowel marks.`);
    }
    return i18n._(BY_TYPE.IncorrectData);
  }
  // limits name their maximum (web: i18n/errors.tsx)
  const max = typeof error.body.max === "number" ? error.body.max : undefined;
  const capped = capText(i18n, error.type, error.body, max);
  if (capped) return capped;
  if (max !== undefined) {
    if (error.type === "TooManyServers") return i18n._(msg`You can't be in more than ${max} servers, please leave one and try again.`);
    if (error.type === "TooManyChannels") return i18n._(msg`You can't have more than ${max} channels on this server.`);
    if (error.type === "TooManySupercharges") return i18n._(msg`You've used all your Wings. You can give up to ${max}.`);
    if (error.type === "TooManyEmoji") return i18n._(msg`You can't have more than ${max} emojis on this server.`);
  }
  if (error.type === "MissingPermission" && typeof error.body.permission === "string") {
    const named = BY_PERMISSION[error.body.permission as keyof typeof BY_PERMISSION];
    if (named) return i18n._(named);
  }
  // proposal 0007: a level-3 perk the server does not have (yet)
  if (error.type === "LevelRequired") {
    const level = typeof error.body.level === "number" ? error.body.level : 3;
    return i18n._(msg`This needs a Level ${level} server. Wings on the website unlock it; everything saved stays as it is.`);
  }
  // proposal 0011: applications
  if (error.type === "ApplicationsDisabled") return i18n._(msg`Applications are off in this server.`);
  if (error.type === "ApplicationIneligible") return applicationIneligible(i18n, error.body);
  if (error.type === "ApplicationConflict") return applicationConflict(i18n, error.body.reason);
  if (error.type === "ApplicationInvalid") return applicationInvalid(i18n, error.body);
  if (error.type === "TournamentsDisabled") return i18n._(msg`Tournaments are off in this server. Someone with Manage server can turn them on in Server settings.`);
  const tournament = tournamentErrorText(error.type, error.body);
  if (tournament) return i18n._(tournament);
  if (error.type === "FeatureDisabled" && error.body.feature === "server_events_server") return i18n._(msg`Events are off in this server.`);
  if (error.type === "FeatureDisabled" && error.body.feature === "steam") return i18n._(msg`Steam can't be linked on this server yet.`);
  // proposal 0008: teams
  const team = teamErrorText(error.type, error.body);
  if (team) return i18n._(team);
  const known = BY_TYPE[error.type as keyof typeof BY_TYPE];
  if (known) return i18n._(known);
  if (error.code === "RateLimited" && error.retryAfter) {
    const seconds = Math.max(1, Math.ceil(error.retryAfter / 1000));
    return i18n._(
      msg`That was a lot at once. ${plural(seconds, { one: "Try again in # second.", other: "Try again in # seconds." })}`,
    );
  }
  return i18n._(FALLBACK);
}

/** The technical part shown under "Details": the server type and its message */
export function errorDetails(error: AuthError): string | undefined {
  if (error.type === "Unknown" && !error.technical) return undefined;
  const line = typeof error.body.error === "string" ? `\n${error.body.error}` : "";
  return error.type === "Unknown" || error.type === "Network"
    ? error.technical
    : `${error.type}${line}`;
}

/** Plain words for any failure from the API, in the current language */
export function describeError(err: unknown): string {
  return errorText(appI18n, toAuthError(err));
}

/**
 * A failure while sending an application or saving a form: the server's
 * own sentence for answers or questions it did not take (FailedValidation
 * names the question), the plain words otherwise.
 */
export function describeFormError(err: unknown): string {
  const error = toAuthError(err);
  if (error.type === "FailedValidation" && typeof error.body.error === "string" && error.body.error.trim()) {
    const detail = error.body.error.trim();
    return appI18n._(msg`The form was refused: ${detail}`);
  }
  return errorText(appI18n, error);
}

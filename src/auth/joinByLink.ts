/**
 * Join from an invite in one step (web: components/auth/src/invite
 * InvitePage signUp, inviteLogic.ts): a name, an email and a month and year
 * of birth make an account that is signed in and joined at once. It has no
 * password yet; the confirmation mail sets one, within 3 days.
 */
import type { Api } from "@zrzur/sdk";

import { birthMonth, toAuthError } from "./flow";
import type { Session } from "./session";

/** What `POST /auth/account/join` answers (web JoinByLinkResponse) */
export type JoinByLinkResponse =
  | {
      result: "Entered";
      session: { _id: string; token: string; user_id: string };
      joined?: { type: "Server"; server: { _id: string } } | { type: "JoinRequest" } | { type: "Group"; channel: { _id: string } } | null;
      join_error?: string | null;
      confirm_by: string;
    }
  | { result: "CheckEmail" };

/** What happened, as the screen shows it */
export type JoinOutcome =
  | { kind: "check-email" }
  | { kind: "joined"; session: Session }
  | { kind: "requested"; session: Session }
  | { kind: "refused"; session: Session; error?: string };

/** The request body; the captcha only when there is one */
export function joinBody(input: { email: string; name: string; year: number; month: number; invite: string; captcha?: string | null }) {
  return {
    email: input.email.trim(),
    display_name: input.name.trim(),
    birth_month: birthMonth(input.year, input.month),
    invite: input.invite,
    ...(input.captcha ? { captcha: input.captcha } : {}),
  };
}

/** Make the account and join; failures come back as an AuthError */
export async function joinByLink(api: Api, body: ReturnType<typeof joinBody>): Promise<JoinOutcome> {
  try {
    const answer = (await api.post("/auth/account/join" as never, body as never)) as unknown as JoinByLinkResponse;
    return readJoinAnswer(answer, api.baseURL);
  } catch (err) {
    throw toAuthError(err);
  }
}

/** The web field's rule for "Your name": 2 to 32 characters */
export const nameTooShort = (name: string) => name.trim().length < 2;

/** Read the answer: a mail went out, or an account that joined, asked to join, or was refused */
export function readJoinAnswer(answer: JoinByLinkResponse, apiUrl: string): JoinOutcome {
  if (answer.result === "CheckEmail") return { kind: "check-email" };
  const session: Session = { id: answer.session._id, token: answer.session.token, userId: answer.session.user_id, apiUrl };
  if (answer.joined?.type === "Server") return { kind: "joined", session };
  if (answer.joined?.type === "JoinRequest") return { kind: "requested", session };
  return { kind: "refused", session, error: answer.join_error ?? undefined };
}

/** Where a person lands after joining: the invite's own channel (web arrivalPath) */
export const arrivalHref = (channelId: string) => `/channel/${channelId}`;

/** How long is left to confirm, in whole days or hours, never below one hour (web timeLeft) */
export function timeLeft(confirmBy: string, now = Date.now()) {
  const hours = Math.max(1, Math.ceil((new Date(confirmBy).getTime() - now) / 3_600_000));
  return hours >= 24 ? { unit: "days" as const, count: Math.ceil(hours / 24) } : { unit: "hours" as const, count: hours };
}

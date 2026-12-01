/** Who may send you a direct message, widest first */
export type DmPrivacy = "Everyone" | "Mutual" | "Friends";

/** Who may add you to a group chat, widest first */
export type GroupPrivacy = "Everyone" | "Friends" | "Nobody";

/** Who may see a part of you, widest first */
export type PrivacyAudience = "Mutual" | "Friends" | "Nobody";

/** Who may send you a friend request, widest first */
export type FriendRequestPrivacy = "Everyone" | "Mutual" | "Nobody";

/**
 * Every privacy setting the server knows (web privacyModel.ts). SDK 2.1.0
 * lists only the first two, so the rest are typed here. Servers from before
 * 2026-11-30 don't send `friend_requests`, `profile` or `mutuals`: those
 * rows wait.
 */
export type Privacy = {
  direct_messages: DmPrivacy;
  group_invites: GroupPrivacy;
  message_requests_off?: boolean;
  friend_requests?: FriendRequestPrivacy;
  profile?: PrivacyAudience;
  mutuals?: PrivacyAudience;
  /**
   * Private account: friends see everything, everyone else only the name,
   * the picture and that the account is private. While on, the server
   * answers and enforces every setting at its narrow choice and keeps the
   * saved ones for when it is off again.
   */
  private_account?: boolean;
  share_activity?: boolean | null;
  share_steam_activity?: boolean;
  /** set by the server: under 18, no stated age or a private account */
  activity_friends_only?: boolean;
  activity_intro_seen?: boolean;
};

/** Defaults the server uses, shown while loading or when it can't answer */
export const PRIVACY_DEFAULTS: Privacy = { direct_messages: "Mutual", group_invites: "Friends" };

/**
 * The settings as the server applies them while the private account is on
 * (`narrow_to_private` on the server), so the page shows them the moment the
 * switch moves, before the server answers
 */
export function narrowToPrivate(privacy: Privacy): Privacy {
  const narrowed: Privacy = { ...privacy, direct_messages: "Friends", message_requests_off: false };
  if (privacy.group_invites === "Everyone") narrowed.group_invites = "Friends";
  if (privacy.friend_requests === "Everyone") narrowed.friend_requests = "Mutual";
  if (privacy.profile === "Mutual") narrowed.profile = "Friends";
  if (privacy.mutuals === "Mutual") narrowed.mutuals = "Friends";
  return narrowed;
}

/** What the page shows right after a change, before the server answers */
export function optimisticPrivacy(before: Privacy, update: Partial<Privacy>): Privacy {
  const next = { ...before, ...update };
  // the private account narrows every row at once, as the server will
  return update.private_account ? narrowToPrivate(next) : next;
}

/** The server knows the settings added on 2026-11-30 */
export function hasNewerPrivacy(privacy: Privacy | null | undefined): boolean {
  return privacy?.friend_requests !== undefined;
}

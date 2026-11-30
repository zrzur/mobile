/**
 * Unread state of forum posts (web forum/unreadRules.ts). A forum has no
 * messages of its own: every post is a thread, so a post is new when it has
 * something the reader has not seen. Pure, so the tests share the rule.
 */

/** What the rule needs to know of one post, for this reader */
export type PostRead = {
  /** Post (thread) id: a ULID, so it also says when the post was made */
  id: string;
  /** Newest message of the post */
  lastMessageId?: string;
  archived: boolean;
  /** The reader's read mark in the post; none if never opened */
  readUpTo?: string;
  /** Unread mentions of the reader in the post */
  mentions: number;
  /** The newest message is the reader's own */
  ownLastMessage: boolean;
  /** The reader muted the post or its forum */
  muted: boolean;
};

/**
 * Whether a post has something new for the reader. Posts never opened
 * count from `forumSeen`, the forum's own read mark (the newest activity
 * the reader saw in the list).
 */
export function postUnread(post: PostRead, forumSeen: string | undefined): boolean {
  if (post.mentions > 0) return true;
  if (post.archived || post.muted || post.ownLastMessage) return false;
  const latest = post.lastMessageId ?? post.id;
  const mark = post.readUpTo ?? forumSeen ?? "0";
  return mark.localeCompare(latest) < 0;
}

/** Newest activity among posts: what the reader has now seen in the list */
export function newestActivity(posts: Pick<PostRead, "id" | "lastMessageId">[]): string | undefined {
  let newest: string | undefined;
  for (const post of posts) {
    const latest = post.lastMessageId ?? post.id;
    if (!newest || newest.localeCompare(latest) < 0) newest = latest;
  }
  return newest;
}

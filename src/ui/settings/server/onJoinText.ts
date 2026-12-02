/**
 * The welcome message's helpers (web: settings/server/onJoin.ts): a channel
 * as a real link, the preview a new member sees, and channels typed as
 * plain `#name` text (which nobody can tap).
 */

export const MEMBER = "{member}";
export const SERVER = "{server}";

/** A channel as a real link in a message */
export const channelLink = (id: string) => `<#${id}>`;

/** The message as a new member will see it, with the viewer standing in for the member */
export function previewOf(content: string, viewerId: string, serverName: string): string {
  return content.split(MEMBER).join(`<@${viewerId}>`).split(SERVER).join(serverName);
}

/** A channel written as `#name` is dead text: the names typed that way */
export function deadChannelNames(content: string, names: string[]): string[] {
  const known = new Set(names.map((name) => name.toLowerCase()));
  const found = new Set<string>();
  // not the id form <#…>, and not part of a longer word
  for (const match of content.matchAll(/(?<![<\p{L}\p{N}_-])#([\p{L}\p{N}_-]+)/gu)) {
    if (known.has(match[1].toLowerCase())) found.add(match[1]);
  }
  return [...found];
}

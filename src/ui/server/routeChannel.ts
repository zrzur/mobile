/**
 * The channel id a route shows: /channel, /thread, /forum and /voice pages.
 * The lists mark that row as open (web: the open channel's row), so a
 * channel opened from a link or a notification is marked too.
 */
export function routeChannelId(pathname: string | undefined): string | undefined {
  return pathname ? /^\/(?:channel|thread|forum|voice)\/([^/?#]+)/.exec(pathname)?.[1] : undefined;
}

/** A channel as the wide layout's server landing needs it */
export type LandingChannel = { id: string; isVoice?: boolean };

/**
 * The channel a tablet opens beside the side menu when a server is picked
 * (desktop: the server opens on the channel you left, else its first text
 * channel). A voice room is never opened by itself: joining is a choice.
 * Undefined when the server has no text channel (the pane keeps its hint).
 */
export function serverLanding(categories: { channels: (LandingChannel | undefined)[] }[], last?: string): string | undefined {
  const all = categories.flatMap((c) => c.channels.filter((x): x is LandingChannel => !!x));
  const text = all.filter((c) => !c.isVoice);
  if (last && text.some((c) => c.id === last)) return last;
  return text[0]?.id;
}

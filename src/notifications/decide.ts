/**
 * Whether a message raises a notification, from the shared Rust core
 * (`zrzur-logic`, the rules the desktop uses) when this build has it, else
 * from the TypeScript copy in `levels.ts` (proposal 0046, phase 4).
 *
 * The app keeps the parts that live only on the phone (the synced options:
 * levels, mutes) and hands the core the facts; the core decides. Both paths
 * give the same answer: `notifyParity` checks every combination at start in
 * development builds.
 */
import type { NotificationFacts } from "zrzur-core";

import { rustCore } from "@/lib/rustCore";

import { type ChannelType, channelMuted, channelState, defaultOptions, type NotificationOptions, shouldNotify } from "./levels";

export type NotifyInput = Parameters<typeof shouldNotify>[0];

type Core = NonNullable<ReturnType<typeof rustCore>>;

const PRESENCES = ["Online", "Idle", "Focus", "Busy", "Invisible"] as const;

/** The facts the core reads, from what the app knows */
export function coreFacts(core: Core, input: NotifyInput): NotificationFacts {
  const state = channelState(input.options, {
    id: input.channelId,
    type: input.channelType,
    serverId: input.serverId,
    serverDefault: input.serverDefault,
  });
  const kinds: Record<ChannelType, Core["NotifyChannelKind"][keyof Core["NotifyChannelKind"]]> = {
    SavedMessages: core.NotifyChannelKind.SavedMessages,
    DirectMessage: core.NotifyChannelKind.DirectMessage,
    Group: core.NotifyChannelKind.Group,
    TextChannel: core.NotifyChannelKind.TextChannel,
  };
  const presence = PRESENCES.find((p) => p === input.presence) ?? "Online";
  return {
    selfId: input.selfId || undefined,
    authorId: input.authorId,
    channelId: input.channelId,
    viewingChannelId: input.viewingChannelId,
    focused: input.appActive,
    visible: input.appActive,
    authorBlocked: input.authorBlocked,
    // checked by the controller before it asks (ignored people, message requests)
    authorIgnored: false,
    pendingRequest: false,
    // any other channel type (a voice channel's text) counts as a server channel, as in channelState
    channelKind: kinds[input.channelType] ?? core.NotifyChannelKind.TextChannel,
    channelMuted: channelMuted(input.options, input.channelId, input.serverId, input.now),
    mentioned: input.mentioned,
    level: state === "all" ? core.NotifyLevel.All : state === "mention" ? core.NotifyLevel.Mention : core.NotifyLevel.None,
    presence: core.Presence[presence],
  };
}

function coreNotify(core: Core, input: NotifyInput): boolean {
  return core.notificationDecision(coreFacts(core, input)).tag === core.NotificationDecision_Tags.Notify;
}

/** Whether a message that arrives while the app is open notifies */
export function decideNotify(input: NotifyInput): boolean {
  const core = rustCore();
  if (core) {
    try {
      return coreNotify(core, input);
    } catch {
      // a core that cannot answer never costs a notification decision
    }
  }
  return shouldNotify(input);
}

/** Every combination of the facts that change the answer */
export function notifyCases(): NotifyInput[] {
  const out: NotifyInput[] = [];
  const now = 1_000_000;
  const levels: (keyof typeof levelOptions)[] = ["all", "mention", "none", "default"];
  const levelOptions = {
    all: { channel: { c: "all" } },
    mention: { channel: { c: "mention" } },
    none: { channel: { c: "none" } },
    default: {},
  } as const;
  const types: ChannelType[] = ["SavedMessages", "DirectMessage", "Group", "TextChannel"];
  for (const author of ["me", "other", undefined])
    for (const appActive of [true, false])
      for (const viewing of ["c", "d", undefined])
        for (const authorBlocked of [false, true])
          for (const channelType of types)
            for (const muted of ["no", "channel", "server", "expired"] as const)
              for (const level of levels)
                for (const mentioned of [false, true])
                  for (const presence of [...PRESENCES, undefined]) {
                    const serverId = channelType === "TextChannel" ? "s" : undefined;
                    const base = defaultOptions();
                    const options: NotificationOptions = {
                      ...base,
                      ...(levelOptions[level] as Partial<NotificationOptions>),
                      channel_mutes: muted === "channel" ? { c: {} } : muted === "expired" ? { c: { until: now - 1 } } : {},
                      server_mutes: muted === "server" && serverId ? { s: { until: now + 60_000 } } : {},
                    };
                    out.push({
                      selfId: "me",
                      authorId: author,
                      authorBlocked,
                      channelId: "c",
                      channelType,
                      serverId,
                      serverDefault: level === "default" && serverId ? "All" : undefined,
                      viewingChannelId: viewing,
                      appActive,
                      mentioned,
                      presence,
                      options,
                      now,
                    });
                  }
  return out;
}

/**
 * The cases where the core and the TypeScript rules disagree (empty when
 * they agree), or null when this build has no core.
 */
export function notifyParity(): NotifyInput[] | null {
  const core = rustCore();
  if (!core) return null;
  return notifyCases().filter((input) => coreNotify(core, input) !== shouldNotify(input));
}

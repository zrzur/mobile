import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { Server } from "@zrzur/sdk/solid";

import type { IconName } from "@/ui/Icon";
import { ON_PHONE } from "@/ui/phoneScope";

/** Server settings pages, grouped like the web (ServerSettings.tsx) */
export type SectionId = "overview" | "insights" | "channels" | "emoji" | "soundboard" | "tournaments" | "members" | "roles" | "bans" | "joining" | "safety" | "log" | "apps" | "wings";

export type Section = { id: SectionId; title: string; icon: IconName; category: string };

const ANY_ACCESS = [
  "ManageServer",
  "ManageChannel",
  "ManageRole",
  "ManagePermissions",
  "ManageCustomisation",
  "KickMembers",
  "BanMembers",
  "TimeoutMembers",
  "AssignRoles",
  "ManageNicknames",
  "ViewAuditLogs",
] as const;

const SEE_MEMBERS = ["ManageServer", "KickMembers", "BanMembers", "TimeoutMembers", "AssignRoles", "ManageNicknames"] as const;

/** Whether the person may open server settings at all */
/**
 * The server's Feathers (code name Wings): its level and perks, shown on the
 * phone (Maher, 2026-12-17). Status only: nothing is bought here until in-app
 * purchase is in (store rules); see proposal 0049.
 */
const WINGS_ON_PHONE = true;

export function canOpenServerSettings(server: Server, selfId?: string) {
  return server.ownerId === selfId || server.orPermission(...ANY_ACCESS);
}

/** `tournaments`: this Zrzur node has them (root config `features.tournaments`) */
export function serverSections(i18n: I18n, server: Server, selfId?: string, extras: { tournaments?: boolean } = {}): Section[] {
  const owner = server.ownerId === selfId;
  const any = owner || server.orPermission(...ANY_ACCESS);
  const manage = server.havePermission("ManageServer");
  const general = i18n._(msg`General`);
  const community = i18n._(msg`Community`);
  const safety = i18n._(msg({ message: "Safety", context: "server-settings" }));
  const members = i18n._(msg`Members`);
  const out: Section[] = [];
  if (any) {
    out.push({ id: "overview", title: i18n._(msg`Overview`), icon: "identification-card", category: general });
    if (manage && ON_PHONE.serverBuilders) out.push({ id: "insights", title: i18n._(msg({ message: "Insights", context: "server insights" })), icon: "waveform", category: general });
    out.push({ id: "channels", title: i18n._(msg`Channels`), icon: "hash", category: general });
    out.push({ id: "joining", title: i18n._(msg`Joining`), icon: "sign-in", category: community });
    if (ON_PHONE.serverBuilders) out.push({ id: "emoji", title: i18n._(msg`Emoji`), icon: "smiley", category: community });
    if (ON_PHONE.serverBuilders) out.push({ id: "soundboard", title: i18n._(msg`Soundboard`), icon: "music-note", category: community });
  }
  // proposal 0006: Manage server turns tournaments on and sets their defaults
  if (manage && extras.tournaments) out.push({ id: "tournaments", title: i18n._(msg`Tournaments`), icon: "game-controller", category: community });
  if (manage) out.push({ id: "safety", title: i18n._(msg({ message: "Safety", context: "server-settings" })), icon: "shield-check", category: safety });
  if (ON_PHONE.serverBuilders && server.havePermission("ViewAuditLogs")) out.push({ id: "log", title: i18n._(msg`Audit log`), icon: "clock-counter-clockwise", category: safety });
  if (any && (server.orPermission(...SEE_MEMBERS) || manage)) out.push({ id: "members", title: members, icon: "users", category: members });
  if (any) out.push({ id: "roles", title: i18n._(msg`Roles`), icon: "key", category: members });
  if (server.havePermission("BanMembers")) out.push({ id: "bans", title: i18n._(msg`Bans`), icon: "gavel", category: members });
  if (ON_PHONE.serverBuilders && (manage || server.orPermission("KickMembers", "ManageWebhooks"))) out.push({ id: "apps", title: i18n._(msg`Apps`), icon: "robot", category: i18n._(msg`Apps`) });
  if (manage && WINGS_ON_PHONE) out.push({ id: "wings", title: i18n._(msg({ message: "Wings", context: "server-settings" })), icon: "lightning", category: i18n._(msg`Extras`) });
  return out;
}

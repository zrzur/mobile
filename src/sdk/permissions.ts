import { DEFAULT_PERMISSION_DIRECT_MESSAGE as SDK_DIRECT_MESSAGE, Permission as SdkPermission } from "@zrzur/sdk";

/**
 * The permissions with the ones newer than the SDK this app ships
 * (@zrzur/sdk 2.2.0 on npm): Create polls, bit 50 (backend 26.4.0,
 * migration 108; web stoat.js `Permission.CreatePolls`) and Manage
 * tournaments, bit 51 (proposal 0006). Drop them once the SDK on npm has
 * them.
 */
export const Permission = {
  ...SdkPermission,
  /** Start a poll in a channel (on top of Send Messages and Send Embeds; in the defaults) */
  CreatePolls: 2n ** 50n,
  /** Create, edit, run, seed and cancel the server's tournaments (a server right, not in the defaults) */
  ManageTournaments: 2n ** 51n,
} as const;

/** A direct message's rights and a group's defaults, as the server has them */
export const DEFAULT_PERMISSION_DIRECT_MESSAGE = SDK_DIRECT_MESSAGE | Permission.CreatePolls;

export type PermissionName = keyof typeof Permission;

/** The parts of a channel `channelHas` looks at */
export type PermissionChannel = {
  type: string;
  permission: bigint;
  permissions?: bigint | null;
};

/**
 * The permission bits of a channel, with what the installed SDK leaves out
 * of its own defaults: the server sends Create polls in a server's and a
 * group's permissions, but a direct message and a group without its own
 * permissions use the SDK's built-in defaults, which predate the bit
 * (backend DEFAULT_PERMISSION has it).
 */
export function channelPermission(channel: PermissionChannel): bigint {
  const bits = channel.permission;
  const sdkDefaults =
    (channel.type === "DirectMessage" && (bits & SdkPermission.SendMessage) === SdkPermission.SendMessage) ||
    (channel.type === "Group" && channel.permissions == null);
  return sdkDefaults ? bits | Permission.CreatePolls : bits;
}

/** Whether every one of the permissions is granted in the channel */
export function channelHas(channel: PermissionChannel, ...names: PermissionName[]): boolean {
  const want = names.reduce((all, name) => all | Permission[name], 0n);
  return (channelPermission(channel) & want) === want;
}

import { DEFAULT_PERMISSION_DIRECT_MESSAGE as SDK_DM, Permission as SdkPermission } from "@zrzur/sdk";

import { canCreatePoll } from "@/chat/rich/composer";

import { channelHas, channelPermission, DEFAULT_PERMISSION_DIRECT_MESSAGE, Permission } from "../permissions";

const pollsOn = { configuration: { features: { polls: true } } };
const RICH = SdkPermission.ViewChannel | SdkPermission.SendMessage | SdkPermission.SendEmbeds;

describe("Create polls (bit 50)", () => {
  it("is bit 50, next to the SDK's own bits", () => {
    expect(Permission.CreatePolls).toBe(1n << 50n);
    expect(Permission.SendMessage).toBe(SdkPermission.SendMessage);
    expect(DEFAULT_PERMISSION_DIRECT_MESSAGE & Permission.CreatePolls).toBe(Permission.CreatePolls);
  });

  it("follows the server in a server channel", () => {
    expect(canCreatePoll({ type: "TextChannel", permission: RICH | Permission.CreatePolls }, pollsOn)).toBe(true);
    expect(canCreatePoll({ type: "TextChannel", permission: RICH }, pollsOn)).toBe(false);
    expect(canCreatePoll({ type: "TextChannel", permission: Permission.CreatePolls | SdkPermission.SendMessage }, pollsOn)).toBe(false);
  });

  it("is on in a direct message and a group on the defaults, as on the server", () => {
    expect(channelHas({ type: "DirectMessage", permission: SDK_DM }, "CreatePolls")).toBe(true);
    expect(canCreatePoll({ type: "Group", permission: SDK_DM, permissions: undefined }, pollsOn)).toBe(true);
    // a group with its own permissions says itself
    expect(canCreatePoll({ type: "Group", permission: RICH, permissions: RICH }, pollsOn)).toBe(false);
    // view only (blocked): nothing added
    expect(channelPermission({ type: "DirectMessage", permission: SdkPermission.ViewChannel })).toBe(SdkPermission.ViewChannel);
  });

  it("needs polls switched on", () => {
    expect(canCreatePoll({ type: "TextChannel", permission: RICH | Permission.CreatePolls }, { configuration: {} })).toBe(false);
  });
});

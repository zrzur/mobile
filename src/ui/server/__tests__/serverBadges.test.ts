import { serverBadgeIds } from "../ServerBadges";

jest.mock("@/ui/profile/parts", () => ({ BadgeMark: () => null }));
jest.mock("@/ui/settings/user/profile-badge-text", () => ({ useBadgeText: () => () => ({ name: "", description: "", earn: "" }) }));

describe("server status badges (web ServerStatusBadges)", () => {
  it("shows Official and Verified from the trusted flags only", () => {
    expect(serverBadgeIds(undefined)).toEqual([]);
    expect(serverBadgeIds(0)).toEqual([]);
    expect(serverBadgeIds(1)).toEqual(["server_official"]);
    expect(serverBadgeIds(2)).toEqual(["server_verified"]);
    expect(serverBadgeIds(3)).toEqual(["server_official", "server_verified"]);
    expect(serverBadgeIds(4)).toEqual([]);
  });
});

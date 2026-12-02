import { PROGRAM_BADGE, applicationsOpen, canAppeal, channelFrom, channelReady, editableStatus, failureCode, programOf, programsApi, showsVerifiedServer, splitLines, type BadgeApplication } from "../programsApi";

describe("badge programs", () => {
  it("each program leads to its badge and back", () => {
    expect(programOf("partner")).toBe("partner");
    // Verified Server Owner is cancelled (owner, 2026-11-24): the Verified
    // Server program leads to the server's mark, applied for in server settings
    expect(programOf("verified_server_owner")).toBeUndefined();
    expect(PROGRAM_BADGE.verified_server).toBe("server_verified");
    expect(programOf("verified_bot_developer")).toBe("verified_bot");
    expect(programOf("creator")).toBeUndefined();
    expect(PROGRAM_BADGE.verified_bot).toBe("verified_bot_developer");
  });

  it("reads the code of a refused request, nothing else", () => {
    expect(failureCode({ type: "FailedValidation", error: "reapply_wait" })).toBe("reapply_wait");
    expect(failureCode(JSON.stringify({ type: "FailedValidation", error: "not_eligible:members" }))).toBe("not_eligible:members");
    expect(failureCode({ type: "NotFound" })).toBeUndefined();
    expect(failureCode("not json")).toBeUndefined();
    expect(failureCode(undefined)).toBeUndefined();
  });

  it("calls the program routes with their bodies", async () => {
    const calls: [string, string, unknown][] = [];
    const api = {
      get: jest.fn(async (path: string, params?: object) => (calls.push(["GET", path, params]), [])),
      post: jest.fn(async (path: string, body?: object) => (calls.push(["POST", path, body]), {})),
      patch: jest.fn(async (path: string, body?: object) => (calls.push(["PATCH", path, body]), {})),
    };
    const client = { api } as never;
    await programsApi.eligibility(client, "verified_server", "S1", true);
    await programsApi.create(client, { program: "partner", target_id: "S2", authorized: true });
    await programsApi.challenge(client, "A1", "dns", "example.org");
    await programsApi.appeal(client, "A1", "Our site links to the server now.");
    expect(calls).toEqual([
      ["GET", "/badges/programs/verified_server/eligibility", { target: "S1", exception: true }],
      ["POST", "/badges/applications", { program: "partner", target_id: "S2", authorized: true }],
      ["POST", "/badges/applications/A1/ownership", { method: "dns", domain: "example.org" }],
      ["POST", "/badges/applications/A1/appeal", { text: "Our site links to the server now." }],
    ]);
  });

  it("is open only when the server says so, and Verified Server only to the owner", () => {
    expect(applicationsOpen(undefined)).toBe(false);
    expect(applicationsOpen({ configuration: { features: {} } } as never)).toBe(false);
    expect(applicationsOpen({ configuration: { features: { badge_applications: true } } } as never)).toBe(true);
    expect(showsVerifiedServer(true, true)).toBe(true);
    expect(showsVerifiedServer(false, true)).toBe(false);
    expect(showsVerifiedServer(true, false)).toBe(false);
  });

  it("knows what the applicant can still do", () => {
    const base = { status: "Refused", appeal_until: 2000 } as BadgeApplication;
    expect(canAppeal(base, 1000)).toBe(true);
    expect(canAppeal(base, 3000)).toBe(false);
    expect(canAppeal({ ...base, appeal: { status: "Open", created_at: 1, reasons: [] } }, 1000)).toBe(false);
    expect(editableStatus(undefined)).toBe(true);
    expect(editableStatus("MoreInfo")).toBe(true);
    expect(editableStatus("Submitted")).toBe(false);
  });

  it("builds the Content Creator channel from the form", () => {
    expect(splitLines(" https://a.example \n\nhttps://b.example ")).toEqual(["https://a.example", "https://b.example"]);
    const form = { platform: "other" as const, platformName: " Odysee ", url: " https://odysee.com/@me ", category: "art" as const, works: "", schedule: "" };
    const channel = channelFrom(form);
    expect(channel).toEqual({ platform: "other", platform_name: "Odysee", url: "https://odysee.com/@me", category: "art", works: [], schedule: undefined });
    expect(channelFrom({ ...form, category: "" })).toBeUndefined();
    expect(channelReady(channel, true)).toBe(false);
    expect(channelReady(channelFrom({ ...form, schedule: "Fridays 20:00" }), true)).toBe(true);
    expect(channelReady(channelFrom({ ...form, works: "a b c d e" }), false)).toBe(false);
    expect(channelReady(channelFrom({ ...form, works: "a b c d e" }), true)).toBe(true);
  });
});

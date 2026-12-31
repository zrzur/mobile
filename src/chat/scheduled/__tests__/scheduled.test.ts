import { forChannel, scheduleProblem } from "../model";
import { SILENT_FLAG, takeSilentPrefix } from "../silent";

describe("silent messages", () => {
  it("takes a leading @silent off, any case, and only there", () => {
    expect(takeSilentPrefix("@silent hi")).toEqual({ content: "hi", silent: true });
    expect(takeSilentPrefix("@SILENT")).toEqual({ content: "", silent: true });
    expect(takeSilentPrefix("hi @silent")).toEqual({ content: "hi @silent", silent: false });
    expect(takeSilentPrefix("@silently")).toEqual({ content: "@silently", silent: false });
    expect(takeSilentPrefix(undefined)).toEqual({ content: "", silent: false });
  });
  it("is the SuppressNotifications flag (bit 1)", () => {
    expect(SILENT_FLAG).toBe(2);
  });
});

describe("scheduled messages", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  it("wants a time at least a minute ahead and within the allowed days", () => {
    expect(scheduleProblem(new Date(now.getTime() + 30_000), now)).toBe("past");
    expect(scheduleProblem(new Date(now.getTime() + 61_000), now)).toBeUndefined();
    expect(scheduleProblem(new Date(now.getTime() + 31 * 86_400_000), now)).toBe("far");
    expect(scheduleProblem(new Date(now.getTime() + 31 * 86_400_000), now, 60)).toBeUndefined();
    expect(scheduleProblem(new Date("nope"), now)).toBe("past");
  });
  it("lists one channel's, soonest first", () => {
    const m = (id: string, channel: string, send_at: number) => ({ _id: id, channel, send_at, created_at: 0, content: "", silent: false, state: "Pending" as const });
    expect(forChannel([m("a", "x", 3), m("b", "y", 1), m("c", "x", 2)], "x").map((s) => s._id)).toEqual(["c", "a"]);
  });
});

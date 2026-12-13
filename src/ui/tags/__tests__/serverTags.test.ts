import { badgeRects, mixHex } from "../ServerTagBadge";
import { noteServerTagUser, readServerTagEvent, resetServerTags, serverTagBadgeOf, serverTagOf, setServerTagOf, wornOf } from "../serverTags";

const tag = { server: "S1", tag: "ZRZ", badge: "fox", colour: "#e0115f" };

describe("server tags", () => {
  beforeEach(() => resetServerTags());
  it("reads a worn tag from the wire, or none", () => {
    expect(wornOf(tag)).toEqual(tag);
    expect(wornOf({ server: "S1" })).toBeNull();
    expect(wornOf(null)).toBeNull();
  });
  it("keeps what a user wears, from copies, updates and clears", () => {
    noteServerTagUser("U1", { _id: "U1", username: "a", server_tag: tag });
    expect(serverTagOf("U1")).toEqual(tag);
    // a later copy without the field does not take it off
    noteServerTagUser("U1", { _id: "U1", username: "a" });
    expect(serverTagOf("U1")).toEqual(tag);
    readServerTagEvent({ type: "UserUpdate", id: "U1", data: {}, clear: ["ServerTag"] });
    expect(serverTagOf("U1")).toBeNull();
    readServerTagEvent({ type: "UserUpdate", id: "U1", data: { server_tag: tag } });
    expect(serverTagOf("U1")).toEqual(tag);
    readServerTagEvent({ type: "ServerDelete", id: "S1" });
    expect(serverTagOf("U1")).toBeNull();
  });
  it("sets your own at once", () => {
    setServerTagOf("ME", tag);
    expect(serverTagOf("ME")).toEqual(tag);
    setServerTagOf("ME", null);
    expect(serverTagOf("ME")).toBeNull();
  });
  it("falls back to the shield and paints the body in the tag's colour", () => {
    expect(serverTagBadgeOf("nope")).toBe("shield");
    expect(serverTagBadgeOf("fox")).toBe("fox");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    const fills = new Set(badgeRects("fox", "#e0115f").map((r) => r.fill));
    expect(fills.has("#e0115f")).toBe(true);
    expect(fills.has("#140f1c")).toBe(true);
  });
});

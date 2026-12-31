import { serverLanding } from "../serverLanding";

describe("serverLanding", () => {
  const cats = [
    { channels: [{ id: "v1", isVoice: true }, undefined, { id: "t1" }] },
    { channels: [{ id: "t2" }] },
  ];
  it("opens the channel left last", () => expect(serverLanding(cats, "t2")).toBe("t2"));
  it("falls back to the first text channel, skipping voice rooms", () => expect(serverLanding(cats)).toBe("t1"));
  it("never lands in a voice room, even the one left last", () => expect(serverLanding(cats, "v1")).toBe("t1"));
  it("forgets a channel that is gone", () => expect(serverLanding(cats, "gone")).toBe("t1"));
  it("gives nothing for a server with only voice rooms", () => expect(serverLanding([{ channels: [{ id: "v", isVoice: true }] }])).toBeUndefined());
});

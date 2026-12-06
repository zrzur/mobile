import { readRoomEvent, resetRoomMarks } from "../roomMarks";

// the store is read through the hook; the event reader's answer says whether a mark changed
describe("room marks read the API's voice fields", () => {
  beforeEach(() => resetRoomMarks());

  it("reads the temporary room's owner from voice.temporary", () => {
    expect(readRoomEvent({ type: "ChannelCreate", _id: "r1", voice: { temporary: "u1" } })).toBe(true);
    // the same again changes nothing
    expect(readRoomEvent({ type: "ChannelUpdate", id: "r1", data: { voice: { temporary: "u1" } } })).toBe(false);
  });

  it("follows the linked chat (voice.chat) as it is set and taken away", () => {
    expect(readRoomEvent({ type: "Ready", channels: [{ _id: "r2", voice: {} }] })).toBe(false);
    expect(readRoomEvent({ type: "ChannelUpdate", id: "r2", data: { voice: { chat: "general" } } })).toBe(true);
    expect(readRoomEvent({ type: "ChannelUpdate", id: "r2", data: { voice: {} } })).toBe(true);
  });
});

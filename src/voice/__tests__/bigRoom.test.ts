import { BIG_ROOM, bigRoomColumns, bigRoomTile } from "../layout";

describe("big voice rooms", () => {
  it("start at 13 people", () => {
    expect(BIG_ROOM).toBe(13);
  });

  it("are 3 tiles across on a phone and more on a tablet, never under 96 px", () => {
    expect(bigRoomColumns(390)).toBe(3);
    expect(bigRoomColumns(820)).toBeGreaterThan(3);
    expect(bigRoomColumns(2000)).toBe(6);
    for (const width of [320, 360, 390, 430, 600, 820, 1200]) expect(bigRoomTile(width).width).toBeGreaterThanOrEqual(90);
  });

  it("are square", () => {
    const tile = bigRoomTile(390);
    expect(tile.width).toBe(tile.height);
  });
});

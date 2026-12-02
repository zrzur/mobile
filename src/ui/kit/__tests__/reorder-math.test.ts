import { dropSlot, makeWay } from "../reorderMath";

describe("reorder", () => {
  it("lands in the slot the row is held over, within the list", () => {
    expect(dropSlot(1, 0, 52, 4)).toBe(1);
    expect(dropSlot(1, 30, 52, 4)).toBe(2);
    expect(dropSlot(1, 20, 52, 4)).toBe(1);
    expect(dropSlot(1, -60, 52, 4)).toBe(0);
    expect(dropSlot(1, 999, 52, 4)).toBe(3);
    expect(dropSlot(1, -999, 52, 4)).toBe(0);
  });

  it("moves the rows in between out of the way, toward the empty place", () => {
    // row 0 held over slot 2: rows 1 and 2 move up
    expect(makeWay(1, 0, 2, 52)).toBe(-52);
    expect(makeWay(2, 0, 2, 52)).toBe(-52);
    expect(makeWay(3, 0, 2, 52)).toBe(0);
    // row 3 held over slot 1: rows 1 and 2 move down
    expect(makeWay(1, 3, 1, 52)).toBe(52);
    expect(makeWay(2, 3, 1, 52)).toBe(52);
    expect(makeWay(0, 3, 1, 52)).toBe(0);
    // the held row itself, and nothing held
    expect(makeWay(3, 3, 1, 52)).toBe(0);
    expect(makeWay(1, -1, -1, 52)).toBe(0);
  });
});

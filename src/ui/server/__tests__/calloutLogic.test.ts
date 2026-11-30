import { calloutFor, jumpTarget, visibleRange } from "../calloutLogic";

const visible = { first: 5, last: 10 };

describe("unread callout (web UnreadCallout)", () => {
  it("shows nothing before the list is measured or with nothing unread", () => {
    expect(calloutFor([{ index: 1, mentions: 0 }], undefined)).toBeUndefined();
    expect(calloutFor([], visible)).toBeUndefined();
  });

  it("shows nothing while an unread row is on screen", () => {
    expect(calloutFor([{ index: 1, mentions: 0 }, { index: 7, mentions: 0 }], visible)).toBeUndefined();
  });

  it("points above first, then below", () => {
    expect(calloutFor([{ index: 1, mentions: 0 }, { index: 20, mentions: 0 }], visible)).toEqual({ direction: "above", mentions: 0 });
    expect(calloutFor([{ index: 20, mentions: 0 }], visible)).toEqual({ direction: "below", mentions: 0 });
  });

  it("mentions win over plain unreads and are added up", () => {
    const rows = [
      { index: 1, mentions: 0 },
      { index: 7, mentions: 0 },
      { index: 15, mentions: 2 },
      { index: 30, mentions: 3 },
    ];
    // the plain unread on screen does not hide the mentions below
    expect(calloutFor(rows, visible)).toEqual({ direction: "below", mentions: 5 });
  });

  it("jumps to the nearest row on the pill's side", () => {
    const rows = [
      { index: 1, mentions: 0 },
      { index: 3, mentions: 0 },
      { index: 20, mentions: 0 },
    ];
    expect(jumpTarget(rows, visible, calloutFor(rows, visible))).toBe(3);
    const below = [
      { index: 25, mentions: 1 },
      { index: 12, mentions: 1 },
    ];
    expect(jumpTarget(below, visible, calloutFor(below, visible))).toBe(12);
  });

  it("reads the visible range from viewable items", () => {
    expect(visibleRange([{ index: 4 }, { index: 2 }, { index: 9, isViewable: false }, { index: null }])).toEqual({ first: 2, last: 4 });
    expect(visibleRange([])).toBeUndefined();
  });
});

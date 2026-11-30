import { paneFallback } from "../usePaneWidth";

describe("pane width before the first layout", () => {
  it("uses a width shared by the screen around it", () => {
    expect(paneFallback(1180, 808, { window: 0, width: 0 })).toBe(808);
  });

  it("uses the last pane measured at this window width", () => {
    expect(paneFallback(1180, undefined, { window: 1180, width: 807 })).toBe(807);
  });

  it("falls back to the window when the window changed or nothing was measured", () => {
    expect(paneFallback(820, undefined, { window: 1180, width: 807 })).toBe(820);
    expect(paneFallback(390, undefined, { window: 0, width: 0 })).toBe(390);
  });
});

import { autoFill } from "../grid";

describe("auto-fill grid", () => {
  it("fits columns as the web's grid does", () => {
    // an iPad at 820 px: 488 px pane, 24 px padding each side
    expect(autoFill(440, 104, 8)).toEqual({ columns: 4, size: 104 });
    expect(autoFill(440, 240, 12)).toEqual({ columns: 1, size: 440 });
    expect(autoFill(440, 112, 8)).toEqual({ columns: 3, size: 141.33 });
  });
  it("keeps one column when there is no room", () => {
    expect(autoFill(50, 104, 8).columns).toBe(1);
    expect(autoFill(0, 104, 8)).toEqual({ columns: 1, size: 0 });
  });
});

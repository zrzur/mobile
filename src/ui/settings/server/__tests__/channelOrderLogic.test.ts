import { categoriesToSave, defaultTouched, flatten, keepHidden, moveInFlat, orderedCategories, sameOrder, stepCategory } from "../channelOrderLogic";

const stored = [
  { id: "A", title: "Talk", channels: ["a1", "a2"] },
  { id: "B", title: "Games", channels: ["b1"] },
];
const known = ["x1", "a1", "a2", "b1", "x2"];

describe("channel order", () => {
  it("puts channels in no category first", () => {
    const ordered = orderedCategories(stored, known);
    expect(ordered.map((c) => c.id)).toEqual(["default", "A", "B"]);
    expect(ordered[0].channelIds).toEqual(["x1", "x2"]);
  });

  it("moves a channel under the header above it", () => {
    const ordered = orderedCategories(stored, known);
    // flat: [default, x1, x2, A, a1, a2, B, b1]
    expect(flatten(ordered)).toHaveLength(8);
    const moved = moveInFlat(ordered, 1, 7);
    expect(moved.find((c) => c.id === "B")?.channelIds).toEqual(["b1", "x1"]);
    expect(moved.find((c) => c.id === "default")?.channelIds).toEqual(["x2"]);
    expect(defaultTouched(ordered, moved)).toBe(false);
    expect(categoriesToSave(moved, ["A", "B"], false).map((c) => c.id)).toEqual(["A", "B"]);
  });

  it("never lands above the first header", () => {
    const ordered = orderedCategories(stored, known);
    const moved = moveInFlat(ordered, 4, 0);
    expect(moved[0].id).toBe("default");
    expect(moved[0].channelIds).toEqual(["a1", "x1", "x2"]);
    expect(defaultTouched(ordered, moved)).toBe(true);
    expect(categoriesToSave(moved, ["A", "B"], true)[0].id).toBe("default");
  });

  it("steps categories but keeps default first", () => {
    const ordered = orderedCategories(stored, known);
    expect(stepCategory(ordered, "B", -1).map((c) => c.id)).toEqual(["default", "B", "A"]);
    expect(stepCategory(ordered, "A", -1)).toBe(ordered);
    expect(sameOrder(ordered, orderedCategories(stored, known))).toBe(true);
  });
});

describe("keepHidden", () => {
  it("keeps channels the list did not show in their category", () => {
    const saved = [{ id: "A", title: "Talk", channels: ["a2", "a1"] }];
    expect(keepHidden(saved, [{ id: "A", title: "Talk", channels: ["a1", "secret", "a2"] }], ["a1", "a2"])[0].channels).toEqual(["a2", "a1", "secret"]);
  });
});

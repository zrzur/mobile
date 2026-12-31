import { STACK_UNDER, stacksUnder } from "../ListRow";

describe("a settings row on a narrow phone", () => {
  it("puts a wide control under the words below 380 pt (320 pt phones in German and Russian)", () => {
    expect(stacksUnder(320, { wrap: true, stackNarrow: true, hasEnd: true })).toBe(true);
    expect(stacksUnder(360, { wrap: true, stackNarrow: true, hasEnd: true })).toBe(true);
  });

  it("keeps the control beside the words on a normal phone and a tablet", () => {
    expect(stacksUnder(STACK_UNDER, { wrap: true, stackNarrow: true, hasEnd: true })).toBe(false);
    expect(stacksUnder(412, { wrap: true, stackNarrow: true, hasEnd: true })).toBe(false);
  });

  it("never moves a switch or a chevron row (they ask for no stacking), nor a row without a control", () => {
    expect(stacksUnder(320, { wrap: true, hasEnd: true })).toBe(false);
    expect(stacksUnder(320, { wrap: true, stackNarrow: true, hasEnd: false })).toBe(false);
    expect(stacksUnder(320, { stackNarrow: true, hasEnd: true })).toBe(false);
  });
});

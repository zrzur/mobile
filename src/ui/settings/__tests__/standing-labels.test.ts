import { standingLabelsFit } from "../user/standingLabels";

describe("standing labels under the bars", () => {
  const column = (412 - 64 - 16) / 5;
  it("show on a 412 dp phone in English", () => {
    expect(standingLabelsFit(["All good", "Limited", "Very limited", "At risk", "Suspended"], column)).toBe(true);
  });
  it("hide when a German word would break mid-word", () => {
    expect(standingLabelsFit(["Alles gut", "Eingeschränkt", "Stark eingeschränkt", "Gefährdet", "Gesperrt"], column)).toBe(false);
  });
  it("show again on a tablet", () => {
    expect(standingLabelsFit(["Alles gut", "Eingeschränkt", "Stark eingeschränkt", "Gefährdet", "Gesperrt"], (800 - 80) / 5)).toBe(true);
  });
});

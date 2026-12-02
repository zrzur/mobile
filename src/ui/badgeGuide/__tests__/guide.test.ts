import { type CatalogueBadge, criteriaChanged, type GuideSection, shownSections } from "../guide";

const sections: GuideSection[] = [
  { id: "team", title: "Zrzur team", entries: [{ id: "founder", details: [] }, { id: "staff", details: [] }] },
  { id: "time", title: "Time and support", entries: [{ id: "plus", details: [] }] },
  { id: "marks", title: "Server and bot marks", entries: [{ id: "server_owner", details: [] }] },
];

const badge = (id: string, retired = false): CatalogueBadge => ({ id, bit: 1, category: "official", tier: 0, priority: 1, rule: "staff", retired });

describe("badge guide", () => {
  it("shows every entry of the text without the catalogue, the Feather badge only with subscriptions", () => {
    expect(shownSections(sections, undefined, true).flatMap((s) => s.entries.map((e) => e.id))).toEqual(["founder", "staff", "plus", "server_owner"]);
    expect(shownSections(sections, undefined, false).map((s) => s.id)).toEqual(["team", "marks"]);
  });

  it("takes out what the live catalogue says was retired, and a section left empty", () => {
    const shown = shownSections(sections, [badge("staff", true), badge("server_owner", true), badge("founder")], true);
    expect(shown.map((s) => [s.id, s.entries.map((e) => e.id)])).toEqual([
      ["team", ["founder"]],
      ["time", ["plus"]],
    ]);
  });

  it("says the day the criteria changed as a date", () => {
    expect(criteriaChanged("en-GB")).toBe("24 November 2026");
  });
});

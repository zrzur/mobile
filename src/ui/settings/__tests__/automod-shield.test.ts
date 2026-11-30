import { type Rule, SHIELD_RULE_ID, findPresetRule, presetTrigger, togglePreset, withPresetAllow } from "../automod";

const keywords: Rule = { id: "rule1", name: "Words", enabled: true, trigger: { type: "Keywords", words: ["x"], allow: [] }, actions: { block: true } };

describe("Zrzur Shield presets (web automod.ts)", () => {
  it("keeps the chosen lists in one rule that blocks", () => {
    const one = togglePreset([keywords], "SexualContent", "Commonly flagged words");
    const rule = findPresetRule(one)!;
    expect(rule.id).toBe(SHIELD_RULE_ID);
    expect(rule.actions.block).toBe(true);
    expect(presetTrigger(rule)?.presets).toEqual(["SexualContent"]);
    const two = togglePreset(one, "InsultsAndSlurs", "ignored");
    expect(presetTrigger(findPresetRule(two)!)?.presets).toEqual(["InsultsAndSlurs", "SexualContent"]);
    expect(two).toHaveLength(2);
  });

  it("drops the rule with its last list", () => {
    const on = togglePreset([keywords], "SevereProfanity", "Commonly flagged words");
    expect(togglePreset(on, "SevereProfanity", "x")).toEqual([keywords]);
  });

  it("cuts the allow list to what the server takes", () => {
    const rule = findPresetRule(togglePreset([], "SexualContent", "n"))!;
    const allow = presetTrigger(withPresetAllow(rule, ["a", "a", "b".repeat(61), ...Array.from({ length: 120 }, (_, i) => `w${i}`)]))!.allow!;
    expect(allow[0]).toBe("a");
    expect(allow).not.toContain("b".repeat(61));
    expect(allow).toHaveLength(100);
  });
});

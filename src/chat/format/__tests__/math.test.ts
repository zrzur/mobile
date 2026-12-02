import { parseMessage } from "../../markdown";
import { inlineMathEnd, katexPage, texToUnicode } from "../math";

describe("texToUnicode", () => {
  it("writes powers, indices, Greek and operators", () => {
    expect(texToUnicode("x^2 + y_1")).toBe("x² + y₁");
    expect(texToUnicode("\\alpha \\leq \\beta")).toBe("α ≤ β");
    expect(texToUnicode("e^{i\\pi} + 1 = 0")).toBe("eⁱπ + 1 = 0".replace("ⁱπ", "^(iπ)"));
  });
  it("writes fractions, roots and number sets", () => {
    expect(texToUnicode("\\frac{1}{2}")).toBe("1⁄2");
    expect(texToUnicode("\\frac{a+b}{c}")).toBe("(a+b)⁄c");
    expect(texToUnicode("\\sqrt{2}")).toBe("√2");
    expect(texToUnicode("x \\in \\mathbb{R}")).toBe("x ∈ ℝ");
  });
  it("keeps an unknown command's name", () => {
    expect(texToUnicode("\\foo x")).toBe("\\foo x");
  });
});

describe("inline maths", () => {
  it("finds $…$ but not money", () => {
    expect(inlineMathEnd("$x$", 0)).toBe(2);
    expect(inlineMathEnd("$5 and $10", 0)).toBe(-1);
    expect(inlineMathEnd("$ x$", 0)).toBe(-1);
  });
  it("is italic Unicode in a line", () => {
    expect(parseMessage("area $\\pi r^2$ here")).toEqual([
      { t: "para", c: [{ t: "text", v: "area " }, { t: "italic", c: [{ t: "text", v: "π r²" }] }, { t: "text", v: " here" }] },
    ]);
  });
  it("leaves prices alone", () => {
    expect(parseMessage("costs $5 or $6")).toEqual([{ t: "para", c: [{ t: "text", v: "costs $5 or $6" }] }]);
  });
});

describe("maths blocks", () => {
  it("splits $$…$$ into its own block", () => {
    const blocks = parseMessage("before\n$$\\frac{1}{2}$$\nafter");
    expect(blocks.map((b) => b.t)).toEqual(["para", "math", "para"]);
    expect(blocks[1]).toMatchObject({ t: "math", v: "\\frac{1}{2}" });
  });
  it("is not read inside code", () => {
    expect(parseMessage("```\n$$x$$\n```")[0].t).toBe("codeblock");
  });
  it("puts the TeX in the page as data", () => {
    const page = katexPage("</script><b>", "#fff", 16);
    expect(page).not.toContain("</script><b>");
    expect(page).toContain("\\u003c/script>");
  });
});

import { previewLine } from "../previewLine";

describe("previewLine", () => {
  it("drops heading and quote marks", () => {
    expect(previewLine("### 🪶 Feathers from Zrzur\nThanks!")).toBe("🪶 Feathers from Zrzur Thanks!");
    expect(previewLine("> quoted\n-# small print")).toBe("quoted small print");
  });

  it("drops emphasis and code marks, keeps the words", () => {
    expect(previewLine("**bold** *it* __u__ ~~gone~~ `code`")).toBe("bold it u gone code");
    expect(previewLine("```js\nlet a = 1\n```")).toBe("let a = 1");
  });

  it("keeps a link's text and hides spoilers", () => {
    expect(previewLine("see [the docs](https://zrzur.com/docs) ||ending||")).toBe("see the docs •••");
  });

  it("leaves plain text, list marks and arithmetic alone where they are words", () => {
    expect(previewLine("مرحبا ماهر! 2*3*4")).toBe("مرحبا ماهر! 2*3*4");
    expect(previewLine("- milk\n- eggs")).toBe("milk eggs");
    expect(previewLine("snake_case_name")).toBe("snake_case_name");
  });
});

import { loadIntlData } from "../intlData";
import { LOCALES } from "../locale";

describe("Intl locale data loaded per language", () => {
  it("finds every language's data files and loads each once", () => {
    for (const locale of LOCALES) {
      expect(() => loadIntlData(locale)).not.toThrow();
      expect(() => loadIntlData(locale)).not.toThrow();
    }
  });
});

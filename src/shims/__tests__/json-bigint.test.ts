import * as real from "json-with-bigint";

import { JSONParse, JSONStringify } from "../json-bigint";

describe("fast JSON used by the SDK on phones", () => {
  it("parses ordinary payloads like JSON.parse", () => {
    const text = '{"id":"01JABCDEFGHJKMNPQRSTVWXYZ","n":42,"t":1764547200000,"a":[1,"x",null,true]}';
    expect(JSONParse(text)).toEqual(JSON.parse(text));
    expect(JSONParse(text, (k, v) => (k === "n" ? v + 1 : v)).n).toBe(43);
  });

  it("parses big integers like the real json-with-bigint", () => {
    const text = '{"big":12345678901234567890,"small":1,"s":"12345678901234567890"}';
    const parsed = JSONParse(text);
    expect(parsed).toEqual(real.JSONParse(text));
    expect(parsed.big).toBe(BigInt("12345678901234567890"));
    expect(parsed.s).toBe("12345678901234567890");
  });

  it("stringifies plain objects and BigInt values", () => {
    expect(JSONStringify({ a: 1, b: "x" })).toBe('{"a":1,"b":"x"}');
    const out = JSONStringify({ big: BigInt("12345678901234567890"), a: 1 });
    expect(out).toBe(real.JSONStringify({ big: BigInt("12345678901234567890"), a: 1 }));
    expect(out).toContain("12345678901234567890");
  });
});

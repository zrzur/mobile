import { allowFailure, approvalHref, codeFromScan, isHandoffCode, readRequest } from "../qrSignIn";

const CODE = "AbCdEfGhIjKlMnOpQr_-1234";

describe("codeFromScan", () => {
  it("takes the computer's link", () => {
    expect(codeFromScan(`zrzur://qr-sign-in?code=${CODE}`)).toBe(CODE);
    expect(codeFromScan(`  ZRZUR://qr-sign-in/?code=${CODE}\n`)).toBe(CODE);
  });

  it("ignores everything else", () => {
    for (const data of [
      undefined,
      null,
      "",
      CODE,
      `https://app.zrzur.com/qr-sign-in?code=${CODE}`,
      `zrzur://voice-sign-in?code=${CODE}`,
      `zrzur://qr-sign-in?code=${CODE}&next=https://evil.example`,
      `zrzur://qr-sign-in?code=${CODE}#x`,
      "zrzur://qr-sign-in?code=short",
      `zrzur://qr-sign-in?code=${CODE.slice(0, 23)}*`,
      `javascript:alert(1)//zrzur://qr-sign-in?code=${CODE}`,
    ]) {
      expect(codeFromScan(data)).toBeUndefined();
    }
  });
});

describe("isHandoffCode", () => {
  it("is the server's shape", () => {
    expect(isHandoffCode(CODE)).toBe(true);
    expect(isHandoffCode(`${CODE}x`)).toBe(false);
    expect(isHandoffCode("../../auth/session/all____")).toBe(false);
    expect(isHandoffCode(undefined)).toBe(false);
  });

  it("makes the screen's address", () => {
    expect(approvalHref(CODE)).toBe(`/qr-sign-in/${CODE}`);
  });
});

describe("readRequest", () => {
  it("reads a QR handoff", () => {
    expect(readRequest({ name: " Zrzur on Windows ", same_network: true, choices: [42, 17, 88] })).toEqual({
      name: "Zrzur on Windows",
      sameNetwork: true,
      choices: [42, 17, 88],
    });
    expect(readRequest({ name: "Zrzur on Linux", same_network: false, choices: [10, 99, 50] })?.sameNetwork).toBe(false);
  });

  it("refuses a plain handoff and odd answers", () => {
    expect(readRequest({ name: "Zrzur Voice", same_network: true })).toBeUndefined();
    expect(readRequest({ name: "", same_network: true, choices: [1, 2, 3] })).toBeUndefined();
    expect(readRequest({ name: "x", choices: [10, 10, 11] })).toBeUndefined();
    expect(readRequest({ name: "x", choices: [10, 11] })).toBeUndefined();
    expect(readRequest({ name: "x", choices: [10, 11, 100] })).toBeUndefined();
    expect(readRequest({ name: "x", choices: ["10", 11, 12] })).toBeUndefined();
    expect(readRequest(null)).toBeUndefined();
    expect(readRequest("x")).toBeUndefined();
  });

  it("keeps a long name short", () => {
    expect(readRequest({ name: "a".repeat(200), choices: [10, 11, 12] })?.name).toHaveLength(64);
  });
});

describe("allowFailure", () => {
  it("names what went wrong", () => {
    expect(allowFailure("NotFound", true)).toBe("expired");
    expect(allowFailure("InvalidOperation", true)).toBe("wrong-number");
    expect(allowFailure("InvalidOperation", false)).toBe("not-allowed");
    expect(allowFailure("InternalError", true)).toBe("other");
    expect(allowFailure(undefined, true)).toBe("other");
  });
});

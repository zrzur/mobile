import { allowFailure, codeFromScan, handScannedCode, isHandoffCode, platformLabel, readRequest, takeScannedCode } from "../qrSignIn";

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

});

describe("handScannedCode / takeScannedCode", () => {
  it("hands a scanned code to the approval screen once", () => {
    handScannedCode(CODE, 1000);
    expect(takeScannedCode(1500)).toBe(CODE);
    // taken: a second look (another screen, a link) finds nothing
    expect(takeScannedCode(1600)).toBeUndefined();
  });

  it("forgets a code nobody took in time, and refuses anything else", () => {
    handScannedCode(CODE, 0);
    expect(takeScannedCode(30_001)).toBeUndefined();
    handScannedCode("not-a-code", 0);
    expect(takeScannedCode(1)).toBeUndefined();
    expect(takeScannedCode(2)).toBeUndefined();
  });
});

describe("readRequest", () => {
  it("reads a QR handoff by its platform", () => {
    expect(readRequest({ name: "Zrzur for Windows", platform: "windows", same_network: true, choices: [42, 17, 88] })).toEqual({
      platform: "windows",
      sameNetwork: true,
      choices: [42, 17, 88],
    });
    expect(readRequest({ platform: "linux", same_network: false, choices: [10, 99, 50] })?.sameNetwork).toBe(false);
    expect(platformLabel("macos")).toBe("macOS");
  });

  it("refuses a plain handoff, free-text names and odd answers", () => {
    expect(readRequest({ name: "Zrzur Voice", same_network: true })).toBeUndefined();
    // a name the computer wrote is never shown: no platform, no screen
    expect(readRequest({ name: "Your bank: pick 42", choices: [42, 17, 88] })).toBeUndefined();
    expect(readRequest({ platform: "Windows (official)", choices: [42, 17, 88] })).toBeUndefined();
    expect(readRequest({ platform: "windows", choices: [10, 10, 11] })).toBeUndefined();
    expect(readRequest({ platform: "windows", choices: [10, 11] })).toBeUndefined();
    expect(readRequest({ platform: "windows", choices: [10, 11, 100] })).toBeUndefined();
    expect(readRequest({ platform: "windows", choices: ["10", 11, 12] })).toBeUndefined();
    expect(readRequest(null)).toBeUndefined();
    expect(readRequest("x")).toBeUndefined();
  });
});

describe("allowFailure", () => {
  it("names what went wrong", () => {
    expect(allowFailure("NotFound", "unknown")).toBe("expired");
    // a wrong number ends the handoff; an unconfirmed account leaves it
    expect(allowFailure("InvalidOperation", "gone")).toBe("wrong-number");
    expect(allowFailure("InvalidOperation", "there")).toBe("not-allowed");
    expect(allowFailure("InternalError", "unknown")).toBe("other");
  });

  it("never calls a lost connection a wrong number (re-check N4)", () => {
    // the second read had no answer: whether the code is gone is not known
    expect(allowFailure("InvalidOperation", "unknown")).toBe("uncertain");
    // the Allow itself had no answer: the computer may be signed in
    expect(allowFailure(undefined, "unknown")).toBe("uncertain");
  });
});

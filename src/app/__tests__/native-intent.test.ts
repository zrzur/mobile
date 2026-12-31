import { setInsideApp, takeLink } from "@/notifications/pending";

import { redirectSystemPath } from "../+native-intent";

describe("redirectSystemPath", () => {
  beforeEach(() => {
    setInsideApp(false);
    takeLink();
  });

  it("opens a QR sign-in link on the scanner only, and never keeps it for after sign-in", () => {
    const code = "AbCdEfGhIjKlMnOpQr_-1234";
    for (const path of [`zrzur://qr-sign-in?code=${code}`, `zrzur://qr-sign-in/${code}`, `https://app.zrzur.com/qr-sign-in?code=${code}`]) {
      expect(redirectSystemPath({ path, initial: true })).toBe("/qr-sign-in");
      expect(takeLink()).toBeUndefined();
    }
  });

  it("still keeps other signed-in pages for after sign-in", () => {
    const href = redirectSystemPath({ path: "zrzur://settings/sessions", initial: true });
    expect(href).toMatch(/sessions$/);
    expect(takeLink()).toBe(href);
  });
});

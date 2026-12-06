import { authorizeBody, consentHref, linkValue, permissionList, previewQuery, redirectHost } from "../oauth";

/** A consent link's query, as expo-router hands it over */
const LINK = {
  client_id: "APP",
  redirect_uri: "https://example.com/callback",
  response_type: "code",
  scope: "identify bot.install",
  state: "s1",
  code_challenge: "abc",
  code_challenge_method: "S256",
};

const NAMES = [
  [2 ** 0, "Manage channels"],
  [2 ** 22, "Send messages"],
  [2 ** 37, "Mention everyone"],
] as const;

describe("OAuth2 consent (web OAuth.tsx)", () => {
  it("reads one value of the link like URLSearchParams.get", () => {
    expect(linkValue({ a: "1" }, "a")).toBe("1");
    expect(linkValue({ a: ["1", "2"] }, "a")).toBe("1");
    expect(linkValue({}, "a")).toBeNull();
  });

  it("asks for the preview with every field, missing ones empty", () => {
    expect(previewQuery({ client_id: "APP" })).toEqual({
      client_id: "APP",
      redirect_uri: "",
      response_type: "",
      scope: "",
      state: "",
      code_challenge: "",
      code_challenge_method: "",
      permissions: undefined,
    });
    expect(previewQuery({ ...LINK, permissions: "8" }).permissions).toBe(8);
    // an empty value is "not named", as in the answer: the page must preview the same grant the server gives
    expect(previewQuery({ ...LINK, permissions: "" }).permissions).toBeUndefined();
    expect(previewQuery({ ...LINK, permissions: "0" }).permissions).toBe(0);
  });

  it("answers with the link's fields and the choice", () => {
    expect(authorizeBody(LINK, false)).toEqual({ ...LINK, approve: false });
    // the server only when approving an install
    expect(authorizeBody(LINK, true, { server: "S" })).toEqual({ ...LINK, approve: true, server_id: "S" });
    expect(authorizeBody(LINK, false, { server: "S" })).not.toHaveProperty("server_id");
    expect(authorizeBody(LINK, true)).not.toHaveProperty("server_id");
  });

  it("sends permissions only when the link names them", () => {
    expect(authorizeBody({ ...LINK, permissions: "4194304" }, true, { server: "S" }).permissions).toBe(4194304);
    expect(authorizeBody({ ...LINK, permissions: "" }, true, { server: "S" })).not.toHaveProperty("permissions");
    expect(authorizeBody(LINK, true, { server: "S" })).not.toHaveProperty("permissions");
  });

  it("names the permissions that are set, past 32 bits too", () => {
    expect(permissionList(2 ** 0 + 2 ** 37, NAMES)).toEqual({ listed: ["Manage channels", "Mention everyone"], other: false });
    // a bit without a name is "Other permissions"
    expect(permissionList(2 ** 22 + 2 ** 5, NAMES)).toEqual({ listed: ["Send messages"], other: true });
    expect(permissionList(2 ** 40, NAMES)).toEqual({ listed: [], other: true });
  });

  it("shows the redirect's host", () => {
    expect(redirectHost("https://example.com:8443/cb?x=1")).toBe("example.com:8443");
    expect(redirectHost("not a url")).toBe("not a url");
  });

  it("keeps the link's query for the in-app path", () => {
    expect(consentHref(new URLSearchParams("client_id=A&scope=identify"))).toBe("/oauth2/authorize?client_id=A&scope=identify");
    expect(consentHref(new URLSearchParams())).toBe("/oauth2/authorize");
  });
});

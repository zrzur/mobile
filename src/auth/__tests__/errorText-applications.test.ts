import { i18n } from "@lingui/core";
import { ApiError } from "@zrzur/sdk";

import { describeFormError, errorText } from "../errorText";
import { AuthError } from "../flow";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

const err = (type: string, body: Record<string, unknown> = {}) => new AuthError("Unknown", type, { type, body });

describe("applications errors (proposal 0011)", () => {
  it("names each settings field the server did not take", () => {
    expect(errorText(i18n, err("ApplicationInvalid", { field: "reviewer_roles", reason: "too_many" }))).toBe("Choose at most 10 reviewer roles.");
    expect(errorText(i18n, err("ApplicationInvalid", { field: "reviewer_roles", reason: "unknown_role" }))).toBe("One of the chosen roles is no longer on this server.");
    expect(errorText(i18n, err("ApplicationInvalid", { field: "log_channel", reason: "unknown_channel" }))).toBe("The log channel is no longer on this server.");
  });

  it("says why someone can't apply, with the day the cooldown ends", () => {
    expect(errorText(i18n, err("ApplicationIneligible", { reason: "timed_out" }))).toBe("You can't apply while you are timed out.");
    expect(errorText(i18n, err("ApplicationIneligible", { reason: "cooldown", until: "2026-12-20T00:00:00Z" }))).toMatch(/^You can apply with this form again on /);
    expect(errorText(i18n, err("ApplicationConflict", { reason: "form_full" }))).toBe("This form has too many applications waiting. Try again later.");
  });

  it("shows the server's own sentence for an answer or question it did not take", () => {
    const failed = new ApiError(400, "POST", "/servers/S/member_applications/forms/F/apply", { type: "FailedValidation", error: "“Age” needs an answer" });
    expect(describeFormError(failed)).toBe("The form was refused: “Age” needs an answer");
    const conflict = new ApiError(409, "POST", "/x", { type: "ApplicationConflict", reason: "already_pending" });
    expect(describeFormError(conflict)).toBe("You already have an application waiting for a decision.");
  });
});

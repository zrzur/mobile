// Counts read right in every language: the catalogs' plural forms, run
// through Lingui as the app runs them (Arabic has six forms, Russian four).
import { setupI18n } from "@lingui/core";
import { generateMessageId } from "@lingui/message-utils/generateMessageId";

import { messages as ar } from "../locales/ar/messages";
import { messages as en } from "../locales/en/messages";
import { messages as ru } from "../locales/ru/messages";
import { messages as zh } from "../locales/zh-Hans/messages";

const USERS = "{n, plural, one {# user} other {# users}}";
const DAYS = "Confirm your email within {0, plural, one {# day} other {# days}} to keep this account.";

function make(locale: string, messages: Record<string, unknown>) {
  const i18n = setupI18n({ locale, messages: { [locale]: messages as never } });
  return (source: string, values: Record<string, unknown>) => i18n._(generateMessageId(source), values);
}

describe("plural forms", () => {
  it("English: one and other", () => {
    const t = make("en", en);
    expect(t(USERS, { n: 1 })).toBe("1 user");
    expect(t(USERS, { n: 2 })).toBe("2 users");
    expect(t(DAYS, { 0: 1 })).toBe("Confirm your email within 1 day to keep this account.");
  });

  it("Arabic: one, two, few, many, other", () => {
    const t = make("ar", ar);
    expect(t(USERS, { n: 1 })).toBe("مستخدم واحد");
    expect(t(USERS, { n: 2 })).toBe("مستخدمان");
    expect(t(USERS, { n: 5 })).toBe("5 مستخدمين");
    expect(t(USERS, { n: 11 })).toBe("11 مستخدمًا");
    expect(t(USERS, { n: 100 })).toBe("100 مستخدم");
    expect(t(DAYS, { 0: 2 })).toBe("أكّد بريدك الإلكتروني خلال يومين لتحتفظ بهذا الحساب.");
  });

  it("Russian: one, few, many", () => {
    const t = make("ru", ru);
    expect(t(USERS, { n: 1 })).toBe("1 пользователь");
    expect(t(USERS, { n: 3 })).toBe("3 пользователя");
    expect(t(USERS, { n: 5 })).toBe("5 пользователей");
    expect(t(USERS, { n: 21 })).toBe("21 пользователь");
  });

  it("Chinese: one form", () => {
    expect(make("zh-Hans", zh)(USERS, { n: 3 })).toBe("3 位用户");
  });
});

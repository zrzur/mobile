import * as real from "json-with-bigint";

/**
 * Fast JSON for the SDK. Hermes has no JSON.parse source context, so the real
 * json-with-bigint takes its slow path (a regex pass plus a reviver on every
 * value) for every gateway event and API reply. IDs are ULID strings, so a
 * payload only needs that path when it holds a long run of digits that could
 * be an integer beyond 2^53. Everything else goes straight to JSON.parse.
 * metro.config.js maps "json-with-bigint" here, except for this file's own
 * import, which gets the real package.
 */

const LONG_DIGITS = /\d{16,}/;

export const JSONParse: typeof JSON.parse = (text, reviver) =>
  typeof text === "string" && text && !LONG_DIGITS.test(text) ? JSON.parse(text, reviver) : real.JSONParse(text, reviver);

export const JSONStringify: typeof JSON.stringify = ((value: unknown, replacer?: never, space?: string | number) => {
  try {
    return JSON.stringify(value, replacer, space);
  } catch (error) {
    if (error instanceof TypeError) return real.JSONStringify(value, replacer, space);
    throw error;
  }
}) as typeof JSON.stringify;

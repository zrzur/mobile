import type { API } from "@zrzur/sdk/solid";

/**
 * "Sign in with Zrzur" (web: src/interface/OAuth.tsx and oauthApi in
 * interactions/api.ts): reading the authorize link, the permission list and
 * the body of the answer. Pure, so the consent screen and the tests share it.
 */

/** The link's query as expo-router hands it over (a repeated key is a list) */
export type LinkParams = Record<string, string | string[] | undefined>;

/** One value of the link, like URLSearchParams.get: the first of a list, null when missing */
export function linkValue(params: LinkParams, name: string): string | null {
  const value = params[name];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** The GET /oauth2/authorize query (web oauthApi.preview): missing values are sent empty */
export function previewQuery(params: LinkParams) {
  const value = (name: string) => linkValue(params, name) ?? "";
  const permissions = linkValue(params, "permissions");
  return {
    client_id: value("client_id"),
    redirect_uri: value("redirect_uri"),
    response_type: value("response_type"),
    scope: value("scope"),
    state: value("state"),
    code_challenge: value("code_challenge"),
    code_challenge_method: value("code_challenge_method"),
    // an empty value is "not named", as in authorizeBody: the server gives the defaults
    permissions: permissions !== null && permissions !== "" ? Number(permissions) : undefined,
  };
}

/** The POST /oauth2/authorize body (web Consent decide) */
export function authorizeBody(params: LinkParams, approve: boolean, install?: { server?: string }): API.DataAuthorize {
  const value = (name: string) => linkValue(params, name) ?? "";
  const out: API.DataAuthorize = {
    client_id: value("client_id"),
    redirect_uri: value("redirect_uri"),
    response_type: value("response_type"),
    scope: value("scope"),
    state: value("state"),
    code_challenge: value("code_challenge"),
    code_challenge_method: value("code_challenge_method"),
    approve,
  };
  if (approve && install) out.server_id = install.server;
  // Only what the link names. Without it the server gives the bot its
  // default permissions, the ones the page lists, at most: only the part
  // the installer holds, and none without Manage Roles. Sending the list
  // back would make it a strict request that fails for an installer
  // without Manage Roles (web).
  const permissions = linkValue(params, "permissions");
  if (permissions !== null && permissions !== "") out.permissions = Number(permissions);
  return out;
}

/** Whether `bits` has `bit` (bits go past 32, so no bitwise operators) */
function has(bits: number, bit: number): boolean {
  return Math.floor(bits / bit) % 2 === 1;
}

/**
 * The names of the bits that are set, and whether any bit without a name
 * is set too ("Other permissions")
 */
export function permissionList(bits: number, names: readonly (readonly [number, string])[]): { listed: string[]; other: boolean } {
  const listed = names.filter(([bit]) => has(bits, bit)).map(([, name]) => name);
  const known = names.reduce((sum, [bit]) => sum + (has(bits, bit) ? bit : 0), 0);
  return { listed, other: bits !== known };
}

/** The host the app sends the person back to; the address itself when it has none */
export function redirectHost(uri: string): string {
  try {
    return new URL(uri).host || uri;
  } catch {
    return uri;
  }
}

/** The in-app path of a consent link, keeping its query as it came */
export function consentHref(query: URLSearchParams): string {
  const search = query.toString();
  return search ? `/oauth2/authorize?${search}` : "/oauth2/authorize";
}

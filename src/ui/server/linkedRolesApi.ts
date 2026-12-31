/**
 * Linked roles (Zrzur 26.5, web LinkedRoleRow, P7-15): a role members take
 * themselves once they have linked an account on that service.
 */
export type LinkedRole = { role: string; service: string };

/** Services a linked role can ask for, as the server knows them */
export const LINKED_ROLE_SERVICES = ["steam", "twitch", "github", "battlenet", "spotify", "xbox", "playstation", "bluesky"] as const;

/** Proper names: the same in every language */
export const LINKED_SERVICE_NAMES: Record<string, string> = {
  steam: "Steam",
  twitch: "Twitch",
  github: "GitHub",
  battlenet: "Battle.net",
  spotify: "Spotify",
  xbox: "Xbox",
  playstation: "PlayStation",
  bluesky: "Bluesky",
};

type RawApi = {
  get(path: string): Promise<unknown>;
  put(path: string, body?: object): Promise<unknown>;
  post(path: string, body?: object): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

const base = (server: string) => `/servers/${encodeURIComponent(server)}/linked_roles`;

export const linkedRolesApi = {
  list: (api: unknown, server: string) => (api as RawApi).get(base(server)) as Promise<LinkedRole[]>,
  set: (api: unknown, server: string, role: string, service: string) =>
    (api as RawApi).put(`${base(server)}/${encodeURIComponent(role)}`, { service }) as Promise<LinkedRole>,
  remove: (api: unknown, server: string, role: string) => (api as RawApi).delete(`${base(server)}/${encodeURIComponent(role)}`),
  claim: (api: unknown, server: string, role: string) => (api as RawApi).post(`${base(server)}/${encodeURIComponent(role)}/claim`),
  unclaim: (api: unknown, server: string, role: string) => (api as RawApi).delete(`${base(server)}/${encodeURIComponent(role)}/claim`),
};

/** The service a role asks for, or "" when it is not a linked role */
export const linkedServiceOf = (list: readonly LinkedRole[] | undefined, role: string) => list?.find((l) => l.role === role)?.service ?? "";

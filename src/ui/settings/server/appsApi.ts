import type { useClient } from "@/client/ClientProvider";

import type { AppCommand, Rule } from "../apps";

/*
 * Server settings → Apps: the bot platform's installed apps and who may use
 * their commands (web: settings/server/apps/api.ts). These keep
 * `/servers/<id>/applications`; member applications (ui/applications/api.ts)
 * use `/servers/<id>/member_applications`, a different feature.
 */

export type Install = { application: { _id: string }; installed_at: string; installed_by: string; permissions: number; scopes: string[] };
export type RulesScope = { command_id?: string | null; permissions: Rule[] };

type Api = ReturnType<typeof useClient>["api"];

export const appsApi = {
  installed: async (api: Api, serverId: string) => (await api.get(`/servers/${serverId}/applications` as never)) as unknown as Install[],
  remove: (api: Api, serverId: string, appId: string) => api.delete(`/servers/${serverId}/applications/${appId}` as never),
  commands: async (api: Api, serverId: string, appId: string) => (await api.get(`/servers/${serverId}/applications/${appId}/commands` as never)) as unknown as AppCommand[],
  rules: async (api: Api, serverId: string, appId: string) => (await api.get(`/servers/${serverId}/applications/${appId}/permissions` as never)) as unknown as RulesScope[],
  saveRules: (api: Api, serverId: string, appId: string, commandId: string | undefined, permissions: Rule[]) =>
    commandId
      ? api.put(`/servers/${serverId}/applications/${appId}/commands/${commandId}/permissions` as never, { permissions } as never)
      : api.put(`/servers/${serverId}/applications/${appId}/permissions` as never, { permissions } as never),
};

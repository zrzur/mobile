import { Permission } from "@zrzur/sdk";
import type { Server } from "@zrzur/sdk/solid";

/** Whether you may plan and run the events of a server (Manage Server includes it) */
export const canManageEvents = (server: Pick<Server, "permission">) => (server.permission & Permission.ManageEvents) === Permission.ManageEvents;

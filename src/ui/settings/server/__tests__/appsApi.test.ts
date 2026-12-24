import { appsApi } from "../appsApi";

/**
 * The bot platform's installed apps keep `/servers/<id>/applications`; only
 * member applications (ui/applications/api.ts) moved to `/member_applications`.
 */
describe("installed apps routes", () => {
  it("stay on /servers/<id>/applications", async () => {
    const calls: string[] = [];
    const record = (method: string) => async (path: string) => {
      calls.push(`${method} ${path}`);
      return [];
    };
    const api = { get: record("GET"), delete: record("DELETE"), put: record("PUT") } as never;
    await appsApi.installed(api, "S");
    await appsApi.remove(api, "S", "B");
    await appsApi.commands(api, "S", "B");
    await appsApi.rules(api, "S", "B");
    await appsApi.saveRules(api, "S", "B", undefined, []);
    await appsApi.saveRules(api, "S", "B", "C", []);
    expect(calls).toEqual([
      "GET /servers/S/applications",
      "DELETE /servers/S/applications/B",
      "GET /servers/S/applications/B/commands",
      "GET /servers/S/applications/B/permissions",
      "PUT /servers/S/applications/B/permissions",
      "PUT /servers/S/applications/B/commands/C/permissions",
    ]);
  });
});

import { linkedRolesApi, linkedServiceOf } from "../linkedRolesApi";

it("calls the linked role routes", async () => {
  const api = { get: jest.fn(async () => []), put: jest.fn(async () => ({})), post: jest.fn(async () => ({})), delete: jest.fn(async () => undefined) };
  await linkedRolesApi.list(api, "S");
  await linkedRolesApi.set(api, "S", "R", "steam");
  await linkedRolesApi.remove(api, "S", "R");
  await linkedRolesApi.claim(api, "S", "R");
  await linkedRolesApi.unclaim(api, "S", "R");
  expect(api.get).toHaveBeenCalledWith("/servers/S/linked_roles");
  expect(api.put).toHaveBeenCalledWith("/servers/S/linked_roles/R", { service: "steam" });
  expect(api.delete).toHaveBeenCalledWith("/servers/S/linked_roles/R");
  expect(api.post).toHaveBeenCalledWith("/servers/S/linked_roles/R/claim");
  expect(api.delete).toHaveBeenCalledWith("/servers/S/linked_roles/R/claim");
});

it("finds the service a role asks for", () => {
  expect(linkedServiceOf([{ role: "R", service: "github" }], "R")).toBe("github");
  expect(linkedServiceOf([{ role: "R", service: "github" }], "X")).toBe("");
  expect(linkedServiceOf(undefined, "R")).toBe("");
});

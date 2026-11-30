import { routeChannelId } from "../routeChannel";

it("reads the channel of a channel, thread, forum or voice route", () => {
  expect(routeChannelId("/channel/ABC")).toBe("ABC");
  expect(routeChannelId("/thread/T1")).toBe("T1");
  expect(routeChannelId("/forum/F")).toBe("F");
  expect(routeChannelId("/voice/V/")).toBe("V");
  expect(routeChannelId("/server/S")).toBeUndefined();
  expect(routeChannelId("/channel-settings/C")).toBeUndefined();
  expect(routeChannelId(undefined)).toBeUndefined();
});

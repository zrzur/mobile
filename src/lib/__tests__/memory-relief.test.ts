import { Image } from "expo-image";
import { AppState } from "react-native";

import { attachMemoryRelief } from "../memoryRelief";

jest.mock("expo-image", () => ({ Image: { clearMemoryCache: jest.fn(async () => true) } }));

describe("memory relief", () => {
  const handlers: Record<string, (value?: unknown) => void> = {};
  const removed: string[] = [];
  beforeEach(() => {
    (Image.clearMemoryCache as jest.Mock).mockClear();
    removed.length = 0;
    jest.spyOn(AppState, "addEventListener").mockImplementation(((type: string, handler: (value?: unknown) => void) => {
      handlers[type] = handler;
      return { remove: () => removed.push(type) };
    }) as never);
  });

  it("empties the picture memory in the background and on a memory warning, not when active", () => {
    const stop = attachMemoryRelief();
    handlers.change("active");
    handlers.change("inactive");
    expect(Image.clearMemoryCache).not.toHaveBeenCalled();
    handlers.change("background");
    expect(Image.clearMemoryCache).toHaveBeenCalledTimes(1);
    handlers.memoryWarning();
    expect(Image.clearMemoryCache).toHaveBeenCalledTimes(2);
    stop();
    expect(removed.sort()).toEqual(["change", "memoryWarning"]);
  });
});

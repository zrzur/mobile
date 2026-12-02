import { renderHook } from "@testing-library/react-native";
import { createSignal } from "solid-js";

import { useFields } from "../hooks";

jest.mock("../ClientProvider", () => ({ useClient: () => ({}), useLiveStatus: () => "connected" }));

it("keeps the last value when the object it reads is gone (a deleted message)", async () => {
  const [gone, setGone] = createSignal(false);
  const message = {
    get reactions() {
      if (gone()) return undefined as unknown as Map<string, Set<string>>;
      return new Map([["👍", new Set(["me"])]]);
    },
  };
  const { result } = await renderHook(() => useFields(message, (m) => [...m.reactions.entries()].length));
  expect(result.current).toBe(1);
  setGone(true);
  expect(result.current).toBe(1);
});

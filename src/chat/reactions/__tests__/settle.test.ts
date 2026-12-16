import { haptics } from "@/ui/kit/haptics";

import { settleReaction } from "../settle";

jest.mock("@/ui/kit/haptics", () => ({ haptics: { error: jest.fn() } }));

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("settleReaction", () => {
  beforeEach(() => jest.clearAllMocks());

  it("buzzes and reports a refused reaction instead of leaving it unhandled", async () => {
    const onError = jest.fn();
    settleReaction(Promise.reject(new Error("403")), onError);
    await flush();
    expect(haptics.error).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it("stays quiet when the reaction goes through", async () => {
    settleReaction(Promise.resolve());
    await flush();
    expect(haptics.error).not.toHaveBeenCalled();
  });
});

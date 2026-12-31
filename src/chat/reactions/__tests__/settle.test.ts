import { showError } from "@/ui/kit/toast";

import { settleReaction } from "../settle";

jest.mock("@/ui/kit/toast", () => ({ showError: jest.fn() }));

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("settleReaction", () => {
  beforeEach(() => jest.clearAllMocks());

  it("says why a reaction was refused instead of leaving it unhandled", async () => {
    settleReaction(Promise.reject(new Error("403")));
    await flush();
    expect(showError).toHaveBeenCalledTimes(1);
    expect(showError).toHaveBeenCalledWith(expect.any(Error));
  });

  it("stays quiet when the reaction goes through", async () => {
    settleReaction(Promise.resolve());
    await flush();
    expect(showError).not.toHaveBeenCalled();
  });
});

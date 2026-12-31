import { pipShape, pipShare } from "../pipLogic";

describe("picture-in-picture share", () => {
  it("follows the share shown large", () => {
    expect(pipShare(["a", "b"], "b")).toBe("b");
  });

  it("takes the first share when the large one is gone or none is chosen", () => {
    expect(pipShare(["a", "b"], "c")).toBe("a");
    expect(pipShare(["a"], undefined)).toBe("a");
  });

  it("has no window without a share", () => {
    expect(pipShare([], "a")).toBeUndefined();
  });

  it("keeps the video's shape", () => {
    expect(pipShape({ width: 1920, height: 1080 })).toEqual({ width: 1000, height: 563 });
    expect(pipShape({ width: 1080, height: 2400 })).toEqual({ width: 450, height: 1000 });
  });

  it("uses 16:9 until the size is known", () => {
    expect(pipShape(undefined)).toEqual({ width: 16, height: 9 });
    expect(pipShape({ width: 0, height: 0 })).toEqual({ width: 16, height: 9 });
  });
});

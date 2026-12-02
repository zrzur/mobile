import { arrowProgress, PULL_ARMED, PULL_MAX, pullArmed, pullDistance, pullSince, pullVelocity, rowOffset } from "../swipe";

describe("swipe to reply", () => {
  it("follows the finger 1:1 up to the armed point, then resists and stops at the max", () => {
    expect(rowOffset(-5)).toBe(0);
    expect(rowOffset(0)).toBe(0);
    expect(rowOffset(30)).toBe(30);
    expect(rowOffset(PULL_ARMED)).toBe(PULL_ARMED);
    const past = rowOffset(PULL_ARMED + 20);
    expect(past).toBeGreaterThan(PULL_ARMED);
    expect(past).toBeLessThan(PULL_ARMED + 20);
    expect(rowOffset(1000)).toBe(PULL_MAX);
  });

  it("pulls toward the start side: left in English, right in Arabic", () => {
    expect(pullDistance(-40, false)).toBe(40);
    expect(pullDistance(40, false)).toBe(0);
    expect(pullDistance(40, true)).toBe(40);
    expect(pullDistance(-40, true)).toBe(0);
  });

  it("measures from where the gesture started, so the row does not jump by the slop", () => {
    // English: active at -12, finger at -13 → 1 px of pull
    expect(pullSince(-13, -12, false)).toBe(1);
    expect(pullSince(-12, -12, false)).toBe(0);
    expect(pullSince(-76, -12, false)).toBe(64);
    // Arabic mirrors it
    expect(pullSince(76, 12, true)).toBe(64);
    // going back past the start is no pull
    expect(pullSince(-5, -12, false)).toBe(0);
  });

  it("turns the finger's speed into the pull's direction", () => {
    expect(pullVelocity(-800, false)).toBe(800);
    expect(pullVelocity(800, true)).toBe(800);
    expect(pullVelocity(300, false)).toBe(-300);
  });

  it("arms at 64 px and grows the arrow until then", () => {
    expect(pullArmed(PULL_ARMED - 1)).toBe(false);
    expect(pullArmed(PULL_ARMED)).toBe(true);
    expect(arrowProgress(0)).toBe(0);
    expect(arrowProgress(PULL_ARMED / 2)).toBe(0.5);
    expect(arrowProgress(PULL_MAX)).toBe(1);
    expect(arrowProgress(-10)).toBe(0);
  });
});

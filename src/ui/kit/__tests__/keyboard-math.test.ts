import { composerSpace, eventKeyboardHeight, footerPadding, keyboardCoversPanel, keyboardLift, mergedKeyboard, pinnedOffset } from "../keyboardMath";

describe("footerPadding (a bottom bar riding on the keyboard)", () => {
  it("keyboard down: the bar clears the home indicator", () => {
    expect(footerPadding(0, 34, 0, 12)).toBe(46);
    expect(footerPadding(0, 0, 0, 12)).toBe(12);
  });

  it("keyboard up: the bar sits on the keyboard, the home indicator inset is inside the keyboard", () => {
    expect(footerPadding(336, 34, 0, 12)).toBe(348);
  });

  it("a container that already ends above the safe area only adds the rest", () => {
    expect(footerPadding(0, 34, 34, 12)).toBe(12);
    expect(footerPadding(336, 34, 34, 12)).toBe(314);
  });

  it("follows the keyboard continuously while it moves (interactive close)", () => {
    expect(footerPadding(20, 34, 0, 12)).toBe(46);
    expect(footerPadding(35, 34, 0, 12)).toBe(47);
  });
});

describe("keyboardLift (a screen ending above the keyboard)", () => {
  it("lifts by the part of the keyboard over the container's bottom", () => {
    expect(keyboardLift(0, 34)).toBe(0);
    expect(keyboardLift(336, 34)).toBe(302);
    expect(keyboardLift(336, 0)).toBe(336);
    expect(keyboardLift(10, 34)).toBe(0);
  });
});

describe("composerSpace (under the message box)", () => {
  it("keyboard down, no panel: nothing (the safe area pads the screen)", () => {
    expect(composerSpace(0, 0, 34)).toBe(0);
    expect(composerSpace(20, 0, 34)).toBe(0);
  });
  it("keyboard up: the keyboard over the safe area", () => {
    expect(composerSpace(336, 0, 34)).toBe(302);
  });
  it("the panel holds the keyboard's place while the keyboard goes", () => {
    expect(composerSpace(100, 302, 34)).toBe(302);
    expect(composerSpace(0, 302, 34)).toBe(302);
  });
});

describe("pinnedOffset (the newest message stays on the box)", () => {
  it("the space grows: the list scrolls by as much", () => {
    expect(pinnedOffset(2000, 600, 0, 100)).toBe(1500);
  });
  it("the space shrinks: the list scrolls back", () => {
    expect(pinnedOffset(2000, 500, 100, 0)).toBe(1400);
  });
  it("short content stays at the top", () => {
    expect(pinnedOffset(300, 600, 0, 100)).toBe(0);
  });
});

describe("keyboardCoversPanel", () => {
  it("waits until the keyboard has reached the panel", () => {
    expect(keyboardCoversPanel(200, 34, 302, false)).toBe(false);
    expect(keyboardCoversPanel(336, 34, 302, false)).toBe(true);
  });
  it("a keyboard smaller than the panel: once it settled", () => {
    expect(keyboardCoversPanel(70, 34, 302, true)).toBe(true);
  });
});

describe("the Android keyboard fallback (sheets in a Modal window)", () => {
  it("the event height (over the navigation bar) gets the bar back, so it counts from the screen bottom", () => {
    expect(eventKeyboardHeight(300, 48)).toBe(348);
    expect(eventKeyboardHeight(0, 48)).toBe(0);
  });

  it("before reanimated has seen the keyboard, the taller of the two", () => {
    expect(mergedKeyboard(0, 348, false)).toBe(348);
    expect(mergedKeyboard(120, 0, false)).toBe(120);
  });

  it("once reanimated sees this window, its own value alone (no lag on close)", () => {
    expect(mergedKeyboard(0, 348, true)).toBe(0);
    expect(mergedKeyboard(200, 348, true)).toBe(200);
  });

  it("the merged height never double counts the bottom inset", () => {
    expect(keyboardLift(mergedKeyboard(0, eventKeyboardHeight(300, 48), false), 48)).toBe(300);
  });
});

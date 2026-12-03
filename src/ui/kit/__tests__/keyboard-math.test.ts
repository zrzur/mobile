import { bottomInset, composerSpace, distanceBelow, eventKeyboardHeight, footerPadding, keyboardCoversPanel, keyboardLift, laidOutSpace, leftoverEnds, mergedKeyboard, pinnedOffset } from "../keyboardMath";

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

describe("iPad sheet cards (the card ends above the screen bottom)", () => {
  it("distanceBelow: the gap between the card's bottom and the window's", () => {
    expect(distanceBelow(100, 800, 1024)).toBe(124);
    expect(distanceBelow(0, 1024, 1024)).toBe(0);
    // under a pixel, or off screen while sliding in: none
    expect(distanceBelow(0, 1023.5, 1024)).toBe(0);
    expect(distanceBelow(900, 800, 1024)).toBe(0);
  });

  it("a card above the keyboard's reach is not lifted; one partly covered lifts by the covered part", () => {
    expect(keyboardLift(300, bottomInset(0, 360))).toBe(0);
    expect(keyboardLift(400, bottomInset(0, 124))).toBe(276);
    expect(keyboardLift(0, bottomInset(0, 124))).toBe(0);
  });

  it("phones (nothing measured): exactly the safe-area inset as before", () => {
    expect(bottomInset(34, 0)).toBe(34);
    expect(keyboardLift(336, bottomInset(34, 0))).toBe(keyboardLift(336, 34));
    expect(footerPadding(336, 34, bottomInset(34, 0), 12)).toBe(footerPadding(336, 34, 34, 12));
  });

  it("a measured gap that includes the safe-area padding is not counted twice", () => {
    expect(bottomInset(20, 20)).toBe(20);
    expect(keyboardLift(400, bottomInset(20, 20))).toBe(380);
  });

  it("a footer at the bottom of a card sits on the keyboard, and needs no home-indicator room when down", () => {
    expect(footerPadding(400, 20, bottomInset(0, 124), 12)).toBe(288);
    expect(footerPadding(0, 20, bottomInset(0, 124), 12)).toBe(12);
  });
});

describe("chat keyboard space by transform (Android)", () => {
  it("follows the space frame by frame while it grows (the keyboard or the panel coming)", () => {
    expect(laidOutSpace(0, 0, 120, 120, false, false)).toBe(120);
    expect(laidOutSpace(120, 120, 300, 300, false, false)).toBe(300);
  });

  it("drops to where it is going at once when it starts to shrink, and stays there while the rest comes down", () => {
    // closing starts: live not moved yet, target 0
    expect(laidOutSpace(300, 300, 300, 0, false, false)).toBe(0);
    // the keyboard comes down: the layout stays at 0, the lift takes the rest
    expect(laidOutSpace(0, 300, 290, 0, false, false)).toBe(0);
    expect(laidOutSpace(0, 290, 150, 0, false, false)).toBe(0);
  });

  it("never lays out more than is live (the lift is never negative: no gap under the header)", () => {
    expect(laidOutSpace(300, 300, 200, 250, false, false)).toBe(200);
  });

  it("grows by the frame's step if the move turns round, and catches up at rest", () => {
    // closing had dropped it to 0 with live at 150; the keyboard comes back: +10
    expect(laidOutSpace(0, 150, 160, 160, false, false)).toBe(10);
    // settled open: the whole space
    expect(laidOutSpace(10, 300, 300, 300, true, false)).toBe(300);
  });

  it("follows the live space frame by frame when asked (iOS, a dragging finger)", () => {
    expect(laidOutSpace(300, 300, 137, 0, false, true)).toBe(137);
  });

});

describe("leftoverEnds (a keyboard height left over while the keyboard is down)", () => {
  it("stays set aside while the keyboard only says it went down", () => {
    expect(leftoverEnds({ h: 339, s: 2 }, { h: 339, s: 3 })).toBe(false);
    expect(leftoverEnds({ h: 339, s: 3 }, { h: 339, s: 4 })).toBe(false);
    expect(leftoverEnds({ h: 339, s: 4 }, { h: 339, s: 4 })).toBe(false);
  });
  it("counts again once the height moves or the keyboard comes up", () => {
    expect(leftoverEnds({ h: 339, s: 4 }, { h: 300, s: 4 })).toBe(true);
    expect(leftoverEnds({ h: 339, s: 4 }, { h: 339, s: 1 })).toBe(true);
    expect(leftoverEnds({ h: 339, s: 0 }, { h: 339, s: 2 })).toBe(true);
  });
});

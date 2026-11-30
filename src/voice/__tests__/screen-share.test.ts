import { dropCarried, resumeShare, takeCarried, tracksToStop } from "../carryShare";
import { chooseScreen, NO_SCREEN_FOCUS, nextScreenFocus, remoteShares } from "../screenFocus";

const track = (source: string, readyState = "live") => ({ source, mediaStreamTrack: { readyState }, stop: jest.fn() });

describe("shared screen focus", () => {
  it("lists only the others' shares", () => {
    expect(
      remoteShares([
        { id: "me", local: true, screen: true },
        { id: "a", local: false, screen: false },
        { id: "b", local: false, screen: true },
      ]),
    ).toEqual(["b"]);
  });

  it("shows a new share large and keeps it while another one starts", () => {
    const one = nextScreenFocus(NO_SCREEN_FOCUS, ["a"]);
    expect(one.focus).toBe("a");
    const two = nextScreenFocus(one, ["a", "b"]);
    expect(two.focus).toBe("a");
    // nothing changed: the same state, no re-render
    expect(nextScreenFocus(two, ["a", "b"])).toBe(two);
  });

  it("forgets the focus when the share ends, and a share seen before does not take over", () => {
    const both = nextScreenFocus(nextScreenFocus(NO_SCREEN_FOCUS, ["a"]), ["a", "b"]);
    const aStopped = nextScreenFocus(both, ["b"]);
    expect(aStopped.focus).toBeUndefined();
    // a shares again later: a new share, it takes the stage
    expect(nextScreenFocus(aStopped, ["b", "a"]).focus).toBe("a");
  });

  it("shows the share tapped in the strip", () => {
    const state = nextScreenFocus(NO_SCREEN_FOCUS, ["a", "b"]);
    expect(chooseScreen(state, "b", ["a", "b"]).focus).toBe("b");
    // not sharing: nothing changes
    expect(chooseScreen(state, "c", ["a", "b"])).toBe(state);
  });
});

describe("carrying a shared screen across a rejoin", () => {
  it("keeps a live shared screen and its sound, and the camera state", () => {
    const screen = track("screen_share");
    const sound = track("screen_share_audio");
    const mic = track("microphone");
    const carried = takeCarried([screen, sound, mic, undefined], true);
    expect(carried).toEqual({ share: [screen, sound], camera: true });
    expect(tracksToStop([screen, sound, mic, undefined], carried)).toEqual([mic]);
  });

  it("brings nothing back when nothing was on, and never a screen that already ended", () => {
    expect(takeCarried([track("microphone")], false)).toBeUndefined();
    expect(takeCarried([track("screen_share", "ended")], false)).toBeUndefined();
    // the sound of a screen without its picture is not kept
    expect(takeCarried([track("screen_share_audio")], true)).toEqual({ share: [], camera: true });
  });

  it("publishes the picture first, then its sound", async () => {
    const screen = track("screen_share");
    const sound = track("screen_share_audio");
    const publish = jest.fn(async () => undefined);
    await expect(resumeShare({ share: [sound, screen], camera: false }, publish)).resolves.toBe(true);
    expect(publish.mock.calls).toEqual([[screen], [sound]]);
  });

  it("lets a screen go that ended meanwhile", async () => {
    const screen = track("screen_share");
    const sound = track("screen_share_audio");
    screen.mediaStreamTrack.readyState = "ended";
    const publish = jest.fn(async () => undefined);
    await expect(resumeShare({ share: [screen, sound], camera: false }, publish)).resolves.toBe(false);
    expect(publish).not.toHaveBeenCalled();
    expect(sound.stop).toHaveBeenCalled();
  });

  it("stops what it kept when dropped", () => {
    const screen = track("screen_share");
    dropCarried({ share: [screen], camera: false });
    dropCarried(undefined);
    expect(screen.stop).toHaveBeenCalledTimes(1);
  });
});

// eslint-disable-next-line import/first
import { levelPercent, meterDb, takeLevels } from "../micTest";

describe("microphone test", () => {
  it("reads the recorder's metering as -100 to 0 dB", () => {
    expect(meterDb(undefined)).toBe(-100);
    expect(meterDb(-160)).toBe(-100);
    expect(meterDb(-42.4)).toBe(-42.4);
    expect(meterDb(3)).toBe(0);
  });

  it("fills the level bar from -60 dB", () => {
    expect(levelPercent(-80)).toBe(0);
    expect(levelPercent(-30)).toBe(50);
    expect(levelPercent(0)).toBe(100);
  });

  it("takes the quietest tenth as the background and the loudest as the voice", () => {
    const levels = Array.from({ length: 50 }, (_, i) => -100 + i * 2);
    expect(takeLevels(levels)).toEqual({ noise: -90, voice: -10 });
    expect(takeLevels([])).toEqual({ noise: -100, voice: -100 });
  });
});

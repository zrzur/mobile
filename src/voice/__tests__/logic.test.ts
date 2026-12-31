import {
  allowedVoiceUrl,
  appleCallAudio,
  callDuration,
  canRetryRejoin,
  canSendVideo,
  canSpeak,
  captureOptions,
  controlsRoom,
  deafenLabel,
  defaultRoute,
  gridColumns,
  livekitHealthUrl,
  micLabel,
  microphoneOpen,
  moderationRights,
  occupancy,
  outputRoutes,
  playbackVolume,
  keepsTrying,
  lostConnection,
  rejoinDelay,
  voiceBitrate,
  roomInfoOf,
  routeDevice,
  sameList,
  soundGain,
  soundUrl,
  SpeakingThrottle,
  mayActOn,
  keepsAppAwake,
  stageRoles,
  stepLimit,
  tileOrder,
  userLimitChange,
  voiceErrorKind,
  voiceErrorType,
} from "../logic";

describe("voice errors", () => {
  it("reads the type like the web", () => {
    expect(voiceErrorType({ type: "CannotJoinCall" })).toBe("CannotJoinCall");
    expect(voiceErrorType(JSON.stringify({ type: "VoiceRejoinRefused" }))).toBe("VoiceRejoinRefused");
    expect(voiceErrorType("429 Too Many Requests")).toBe("RateLimited");
    expect(voiceErrorType("boom")).toBe("NetworkError");
    expect(voiceErrorType({ code: 429 })).toBe("RateLimited");
    expect(voiceErrorType({ retry_after: 3 })).toBe("RateLimited");
    expect(voiceErrorType({ response: { data: { type: "MissingPermission" } } })).toBe("MissingPermission");
    expect(voiceErrorType({ name: "NotAllowedError" })).toBe("NotAllowedError");
    expect(voiceErrorType(null)).toBe("NetworkError");
  });

  it("maps every type to a message kind", () => {
    expect(voiceErrorKind({ type: "VoiceUnavailable" })).toBe("unavailable");
    expect(voiceErrorKind({ type: "CannotJoinCall" })).toBe("full");
    // a tournament's commentary room, or every live room of the instance (no level helps there)
    expect(voiceErrorKind({ type: "CommentaryRoomFull", max: 25 })).toBe("commentaryFull");
    expect(voiceErrorKind({ type: "CommentaryRoomFull", body: { type: "CommentaryRoomFull", instance: true } })).toBe("liveRoomsFull");
    expect(voiceErrorKind({ type: "CommentaryRoomFull", instance: true })).toBe("liveRoomsFull");
    expect(voiceErrorKind({ type: "NotFriends" })).toBe("notFriends");
    expect(voiceErrorKind({ type: "UnknownChannel" })).toBe("gone");
    expect(voiceErrorKind({ type: "NotAVoiceChannel" })).toBe("gone");
    expect(voiceErrorKind({ type: "AlreadyConnected" })).toBe("elsewhere");
    expect(voiceErrorKind({ name: "NotFoundError" })).toBe("noDevice");
    expect(voiceErrorKind(new Error("x"))).toBe("failed");
  });

  it("does not retry a server refusal", () => {
    expect(canRetryRejoin({ type: "AlreadyConnected" })).toBe(false);
    expect(canRetryRejoin(JSON.stringify({ type: "VoiceRejoinRefused" }))).toBe(false);
    expect(canRetryRejoin(new TypeError("offline"))).toBe(true);
  });
});

describe("rejoining after a drop (desktop: rejoin.rs)", () => {
  it("waits longer each time, then every 15 s, for ten minutes", () => {
    expect([0, 1, 2, 3, 4, 5, 40].map(rejoinDelay)).toEqual([1000, 2000, 4000, 8000, 15000, 15000, 15000]);
    expect(keepsTrying(1000, 1000 + 599_000)).toBe(true);
    expect(keepsTrying(1000, 1000 + 600_000)).toBe(false);
  });

  it("knows a lost connection from leaving, being removed or another device", () => {
    for (const reason of [undefined, 0, 3, 9, 14, 15]) expect(lostConnection(reason)).toBe(true);
    for (const reason of [1, 2, 4, 5, 10]) expect(lostConnection(reason)).toBe(false);
  });
});

describe("what the microphone sends at", () => {
  const levels = [
    { level: 1, voice_bitrate: 128_000 },
    { level: 2, voice_bitrate: 256_000 },
    { level: 3, voice_bitrate: 32_000 },
  ];
  it("is 64 kbps, or the server level's rate, never less", () => {
    expect(voiceBitrate(undefined, undefined, false)).toBe(64_000);
    expect(voiceBitrate(0, levels, false)).toBe(64_000);
    expect(voiceBitrate(2, levels, false)).toBe(256_000);
    expect(voiceBitrate(3, levels, false)).toBe(64_000);
    // the plans did not come in time
    expect(voiceBitrate(2, undefined, false)).toBe(64_000);
  });
  it("is at least 128 kbps in music mode, without voice processing", () => {
    expect(voiceBitrate(undefined, undefined, true)).toBe(128_000);
    expect(voiceBitrate(2, levels, true)).toBe(256_000);
    expect(captureOptions({ noiseSuppression: true, echoCancellation: true, autoGain: true, highQuality: true })).toEqual({ noiseSuppression: false, echoCancellation: false, autoGainControl: false });
  });
});

describe("voice nodes", () => {
  it("probes ws nodes over http", () => {
    expect(livekitHealthUrl("wss://voice.example")).toBe("https://voice.example");
    expect(livekitHealthUrl("ws://10.0.2.2:7880")).toBe("http://10.0.2.2:7880");
    expect(livekitHealthUrl("https://x")).toBe("https://x");
  });

  it("allows plain ws only for a local dev server", () => {
    expect(allowedVoiceUrl("wss://voice.zrzur.com")).toBe(true);
    expect(allowedVoiceUrl("ws://voice.zrzur.com")).toBe(false);
    expect(allowedVoiceUrl("ws://localhost:7880", true)).toBe(true);
    expect(allowedVoiceUrl("ws://evil.example", true)).toBe(false);
  });
});

describe("rooms", () => {
  it("is full at the limit, never without one", () => {
    expect(occupancy(3, 3).full).toBe(true);
    expect(occupancy(2, 3).full).toBe(false);
    expect(occupancy(9, undefined).full).toBe(false);
    expect(occupancy(9, 0).full).toBe(false);
  });

  it("reads room fields from the raw channel", () => {
    expect(roomInfoOf({ voice: { maker: true, temporary: "u1", locked: true } })).toEqual({ maker: true, temporaryFor: "u1", locked: true, hidden: false });
    expect(roomInfoOf(null)).toEqual({ maker: false, temporaryFor: undefined, locked: false, hidden: false });
  });

  it("gives room controls to the owner or a permission manager", () => {
    const info = roomInfoOf({ voice: { temporary: "me" } });
    expect(controlsRoom(info, "me", false)).toBe(true);
    expect(controlsRoom(info, "other", false)).toBe(false);
    expect(controlsRoom(info, "other", true)).toBe(true);
    expect(controlsRoom(roomInfoOf({}), "me", true)).toBe(false);
  });

  it("steps the size like the web stepper", () => {
    expect(stepLimit(0, 1)).toBe(2);
    expect(stepLimit(2, 1)).toBe(3);
    expect(stepLimit(99, 1)).toBe(99);
    expect(stepLimit(1, -1)).toBe(0);
    expect(stepLimit(0, -1)).toBe(0);
    expect(userLimitChange(0)).toEqual({ max_users: 0 });
    expect(userLimitChange(5)).toEqual({ max_users: 5 });
  });
});

describe("moderation", () => {
  const base = { actorId: "a", targetId: "t", ownerId: "o", actorRank: 1, targetRank: 5, targetPresent: true, muteMembers: true, deafenMembers: false, moveMembers: true };
  it("needs a higher rank and the target in the call", () => {
    expect(moderationRights(base)).toEqual({ mute: true, deafen: false, move: true, any: true });
    expect(moderationRights({ ...base, actorRank: 9 }).any).toBe(false);
    expect(moderationRights({ ...base, targetPresent: false }).any).toBe(false);
    expect(moderationRights({ ...base, targetId: "a" }).any).toBe(false);
  });
  it("the owner can act on anyone, nobody on the owner", () => {
    expect(moderationRights({ ...base, actorId: "o", actorRank: 99 }).mute).toBe(true);
    expect(moderationRights({ ...base, targetId: "o" }).mute).toBe(false);
  });
});

describe("stage", () => {
  it("splits speakers, hands and audience", () => {
    const roles = stageRoles({ speakers: ["s", "gone"], hands: ["h", "s"] }, ["s", "h", "l"], "me");
    expect(roles.speakers).toEqual(["s"]);
    expect(roles.hands).toEqual(["h"]);
    expect(roles.audience.sort()).toEqual(["l", "me"]);
    expect(roles.mine).toBe("audience");
    expect(stageRoles({ speakers: ["me"], hands: [] }, [], "me").mine).toBe("speaker");
    expect(stageRoles({ speakers: [], hands: ["me"] }, [], "me").mine).toBe("hand");
  });

  it("offers a button only for someone the server lets you act on", () => {
    const rank = (id: string) => ({ mod: 2, helper: 5, admin: 1 })[id];
    expect(mayActOn("owner", "mod", "mod", rank)).toBe(true);
    expect(mayActOn(undefined, "mod", "admin", rank)).toBe(true);
    expect(mayActOn("owner", "owner", "admin", rank)).toBe(true);
    expect(mayActOn("owner", "mod", "owner", rank)).toBe(false);
    expect(mayActOn("owner", "mod", "helper", rank)).toBe(true);
    expect(mayActOn("owner", "mod", "admin", rank)).toBe(false);
    expect(mayActOn("owner", "mod", "mod2", (id) => (id === "mod2" ? 2 : rank(id)))).toBe(false);
    expect(mayActOn("owner", "mod", "new", rank)).toBe(true);
  });
});

describe("controls", () => {
  it("labels the microphone", () => {
    expect(micLabel({ serverMuted: true, canSpeak: false, unmuted: false })).toBe("serverMuted");
    expect(micLabel({ serverMuted: false, canSpeak: false, unmuted: false })).toBe("missing");
    expect(micLabel({ serverMuted: false, canSpeak: true, unmuted: true })).toBe("mute");
    expect(micLabel({ serverMuted: false, canSpeak: true, unmuted: false })).toBe("unmute");
  });
  it("labels deafen", () => {
    expect(deafenLabel({ serverDeafened: true, canListen: false, deafened: false })).toBe("serverDeafened");
    expect(deafenLabel({ serverDeafened: false, canListen: false, deafened: false })).toBe("missing");
    expect(deafenLabel({ serverDeafened: false, canListen: true, deafened: true })).toBe("undeafen");
    expect(deafenLabel({ serverDeafened: false, canListen: true, deafened: false })).toBe("deafen");
  });
  it("opens the microphone only when chosen, heard and allowed", () => {
    expect(microphoneOpen({ micOn: true, deafen: false, canSpeak: true })).toBe(true);
    expect(microphoneOpen({ micOn: true, deafen: true, canSpeak: true })).toBe(false);
    expect(microphoneOpen({ micOn: true, deafen: false, canSpeak: false })).toBe(false);
    expect(microphoneOpen({ micOn: false, deafen: false, canSpeak: true })).toBe(false);
    // push to talk: only while the button is held, whatever the saved choice
    expect(microphoneOpen({ micOn: true, deafen: false, canSpeak: true, pushToTalk: true })).toBe(false);
    expect(microphoneOpen({ micOn: true, deafen: false, canSpeak: true, pushToTalk: true, held: true })).toBe(true);
  });
  it("lets only stage speakers talk on a stage", () => {
    expect(canSpeak({ speakPermission: true, serverMuted: false, stage: false, stageSpeaker: false })).toBe(true);
    expect(canSpeak({ speakPermission: true, serverMuted: false, stage: true, stageSpeaker: false })).toBe(false);
    expect(canSpeak({ speakPermission: true, serverMuted: false, stage: true, stageSpeaker: true })).toBe(true);
    expect(canSpeak({ speakPermission: true, serverMuted: true, stage: false, stageSpeaker: false })).toBe(false);
    expect(canSpeak({ speakPermission: false, serverMuted: false, stage: false, stageSpeaker: false })).toBe(false);
  });
});

describe("audio", () => {
  it("maps the voice settings to capture options", () => {
    expect(captureOptions({ noiseSuppression: false, echoCancellation: true, autoGain: false })).toEqual({ noiseSuppression: false, echoCancellation: true, autoGainControl: false });
  });
  it("plays nothing while deafened and clamps the volume", () => {
    expect(playbackVolume(0.5, true)).toBe(0);
    expect(playbackVolume(0.5, false)).toBe(0.5);
    // over 100 % is really louder, up to 300 %
    expect(playbackVolume(3, false)).toBe(3);
    expect(playbackVolume(9, false)).toBe(3);
    expect(playbackVolume(Number.NaN, false)).toBe(1);
  });
  it("builds sound urls and gains like the web", () => {
    expect(soundUrl("https://cdn.example/", "s1")).toBe("https://cdn.example/sounds/s1/original");
    expect(soundGain(50, 0.5)).toBe(0.25);
    expect(soundGain(200, 2)).toBe(1);
    expect(soundGain(-5, 1)).toBe(0);
  });
  it("offers real Android routes and the iOS set", () => {
    expect(outputRoutes("android", ["earpiece", "speaker", "bluetooth"])).toEqual(["speaker", "earpiece", "bluetooth"]);
    expect(outputRoutes("android", [])).toEqual(["speaker"]);
    expect(outputRoutes("ios", ["default", "force_speaker"])).toEqual(["speaker", "earpiece", "bluetooth"]);
  });
  it("selects the platform's device ids", () => {
    expect(routeDevice("android", "headset")).toBe("headset");
    expect(routeDevice("ios", "speaker")).toBe("force_speaker");
    expect(routeDevice("ios", "earpiece")).toBe("default");
    expect(routeDevice("ios", "bluetooth")).toBe("picker");
    expect(defaultRoute(true)).toBe("earpiece");
    expect(defaultRoute(false)).toBe("speaker");
  });
});

describe("SpeakingThrottle", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("emits at most once per interval and only on change", () => {
    let now = 1000;
    const seen: string[][] = [];
    const throttle = new SpeakingThrottle((ids) => seen.push(ids), 250, () => now);
    throttle.push(["b", "a"]);
    expect(seen).toEqual([["a", "b"]]);
    throttle.push(["a", "b"]); // same set: nothing
    throttle.push(["a"]);
    throttle.push(["c"]);
    throttle.push(["a", "c"]);
    expect(seen).toHaveLength(1);
    now += 250;
    jest.advanceTimersByTime(250);
    expect(seen).toEqual([["a", "b"], ["a", "c"]]);
    // a burst that ends where it started emits nothing
    throttle.push(["x"]);
    throttle.push(["a", "c"]);
    now += 250;
    jest.advanceTimersByTime(250);
    expect(seen).toHaveLength(2);
    throttle.clear();
  });
});

describe("layout", () => {
  it("chooses columns by count and width", () => {
    expect(gridColumns(1, 375)).toBe(1);
    expect(gridColumns(2, 375)).toBe(2);
    expect(gridColumns(5, 375)).toBe(2);
    expect(gridColumns(5, 430)).toBe(3);
    expect(gridColumns(9, 800)).toBe(3);
    expect(gridColumns(12, 800)).toBe(4);
  });
  it("puts you first", () => {
    expect(tileOrder(["a", "me", "b"], "me")).toEqual(["me", "a", "b"]);
    expect(tileOrder(["a", "b"], "me")).toEqual(["a", "b"]);
  });
  it("formats the call time", () => {
    expect(callDuration(65_000)).toBe("01:05");
    expect(callDuration(3_725_000)).toBe("1:02:05");
    expect(callDuration(-5)).toBe("00:00");
  });
  it("compares lists", () => {
    expect(sameList(["a"], ["a"])).toBe(true);
    expect(sameList(["a"], ["b"])).toBe(false);
  });
});

describe("sending video", () => {
  const base = { videoPermission: true, videoOn: true, serverMuted: false, stage: false, stageSpeaker: false };
  it("needs the permission, video on and no server mute", () => {
    expect(canSendVideo(base)).toBe(true);
    expect(canSendVideo({ ...base, videoPermission: false })).toBe(false);
    expect(canSendVideo({ ...base, serverMuted: true })).toBe(false);
  });
  it("is for speakers only on a stage", () => {
    expect(canSendVideo({ ...base, stage: true })).toBe(false);
    expect(canSendVideo({ ...base, stage: true, stageSpeaker: true })).toBe(true);
  });
  it("names a refused track a permission, not a broken connection", () => {
    expect(voiceErrorKind(new Error("insufficient permissions to publish"))).toBe("permission");
  });
});

describe("background", () => {
  it("keeps the app awake only while a call is on or coming back", () => {
    expect(keepsAppAwake("connecting")).toBe(true);
    expect(keepsAppAwake("connected")).toBe(true);
    expect(keepsAppAwake("reconnecting")).toBe(true);
    expect(keepsAppAwake("idle")).toBe(false);
    expect(keepsAppAwake("disconnected")).toBe(false);
  });
});

describe("appleCallAudio", () => {
  it("keeps the call mixable, so another app's sound never cuts it off", () => {
    for (const route of ["speaker", "earpiece", "bluetooth", "headset"] as const) {
      const config = appleCallAudio(route);
      expect(config.audioCategory).toBe("playAndRecord");
      expect(config.audioCategoryOptions).toContain("mixWithOthers");
      expect(config.audioCategoryOptions).toContain("allowBluetooth");
    }
  });

  it("starts at the ear only for an earpiece call", () => {
    expect(appleCallAudio("earpiece")).toMatchObject({ audioMode: "voiceChat" });
    expect(appleCallAudio("earpiece").audioCategoryOptions).not.toContain("defaultToSpeaker");
    expect(appleCallAudio("speaker")).toMatchObject({ audioMode: "videoChat" });
    expect(appleCallAudio("speaker").audioCategoryOptions).toContain("defaultToSpeaker");
  });
});

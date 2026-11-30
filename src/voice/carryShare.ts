/**
 * A rejoin after a network drop (call.ts `join` with `previousSession`)
 * opens a new room and closes the old one, and the old one stopped every
 * track it published: a shared screen ended at every blip, and the camera
 * came back off (web: rtc/carryShare.ts). Here the old room is closed
 * without stopping the shared screen's tracks (react-native-webrtc cannot
 * clone a track, so the same capture is kept: no new system prompt), and
 * the new room shares them again; the camera is simply turned on again.
 */

/** The parts of a LiveKit local track this needs */
export type CarryTrack = {
  source: string;
  mediaStreamTrack?: { readyState?: string } | null;
  stop: () => void;
};

/** What a rejoin brings back into the new room */
export type Carried<T extends CarryTrack = CarryTrack> = {
  /** The shared screen's tracks (video, and its sound where there is one) */
  share: T[];
  /** The camera was on */
  camera: boolean;
};

const SHARE_SOURCES = new Set(["screen_share", "screen_share_audio"]);

export const liveTrack = (track: CarryTrack | undefined) => !!track && track.mediaStreamTrack?.readyState !== "ended";

/**
 * Before the old room closes: the screen it shares (only while its picture
 * is still live) and whether the camera was on. Undefined when there is
 * nothing to bring back.
 */
export function takeCarried<T extends CarryTrack>(tracks: readonly (T | undefined)[], cameraOn: boolean): Carried<T> | undefined {
  const share = tracks.filter((track): track is T => !!track && SHARE_SOURCES.has(track.source) && liveTrack(track));
  // a screen's sound alone, without its picture, is not brought back
  const hasPicture = share.some((track) => track.source === "screen_share");
  const kept = hasPicture ? share : [];
  if (!kept.length && !cameraOn) return;
  return { share: kept, camera: cameraOn };
}

/** The tracks the old room's close should stop itself: all but the carried ones */
export function tracksToStop<T extends CarryTrack>(tracks: readonly (T | undefined)[], carried: Carried<T> | undefined): T[] {
  const keep = new Set<T>(carried?.share ?? []);
  return tracks.filter((track): track is T => !!track && !keep.has(track));
}

/** Let the kept screen go (the call ended, or the rejoin gave up) */
export function dropCarried(carried: Carried | undefined) {
  for (const track of carried?.share ?? []) {
    try {
      track.stop();
    } catch {
      // already ended
    }
  }
}

/**
 * In the new room: publish the kept screen again, the picture first.
 * Nothing when it ended meanwhile (stopped from the system's own control).
 * Returns whether the screen is shared again.
 */
export async function resumeShare<T extends CarryTrack>(carried: Carried<T>, publish: (track: T) => Promise<unknown>): Promise<boolean> {
  const picture = carried.share.find((track) => track.source === "screen_share");
  if (!picture || !liveTrack(picture)) {
    dropCarried(carried);
    return false;
  }
  await publish(picture);
  for (const track of carried.share) {
    if (track === picture) continue;
    if (liveTrack(track)) await publish(track);
    else track.stop();
  }
  return true;
}

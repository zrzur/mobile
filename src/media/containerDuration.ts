/**
 * The length of a voice note read from its own bytes, for the files the
 * phone's player cannot measure. Browsers record voice notes as WebM
 * (Chrome, the desktop app) or Ogg (Firefox), and a recording made live has
 * no length written in it: Android's player then reports none and the note
 * showed 0:00 until it was played. Voice notes are small (a minute of Opus
 * is about 250 KB), so the file is read once and its last timestamp taken.
 */

/** Files larger than this are not read for their length */
export const MAX_READ_BYTES = 6 * 1024 * 1024;

const EBML = {
  segment: 0x18538067,
  info: 0x1549a966,
  timecodeScale: 0x2ad7b1,
  duration: 0x4489,
  cluster: 0x1f43b675,
  clusterTimecode: 0xe7,
  simpleBlock: 0xa3,
  blockGroup: 0xa0,
  block: 0xa1,
  tracks: 0x1654ae6b,
};
/** Elements whose children are read (the rest is skipped by its size) */
const MASTERS = new Set([EBML.segment, EBML.info, EBML.cluster, EBML.blockGroup]);

/** An EBML variable-length number at `at`: its value (marker kept for ids), length, and whether it is "unknown" */
function vint(bytes: Uint8Array, at: number, keepMarker: boolean): { value: number; length: number; unknown: boolean } | null {
  const first = bytes[at];
  if (first === undefined || first === 0) return null;
  let length = 1;
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++;
  if (length > 8 || at + length > bytes.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  let allOnes = (first & (0xff >> length)) === 0xff >> length;
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[at + i];
    if (bytes[at + i] !== 0xff) allOnes = false;
  }
  return { value, length, unknown: !keepMarker && allOnes };
}

function readUint(bytes: Uint8Array, at: number, size: number): number {
  let value = 0;
  for (let i = 0; i < size; i++) value = value * 256 + bytes[at + i];
  return value;
}

function readFloat(bytes: Uint8Array, at: number, size: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset + at, size);
  return size === 4 ? view.getFloat32(0) : size === 8 ? view.getFloat64(0) : NaN;
}

/** Seconds of a WebM/Matroska file: its written Duration, or the last block's time */
export function webmSeconds(bytes: Uint8Array): number | null {
  let scale = 1_000_000; // ns per tick (the default: a millisecond)
  let written: number | null = null;
  let cluster = 0;
  let last = -1;
  let at = 0;
  while (at < bytes.length) {
    const id = vint(bytes, at, true);
    if (!id) break;
    const size = vint(bytes, at + id.length, false);
    if (!size) break;
    const body = at + id.length + size.length;
    if (MASTERS.has(id.value) || size.unknown) {
      // read inside (a live recording leaves the Segment's and Clusters' sizes unknown)
      at = body;
      continue;
    }
    if (body + size.value > bytes.length) {
      // a block cut by the end of what was read still has its time at the front
      if (id.value !== EBML.simpleBlock && id.value !== EBML.block) break;
    }
    switch (id.value) {
      case EBML.timecodeScale:
        scale = readUint(bytes, body, size.value) || scale;
        break;
      case EBML.duration:
        written = readFloat(bytes, body, size.value);
        break;
      case EBML.clusterTimecode:
        cluster = readUint(bytes, body, size.value);
        break;
      case EBML.simpleBlock:
      case EBML.block: {
        const track = vint(bytes, body, false);
        if (track && body + track.length + 2 <= bytes.length) {
          const view = new DataView(bytes.buffer, bytes.byteOffset + body + track.length, 2);
          last = Math.max(last, cluster + view.getInt16(0));
        }
        break;
      }
    }
    at = body + size.value;
  }
  if (written && Number.isFinite(written) && written > 0) return (written * scale) / 1e9;
  // the last block starts at `last`; an Opus frame lasts 20 ms
  return last >= 0 ? (last * scale) / 1e9 + 0.02 : null;
}

/** Seconds of an Ogg Opus file: the last page's granule position at 48 kHz, less the pre-skip */
export function oggSeconds(bytes: Uint8Array): number | null {
  const isPage = (i: number) => bytes[i] === 0x4f && bytes[i + 1] === 0x67 && bytes[i + 2] === 0x67 && bytes[i + 3] === 0x53;
  let preSkip = 0;
  for (let i = 0; i + 19 < bytes.length && i < 512; i++) {
    // "OpusHead": version, channels, then the pre-skip (little endian)
    if (bytes[i] === 0x4f && bytes[i + 1] === 0x70 && bytes[i + 2] === 0x75 && bytes[i + 3] === 0x73 && bytes[i + 4] === 0x48) {
      preSkip = bytes[i + 10] | (bytes[i + 11] << 8);
      break;
    }
  }
  for (let i = bytes.length - 27; i >= 0; i--) {
    if (!isPage(i)) continue;
    const view = new DataView(bytes.buffer, bytes.byteOffset + i + 6, 8);
    const low = view.getUint32(0, true);
    const high = view.getUint32(4, true);
    if (high === 0xffffffff && low === 0xffffffff) continue; // a page with no position
    const granule = high * 2 ** 32 + low;
    const seconds = (granule - preSkip) / 48_000;
    return seconds > 0 ? seconds : null;
  }
  return null;
}

/**
 * Seconds of an MP4. The media server turns a browser's WebM recording into a
 * fragmented MP4 whose header says ~0 s: the real length is the last
 * fragment's start (tfdt) plus its samples' durations (trun), in the audio
 * track's timescale (mdhd). A plain MP4 keeps it in mdhd/mvhd.
 */
export function mp4Seconds(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = (at: number) => String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);
  const u64 = (at: number) => view.getUint32(at) * 2 ** 32 + view.getUint32(at + 4);
  const CONTAINERS = new Set(["moov", "trak", "mdia", "moof", "traf", "mvex"]);
  let timescale = 0;
  let headerSeconds = 0;
  let trexDuration = 0;
  let end = 0;
  let fragmented = false;

  function walk(from: number, to: number, traf?: { base: number; defaultDuration: number }) {
    let at = from;
    while (at + 8 <= to) {
      let size = view.getUint32(at);
      let header = 8;
      if (size === 1) {
        if (at + 16 > to) return;
        size = u64(at + 8);
        header = 16;
      } else if (size === 0) size = to - at;
      if (size < header || at + size > to) return;
      const box = type(at);
      const body = at + header;
      const version = bytes[body];
      if (box === "mdhd") {
        timescale = version === 1 ? view.getUint32(body + 20) : view.getUint32(body + 12);
        const duration = version === 1 ? u64(body + 24) : view.getUint32(body + 16);
        if (timescale) headerSeconds = Math.max(headerSeconds, duration / timescale);
      } else if (box === "mvhd") {
        const scale = version === 1 ? view.getUint32(body + 20) : view.getUint32(body + 12);
        const duration = version === 1 ? u64(body + 24) : view.getUint32(body + 16);
        if (scale) headerSeconds = Math.max(headerSeconds, duration / scale);
      } else if (box === "trex") {
        trexDuration = view.getUint32(body + 12);
      } else if (box === "traf") {
        fragmented = true;
        walk(body, at + size, { base: 0, defaultDuration: trexDuration });
      } else if (box === "tfhd" && traf) {
        const flags = view.getUint32(body) & 0xffffff;
        let field = body + 8; // version/flags, track id
        if (flags & 0x01) field += 8; // base data offset
        if (flags & 0x02) field += 4; // sample description index
        if (flags & 0x08) traf.defaultDuration = view.getUint32(field);
      } else if (box === "tfdt" && traf) {
        traf.base = version === 1 ? u64(body + 4) : view.getUint32(body + 4);
      } else if (box === "trun" && traf) {
        const flags = view.getUint32(body) & 0xffffff;
        const count = view.getUint32(body + 4);
        let field = body + 8;
        if (flags & 0x01) field += 4; // data offset
        if (flags & 0x04) field += 4; // first sample flags
        const each = [0x100, 0x200, 0x400, 0x800].filter((bit) => flags & bit).length * 4;
        let total = 0;
        for (let i = 0; i < count; i++) {
          if (flags & 0x100) {
            if (field + 4 > at + size) break;
            total += view.getUint32(field);
          } else total += traf.defaultDuration;
          field += each;
        }
        end = Math.max(end, traf.base + total);
      } else if (CONTAINERS.has(box)) {
        walk(body, at + size, traf);
      }
      at += size;
    }
  }

  walk(0, bytes.length);
  if (fragmented && timescale && end > 0) return Math.max(end / timescale, headerSeconds);
  return headerSeconds > 0 ? headerSeconds : null;
}

/** The length from the bytes, whichever container it is */
export function containerSeconds(bytes: Uint8Array): number | null {
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return mp4Seconds(bytes);
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return webmSeconds(bytes);
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return oggSeconds(bytes);
  return null;
}

/** Download a voice note (when small) and read its length; null when it can't be told */
export async function fetchContainerSeconds(uri: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  try {
    const response = await fetcher(uri);
    if (!response.ok) return null;
    const size = Number(response.headers.get("content-length") ?? 0);
    if (size > MAX_READ_BYTES) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_READ_BYTES) return null;
    const seconds = containerSeconds(bytes);
    return seconds && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
}

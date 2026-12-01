import { containerSeconds, fetchContainerSeconds, mp4Seconds, oggSeconds, webmSeconds } from "../containerDuration";

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u64 = (n: number) => [...u32(Math.floor(n / 2 ** 32)), ...u32(n >>> 0)];
const box = (type: string, ...body: number[][]) => {
  const flat = body.flat();
  return [...u32(8 + flat.length), ...[...type].map((c) => c.charCodeAt(0)), ...flat];
};

/** A fragmented MP4 like the media server makes from a browser recording: header ~0 s, two fragments */
function fragmentedMp4() {
  const mdhd = box("mdhd", [0, 0, 0, 0], u32(0), u32(0), u32(48_000), u32(277), [0, 0, 0, 0]);
  const moov = box("moov", box("mvhd", [0, 0, 0, 0], u32(0), u32(0), u32(1000), u32(0)), box("trak", box("mdia", mdhd)));
  const fragment = (base: number, samples: number) =>
    box(
      "moof",
      box(
        "traf",
        box("tfhd", [0, 0x02, 0, 0x20], u32(1), u32(0x02000000)),
        box("tfdt", [1, 0, 0, 0], u64(base)),
        // flags 0x301: data offset, then a duration and a size for each sample
        box("trun", [0, 0, 0x03, 0x01], u32(samples), u32(0), ...Array.from({ length: samples }, () => [...u32(960), ...u32(100)])),
      ),
    );
  return new Uint8Array([...box("ftyp", [..."isom"].map((c) => c.charCodeAt(0))), ...moov, ...fragment(0, 50), ...fragment(48_000, 25)]);
}

describe("voice note length from the file", () => {
  it("reads a fragmented MP4 by its last fragment, not its ~0 s header", () => {
    const bytes = fragmentedMp4();
    expect(mp4Seconds(bytes)).toBeCloseTo(1.5, 3); // 48 000 + 25 × 960 = 72 000 at 48 kHz
    expect(containerSeconds(bytes)).toBeCloseTo(1.5, 3);
  });

  it("reads an Ogg Opus file by its last page, less the pre-skip", () => {
    const head = [..."OpusHead"].map((c) => c.charCodeAt(0));
    const page = (granule: number, payload: number[]) => [0x4f, 0x67, 0x67, 0x53, 0, 0, ...u64(granule).reverse(), ...Array(13).fill(0), ...payload];
    const bytes = new Uint8Array([...page(0, [...head, 1, 1, 0x38, 0x01, 0, 0, 0, 0]), ...page(96_312, [1, 2, 3])]);
    expect(oggSeconds(bytes)).toBeCloseTo((96_312 - 312) / 48_000, 3);
    expect(containerSeconds(bytes)).toBeCloseTo(2, 3);
  });

  it("reads a live WebM (unknown sizes) by its last block's time", () => {
    const unknown = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
    const block = (time: number) => [0xa3, 0x84, 0x81, (time >> 8) & 255, time & 255, 0];
    const bytes = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x80, // EBML header, empty
      0x18, 0x53, 0x80, 0x67, ...unknown, // Segment, size unknown
      0x1f, 0x43, 0xb6, 0x75, ...unknown, // Cluster
      0xe7, 0x82, 0x0b, 0xb8, // timecode 3000 ms
      ...block(0), ...block(980),
    ]);
    expect(webmSeconds(bytes)).toBeCloseTo(4, 2);
  });

  it("gives nothing for other files or a failed download", async () => {
    expect(containerSeconds(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
    const failed = (async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await fetchContainerSeconds("https://cdn.test/a", failed)).toBeNull();
  });
});

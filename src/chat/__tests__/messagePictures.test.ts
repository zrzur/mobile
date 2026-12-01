import { createArrivals, isPictureReady, markPictureReady, messagePictureUrl, pictureUrlsOf, readyPictures, resetPictures } from "../messagePictures";

const file = (id: string, type: string, extra: { animated?: boolean; filename?: string } = {}) => ({
  id,
  filename: extra.filename,
  metadata: { type, animated: extra.animated },
  createFileURL: () => `https://cdn/attachments/${id}`,
});

beforeEach(() => resetPictures());

describe("messagePictureUrl", () => {
  it("keeps the preview address for a still picture", () => {
    expect(messagePictureUrl(file("a", "Image", { filename: "a.png" }))).toBe("https://cdn/attachments/a");
  });
  it("fetches an animated picture from its final address", () => {
    expect(messagePictureUrl(file("g", "Image", { animated: true, filename: "board move.gif" }))).toBe("https://cdn/attachments/g/board%20move.gif");
  });
  it("has no address without a file address", () => {
    expect(messagePictureUrl({ metadata: { type: "Image" }, createFileURL: () => undefined })).toBeUndefined();
  });
});

describe("pictureUrlsOf", () => {
  it("collects attachments and every embed picture once, icons left out", () => {
    const urls = pictureUrlsOf({
      attachments: [file("a", "Image"), file("v", "Video"), file("f", "File")],
      embeds: [
        { type: "Text", media: file("m", "Image"), thumbnail: file("t", "Image"), proxiedImageURL: "https://proxy/i", proxiedThumbnailURL: "https://proxy/th" },
        { type: "Image", proxiedURL: "https://proxy/img" },
        { type: "Website", image: { proxiedURL: "https://proxy/site" } },
        { type: "Website" },
        { type: "Image", proxiedURL: "https://proxy/img" },
      ],
    });
    expect(urls).toEqual([
      "https://cdn/attachments/a",
      "https://cdn/attachments/m",
      "https://cdn/attachments/t",
      "https://proxy/i",
      "https://proxy/th",
      "https://proxy/img",
      "https://proxy/site",
    ]);
  });
  it("is empty for a message without pictures", () => {
    expect(pictureUrlsOf({})).toEqual([]);
    expect(pictureUrlsOf({ attachments: [file("x", "Video")], embeds: [{ type: "Video" }] })).toEqual([]);
  });
});

describe("readyPictures", () => {
  it("waits for the pictures and remembers them as ready", async () => {
    const load = jest.fn(async () => true);
    await readyPictures(["u1", "u2"], 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
    expect(isPictureReady("u1")).toBe(true);
    // a second ask fetches nothing
    await readyPictures(["u1"], 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("shares one fetch between two asks", async () => {
    const load = jest.fn(() => new Promise((resolve) => setTimeout(() => resolve(true), 5)));
    await Promise.all([readyPictures(["u"], 1000, load), readyPictures(["u"], 1000, load)]);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("never fails, and a failed picture is not ready", async () => {
    await expect(readyPictures(["bad"], 1000, async () => Promise.reject(new Error("no")))).resolves.toBeUndefined();
    expect(isPictureReady("bad")).toBe(false);
    await readyPictures(["missing"], 1000, async () => false);
    expect(isPictureReady("missing")).toBe(false);
  });
  it("gives up after the wait", async () => {
    jest.useFakeTimers();
    try {
      let done = false;
      void readyPictures(["slow"], 1500, () => new Promise(() => {})).then(() => (done = true));
      await Promise.resolve();
      jest.advanceTimersByTime(1499);
      await Promise.resolve();
      expect(done).toBe(false);
      jest.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
      expect(done).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
  it("does not crash without expo-image's prefetch", async () => {
    await expect(readyPictures(["x"], 50)).resolves.toBeUndefined();
  });
  it("counts a picture drawn on screen as ready", () => {
    markPictureReady("drawn");
    expect(isPictureReady("drawn")).toBe(true);
    expect(isPictureReady(undefined)).toBe(false);
  });
});

describe("createArrivals", () => {
  const later = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("shows a message without pictures at once", () => {
    const arrivals = createArrivals();
    const shown: string[] = [];
    arrivals.arrive("a", undefined, () => shown.push("a"));
    expect(shown).toEqual(["a"]);
  });
  it("keeps the order: a later message waits behind one with pictures", async () => {
    const arrivals = createArrivals();
    const shown: string[] = [];
    const first = later();
    arrivals.arrive("a", first.promise, () => shown.push("a"));
    arrivals.arrive("b", undefined, () => shown.push("b"));
    await flush();
    expect(shown).toEqual([]);
    first.resolve();
    await flush();
    expect(shown).toEqual(["a", "b"]);
    expect(arrivals.waiting).toBe(0);
  });
  it("drops a message deleted while it waits", async () => {
    const arrivals = createArrivals();
    const shown: string[] = [];
    const first = later();
    arrivals.arrive("a", first.promise, () => shown.push("a"));
    arrivals.arrive("b", undefined, () => shown.push("b"));
    expect(arrivals.drop("a")).toBe(true);
    first.resolve();
    await flush();
    expect(shown).toEqual(["b"]);
  });
  it("forgets everything when cleared", async () => {
    const arrivals = createArrivals();
    const shown: string[] = [];
    const first = later();
    arrivals.arrive("a", first.promise, () => shown.push("a"));
    arrivals.clear();
    first.resolve();
    await flush();
    expect(shown).toEqual([]);
  });
});

import { holdChannel, RELEASE_AFTER_MS, releaseChannel, resetReleases } from "../release";

function store(entries: [string, string][]) {
  const map = new Map(entries.map(([id, channelId]) => [id, { channelId }]));
  return {
    map,
    messages: {
      delete: (id: string) => void map.delete(id),
      forEach: (cb: (value: { channelId: string }, key: string) => void) => map.forEach((v, k) => cb(v, k)),
    },
  };
}

function timers() {
  let now = 0;
  const queue: { at: number; cb: () => void; id: number }[] = [];
  let next = 1;
  return {
    setTimer: (cb: () => void, ms: number) => {
      const id = next++;
      queue.push({ at: now + ms, cb, id });
      return id;
    },
    clearTimer: (h: unknown) => {
      const i = queue.findIndex((t) => t.id === h);
      if (i >= 0) queue.splice(i, 1);
    },
    advance(ms: number) {
      now += ms;
      for (const t of queue.filter((q) => q.at <= now)) {
        queue.splice(queue.indexOf(t), 1);
        t.cb();
      }
    },
  };
}

afterEach(() => resetReleases(() => {}));

describe("releaseChannel", () => {
  it("drops only that channel's messages and keeps the ones asked for", () => {
    const s = store([
      ["a1", "A"],
      ["a2", "A"],
      ["a3", "A"],
      ["b1", "B"],
    ]);
    const left = releaseChannel({ messages: s.messages, keep: () => new Set(["a3"]) }, "A");
    expect(left).toBe(2);
    expect([...s.map.keys()].sort()).toEqual(["a3", "b1"]);
  });
});

describe("holdChannel", () => {
  it("lets go a while after the last screen closes", () => {
    const s = store([
      ["a1", "A"],
      ["b1", "B"],
    ]);
    const t = timers();
    const deps = { messages: s.messages, keep: () => new Set<string>(), ...t };
    const close = holdChannel(deps, "A");
    close();
    t.advance(RELEASE_AFTER_MS - 1);
    expect(s.map.has("a1")).toBe(true);
    t.advance(1);
    expect(s.map.has("a1")).toBe(false);
    expect(s.map.has("b1")).toBe(true);
  });

  it("keeps the messages while another screen still shows the channel", () => {
    const s = store([["a1", "A"]]);
    const t = timers();
    const deps = { messages: s.messages, keep: () => new Set<string>(), ...t };
    const chat = holdChannel(deps, "A");
    const thread = holdChannel(deps, "A");
    chat();
    t.advance(RELEASE_AFTER_MS * 2);
    expect(s.map.has("a1")).toBe(true);
    thread();
    t.advance(RELEASE_AFTER_MS);
    expect(s.map.has("a1")).toBe(false);
  });

  it("opening the channel again within the wait keeps everything", () => {
    const s = store([["a1", "A"]]);
    const t = timers();
    const deps = { messages: s.messages, keep: () => new Set<string>(), ...t };
    holdChannel(deps, "A")();
    t.advance(RELEASE_AFTER_MS / 2);
    const again = holdChannel(deps, "A");
    t.advance(RELEASE_AFTER_MS * 2);
    expect(s.map.has("a1")).toBe(true);
    again();
    again(); // a second call does nothing
    t.advance(RELEASE_AFTER_MS);
    expect(s.map.has("a1")).toBe(false);
  });
});

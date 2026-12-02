import { pickRecent } from "../selection";

const ULID = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** a ULID made at `time` (the rest zeros), so the age rule applies */
function idAt(time: number, tail: string) {
  let t = time;
  let head = "";
  for (let i = 0; i < 10; i++) {
    head = ULID[t % 32] + head;
    t = Math.floor(t / 32);
  }
  return head + tail.padStart(16, "0");
}

const now = Date.UTC(2026, 11, 2);
const day = 24 * 60 * 60 * 1000;

describe("pickRecent", () => {
  const list = [
    { id: idAt(now - 9 * day, "1"), authorId: "a" },
    { id: idAt(now - 3000, "2"), authorId: "a" },
    { id: idAt(now - 2000, "3"), authorId: "b" },
    { id: idAt(now - 1000, "4"), authorId: "a" },
  ];
  it("takes the newest first, never one older than 7 days", () => {
    expect(pickRecent(list, 10, undefined, now)).toEqual([list[3].id, list[2].id, list[1].id]);
    expect(pickRecent(list, 2, undefined, now)).toEqual([list[3].id, list[2].id]);
  });
  it("takes only one member's when asked", () => {
    expect(pickRecent(list, 10, "a", now)).toEqual([list[3].id, list[1].id]);
  });
});

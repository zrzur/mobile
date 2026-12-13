import { requestPreview, resetPreviewQueue } from "../previewQueue";

beforeEach(() => resetPreviewQueue());

it("asks each conversation once, two at a time", async () => {
  const pending: (() => void)[] = [];
  const make = (id: string) => ({ id, lastMessageId: "M", fetchMessage: jest.fn(() => new Promise<void>((done) => pending.push(done))) });
  const a = make("a");
  const b = make("b");
  const c = make("c");
  requestPreview(a);
  requestPreview(a);
  requestPreview(b);
  requestPreview(c);
  expect(a.fetchMessage).toHaveBeenCalledTimes(1);
  expect(b.fetchMessage).toHaveBeenCalledTimes(1);
  expect(c.fetchMessage).not.toHaveBeenCalled();
  pending.shift()!();
  await new Promise((r) => setTimeout(r, 0));
  expect(c.fetchMessage).toHaveBeenCalledWith("M");
});

it("skips a conversation with no messages", () => {
  const empty = { id: "e", fetchMessage: jest.fn(async () => undefined) };
  requestPreview(empty);
  expect(empty.fetchMessage).not.toHaveBeenCalled();
});

import { requestPreview, resetPreviewQueue } from "../previewQueue";

beforeEach(() => resetPreviewQueue());

it("asks each conversation once, two at a time", async () => {
  const pending: (() => void)[] = [];
  const make = (id: string) => ({ id, lastMessageId: "M", fetchMessages: jest.fn(() => new Promise<void>((done) => pending.push(done))) });
  const a = make("a");
  const b = make("b");
  const c = make("c");
  requestPreview(a);
  requestPreview(a);
  requestPreview(b);
  requestPreview(c);
  expect(a.fetchMessages).toHaveBeenCalledTimes(1);
  expect(b.fetchMessages).toHaveBeenCalledTimes(1);
  expect(c.fetchMessages).not.toHaveBeenCalled();
  pending.shift()!();
  await new Promise((r) => setTimeout(r, 0));
  expect(c.fetchMessages).toHaveBeenCalledWith({ limit: 1 });
});

it("skips a conversation with no messages", () => {
  const empty = { id: "e", fetchMessages: jest.fn(async () => undefined) };
  requestPreview(empty);
  expect(empty.fetchMessages).not.toHaveBeenCalled();
});

import { initialKind, readServerTickets, readTicket, ticketActions, ticketBoard, ticketBoardLine, transcriptFile, transcriptLine, transcriptText } from "../ticketLogic";

describe("tickets", () => {
  it("reads a channel's ticket state", () => {
    expect(readTicket({ ticket: { opener: "u1", number: 4, closed: true, kind: "Support", claimed_by: "s1" } })).toEqual({ opener: "u1", number: 4, closed: true, kind: "Support", claimedBy: "s1" });
    expect(readTicket({ ticket: { opener: "u1" } })).toEqual({ opener: "u1", number: 0, closed: false, kind: undefined, claimedBy: undefined });
    expect(readTicket({ name: "general" })).toBeUndefined();
    expect(readTicket(null)).toBeUndefined();
  });
  it("reads a server's ticket settings", () => {
    expect(readServerTickets({ tickets: { enabled: true, label: "Help", types: [{ id: "a", name: "Support" }, { id: 3 }] } })).toEqual({ enabled: true, label: "Help", types: [{ id: "a", name: "Support" }] });
    expect(readServerTickets({})).toEqual({ enabled: false, label: undefined, types: [] });
  });
  it("offers the web's actions", () => {
    const open = { opener: "me", number: 1, closed: false };
    expect(ticketActions(open, "me", false)).toEqual(["save", "close"]);
    expect(ticketActions(open, "staff", false)).toEqual(["claim", "save", "close"]);
    expect(ticketActions({ ...open, claimedBy: "staff" }, "staff", false)).toEqual(["unclaim", "save", "close"]);
    expect(ticketActions({ ...open, closed: true }, "staff", false)).toEqual(["save", "reopen"]);
    expect(ticketActions({ ...open, closed: true }, "staff", true)).toEqual(["save", "reopen", "delete"]);
  });
  it("chooses the only kind", () => {
    expect(initialKind([{ id: "a", name: "A" }])).toBe("a");
    expect(initialKind([{ id: "a", name: "A" }, { id: "b", name: "B" }])).toBeUndefined();
    expect(initialKind([])).toBeUndefined();
  });
  it("writes the conversation as the web does", () => {
    const line = transcriptLine(new Date(Date.UTC(2026, 10, 23, 18, 5)), "Sara", "hello\nthere", 2);
    expect(line).toBe("[2026-11-23 18:05] Sara: hello\n    there [2 file(s)]");
    expect(transcriptLine(new Date(Date.UTC(2026, 0, 1)), "A", "x", 0)).toBe("[2026-01-01 00:00] A: x");
    expect(transcriptText("ticket-4", "Support", "", ["b", "a"])).toBe("ticket-4 (Support)\n\na\nb\n");
    expect(transcriptText("ticket-4", undefined, "About a bug", ["a"])).toBe("ticket-4\nAbout a bug\n\na\n");
    expect(transcriptFile("ticket/4")).toBe("ticket-4.txt");
    expect(transcriptFile("")).toBe("ticket.txt");
  });
  describe("the staff's overview", () => {
    const ticket = (id: string, number: number, extra: { closed?: boolean; claimedById?: string; kind?: string } = {}) => ({ id, name: `ticket-${number}`, ticket: { number, openerId: "u1", ...extra } });

    it("lists the newest first and counts open, taken and closed", () => {
      const board = ticketBoard([ticket("a", 1, { closed: true }), ticket("b", 3, { claimedById: "s1" }), ticket("c", 2)]);
      expect(board.tickets.map((c) => c.id)).toEqual(["b", "c", "a"]);
      expect([board.open, board.taken, board.closed, board.total]).toEqual([2, 1, 1, 3]);
    });

    it("lists at most 50", () => {
      const board = ticketBoard(Array.from({ length: 60 }, (_, i) => ticket(String(i), i + 1)));
      expect(board.tickets).toHaveLength(50);
      expect(board.tickets[0].ticket.number).toBe(60);
      expect(board.total).toBe(60);
    });

    it("says the kind, who opened it and who took it", () => {
      const names: Record<string, string> = { u1: "Ada", s1: "Sam" };
      const nameOf = (id: string | undefined) => (id ? (names[id] ?? "") : "");
      const words = { closed: "Closed", takenBy: (name: string) => `Taken by ${name}`, waiting: "Waiting" };
      expect(ticketBoardLine({ number: 1, openerId: "u1", kind: "Support", claimedById: "s1" }, nameOf, words)).toBe("Support · Ada · Taken by Sam");
      expect(ticketBoardLine({ number: 1, openerId: "u1" }, nameOf, words)).toBe("Ada · Waiting");
      expect(ticketBoardLine({ number: 1, openerId: "gone", closed: true, claimedById: "s1" }, nameOf, words)).toBe("Closed");
    });
  });
});

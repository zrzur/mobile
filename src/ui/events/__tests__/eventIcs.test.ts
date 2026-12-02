import { eventIcs, icsFileName } from "../eventIcs";

const event = {
  _id: "01EVENT",
  title: "Quiz, night; one",
  description: "Bring snacks\nand a friend",
  starts_at: "2026-11-20T18:00:00.000Z",
  ends_at: "2026-11-20T20:30:00.000Z",
  status: "Scheduled" as const,
};
const NOW = new Date("2026-11-19T10:00:00Z");

describe("the calendar file of an event", () => {
  it("has the times in UTC, the escaped texts and the link", () => {
    const ics = eventIcs(event, "Voice: Lounge", "https://zrzur.cc/e/x", NOW);
    const lines = ics.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("UID:01EVENT@zrzur");
    expect(lines).toContain("DTSTAMP:20261119T100000Z");
    expect(lines).toContain("DTSTART:20261120T180000Z");
    expect(lines).toContain("DTEND:20261120T203000Z");
    expect(lines).toContain("SUMMARY:Quiz\\, night\\; one");
    expect(lines).toContain(
      "DESCRIPTION:Bring snacks\\nand a friend\\n\\nhttps://zrzur.cc/e/x",
    );
    expect(lines).toContain("LOCATION:Voice: Lounge");
    expect(lines).toContain("URL:https://zrzur.cc/e/x");
    expect(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")).toBe(true);
    expect(ics).not.toContain("RRULE");
  });

  it("gives an event without an end one hour", () => {
    const ics = eventIcs({ ...event, ends_at: undefined }, undefined, "u", NOW);
    expect(ics).toContain("DTEND:20261120T190000Z");
    expect(ics).not.toContain("LOCATION");
  });

  it("keeps a repeating event at its local time", () => {
    const ics = eventIcs(
      { ...event, repeat: "EveryTwoWeeks" as const, time_zone: "Europe/Vienna" },
      undefined,
      "u",
      NOW,
    );
    expect(ics).toContain("DTSTART;TZID=Europe/Vienna:20261120T190000");
    expect(ics).toContain("DTEND;TZID=Europe/Vienna:20261120T213000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;INTERVAL=2");
    // an unknown zone falls back to UTC, the rule stays
    const utc = eventIcs(
      { ...event, repeat: "Daily" as const, time_zone: "Mars/Olympus" },
      undefined,
      "u",
      NOW,
    );
    expect(utc).toContain("DTSTART:20261120T180000Z");
    expect(utc).toContain("RRULE:FREQ=DAILY");
  });

  it("marks a called-off event and folds long lines", () => {
    const ics = eventIcs(
      { ...event, status: "Cancelled" as const, title: "ليلة ".repeat(30) },
      undefined,
      "u",
      NOW,
    );
    expect(ics).toContain("STATUS:CANCELLED");
    const encoder = new TextEncoder();
    for (const line of ics.split("\r\n"))
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
  });

  it("names the file safely", () => {
    expect(icsFileName('Quiz: "night" / one')).toBe("Quiz-night-one.ics");
    expect(icsFileName("ليلة الألعاب")).toBe("ليلة-الألعاب.ics");
    expect(icsFileName("///")).toBe("event.ics");
  });
});

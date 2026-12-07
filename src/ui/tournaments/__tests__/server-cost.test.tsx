/**
 * Server cost (proposal 0007): time on air, listeners, archived tournaments.
 */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { CommentaryCard, commentaryLive, commentaryOnAir, endedReason, onAirState } from "../Commentary";
import { MatchScreen } from "../MatchScreen";
import { OrganiseTab } from "../OrganiseTab";
import { applyTournamentEvent, keepCommentaryClosing, keepParticipants, keepStandings, keepTournament, readTournamentEvent, resetTournamentStore, standingsOf } from "../store";
import { TournamentScreen } from "../TournamentScreen";
import type { Participant, Tournament, TournamentMvp } from "../types";

const mockApi = {
  fetchServerTournaments: jest.fn(async () => []),
  fetchTournament: jest.fn(async () => undefined),
  fetchParticipants: jest.fn(async () => {
    keepParticipants("T1", [], false);
    return [];
  }),
  fetchMatches: jest.fn(async () => []),
  register: jest.fn(async () => undefined),
  checkIn: jest.fn(async () => undefined),
  reportScore: jest.fn(async () => undefined),
  resolveMatch: jest.fn(async () => undefined),
  createTournament: jest.fn(async () => ({ _id: "NEW" })),
  editTournament: jest.fn(async () => undefined),
  vetoStep: jest.fn(async () => undefined),
  scheduleMatch: jest.fn(async () => undefined),
  fetchMvp: jest.fn(async (): Promise<TournamentMvp> => ({ counts: [], mine: null, closes_at: "", mvp: null })),
  voteMvp: jest.fn(async (): Promise<TournamentMvp> => ({ counts: [], mine: null, closes_at: "", mvp: null })),
  addSubstitute: jest.fn(async () => undefined),
  removeSubstitute: jest.fn(async () => undefined),
  swapPlayer: jest.fn(async () => undefined),
  cloneTournament: jest.fn(async () => ({ _id: "T2" })),
  fetchCalendar: jest.fn(async () => "BEGIN:VCALENDAR"),
  openCommentary: jest.fn(async () => undefined),
  fetchLog: jest.fn(async () => []),
};
jest.mock("../api", () => new Proxy({}, { get: (_, key: string) => (mockApi as Record<string, unknown>)[key] ?? jest.fn(async () => undefined) }));

let mockManage = false;
let mockMe = "me";
let mockMember = true;
const mockServer = { id: "S1", channels: [], orderedRoles: [], havePermission: () => false };
let mockPerks: Record<string, unknown> | null = null;
jest.mock("../hooks", () => ({
  useTournamentsOn: () => true,
  useTournamentsAvailable: () => true,
  useCanManage: () => mockManage,
  useRoles: (t?: { referees: string[] }) => ({ organiser: mockManage, referee: mockManage || !!t?.referees.includes(mockMe) }),
}));
jest.mock("@/ui/server/perks", () => ({ ...jest.requireActual("@/ui/server/perks"), usePerks: () => mockPerks }));

const mockClient: { channels: { get: () => unknown }; [key: string]: unknown } = { users: { get: () => undefined, fetch: async () => undefined }, serverMembers: { getByKey: () => undefined }, channels: { get: () => undefined }, uploadFile: jest.fn(async () => "FILE") };
jest.mock("@/client/ClientProvider", () => ({ useClient: () => mockClient }));
jest.mock("@/client/hooks", () => ({
  useSelfId: () => mockMe,
  useServer: (id?: string) => (id === "S1" && mockMember ? mockServer : undefined),
  useFields: (target: unknown, pick: (t: unknown) => unknown) => (target ? pick(target) : undefined),
}));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }), appearance: {} }) }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("@/ui/Avatar", () => ({ Avatar: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useIsFocused: () => true }));
jest.mock("@/chat/MessageContent", () => ({ MessageContent: () => null }));
jest.mock("@/ui/settings/channel/MemberPickerSheet", () => ({ MemberPickerSheet: () => null }));
jest.mock("@/ui/events/DateTimeField", () => ({ DateTimeField: () => null }));
const mockShare = jest.fn(async (..._args: unknown[]) => true);
jest.mock("@/ui/kit/share", () => ({ shareTextFile: (...args: unknown[]) => mockShare(...args) }));
jest.mock("@/chat/overlays", () => ({ showToast: jest.fn() }));
jest.mock("@/ui/kit/Sheet", () => {
  const { View } = jest.requireActual("react-native");
  return { ...jest.requireActual("@/ui/kit/Sheet"), Sheet: ({ visible, children, testID }: { visible: boolean; children: ReactNode; testID?: string }) => (visible ? <View testID={testID}>{children}</View> : null) };
});
jest.mock("@/voice/call", () => ({ call: { join: jest.fn() }, callStore: { get: () => ({}), subscribe: () => () => undefined } }));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock("@/ui/settings/parts", () => {
  const { Pressable } = jest.requireActual("react-native");
  return {
    ...jest.requireActual("@/ui/settings/parts"),
    Toggle: (p: { value: boolean; onValueChange?: (v: boolean) => void; onChange?: (v: boolean) => void; testID?: string }) => (
      <Pressable testID={p.testID} onPress={() => (p.onValueChange ?? p.onChange)?.(!p.value)} />
    ),
  };
});
jest.mock("@/ui/app/parts", () => {
  const { View, Pressable, Text } = jest.requireActual("react-native");
  return {
    ScreenHeader: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    RowGroup: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    HeaderButton: (p: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable testID={p.testID} onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});

const T = (extra: Partial<Tournament> = {}): Tournament => ({
  _id: "T1",
  server: "S1",
  creator: "boss",
  name: "Spring cup",
  game: { name: "Chess" },
  format: "SingleElimination",
  team_size: 1,
  max_participants: 16,
  registration_opens_at: "2026-12-01T00:00:00Z",
  registration_closes_at: "2099-12-09T00:00:00Z",
  starts_at: "2099-12-10T00:00:00Z",
  checkin_minutes: 30,
  best_of: { default: 3 },
  region: "Levant",
  eligibility: { members_only: true, min_account_age_days: 0, approval_required: false },
  public: false,
  referees: [],
  status: "Registration",
  no_show_minutes: 10,
  created_at: "2026-12-01T00:00:00Z",
  ...extra,
});
const P = (id: string, extra: Partial<Participant> = {}): Participant => ({ _id: id, tournament: "T1", server: "S1", name: `Player ${id}`, captain: `u${id}`, members: [`u${id}`], invited: [], status: "Registered", created_at: "2026-12-02T00:00:00Z", ...extra });

const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
const settle = () => act(async () => undefined);
const MIN = 60_000;
const HOUR = 60 * MIN;
const iso = (ms: number) => new Date(ms).toISOString();
const live = (extra: Partial<Tournament> = {}, commentary: Partial<NonNullable<Tournament["commentary"]>> = {}) =>
  T({ status: "Running", commentary_channel: "CH", commentary: { enabled: true, commentators: ["caster"], ...commentary }, ...extra });

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
beforeEach(() => {
  resetTournamentStore();
  jest.clearAllMocks();
  mockManage = false;
  mockMe = "me";
  mockMember = true;
  mockPerks = null;
});

describe("time on air (server cost)", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  it("times a broadcast from on_air_since; the close comes only from the server", () => {
    const since = now - 2 * HOUR - 55 * MIN;
    // no closes_at and no event: timed, never closing (nothing is worked out from since + hours)
    expect(onAirState({ enabled: true, commentators: [], on_air_since: iso(since) }, undefined, now)).toEqual({ since, closesAt: undefined, ended: false, closing: false });
    expect(onAirState({ enabled: true, commentators: [] }, undefined, now)).toEqual({ since: undefined, closesAt: undefined, ended: false, closing: false });
  });
  it("takes the server's closes_at first (the free time is per server per day)", () => {
    const since = now - 10 * MIN;
    const air = onAirState({ enabled: true, commentators: [], on_air_since: iso(since), closes_at: iso(now + 6 * MIN) }, now + 30 * MIN, now);
    expect(air).toEqual({ since, closesAt: now + 6 * MIN, ended: false, closing: true });
  });
  it("takes the gateway's close time, but not one from before a reopen", () => {
    const since = now - HOUR;
    expect(onAirState({ enabled: true, commentators: [], on_air_since: iso(since) }, now + 5 * MIN, now).closesAt).toBe(now + 5 * MIN);
    expect(onAirState({ enabled: true, commentators: [], on_air_since: iso(since) }, since - MIN, now).closesAt).toBeUndefined();
    expect(onAirState({ enabled: true, commentators: [], closed_at: iso(now) }, now - MIN, now)).toMatchObject({ ended: true, closing: false });
  });
  it("an ended broadcast is not on air (Discover's badge)", () => {
    expect(commentaryOnAir(live())).toBe(true);
    expect(commentaryOnAir(live({}, { closed_at: iso(now) }))).toBe(false);
  });
  it("reads TournamentCommentaryClosing", () => {
    const event = readTournamentEvent({ type: "TournamentCommentaryClosing", id: "T1", server: "S1", closes_at: "2026-12-07T12:10:00Z" });
    expect(event).toEqual({ kind: "closing", id: "T1", closesAt: Date.parse("2026-12-07T12:10:00Z") });
    expect(readTournamentEvent({ type: "TournamentCommentaryClosing", id: "T1" })).toBeUndefined();
  });
});

describe("the commentary card (server cost)", () => {
  it("shows the time on air and the time left on a free server", async () => {
    mockPerks = { level: 0, tournament_commentary_hours: 3, tournament_listeners: 25 };
    // the server says when the day's time runs out (closes_at); nothing is worked out from the hours
    const on = { on_air_since: iso(Date.now() - HOUR), closes_at: iso(Date.now() + 2 * HOUR) };
    keepTournament(live({}, on));
    const view = await render(wrap(<CommentaryCard tournament={live({}, on)} />));
    expect(view.getByTestId("commentary-card-on-air").props.children).toMatch(/^On air 1:00:0\d · (1:59:5\d|2:00:00) left today$/);
    expect(view.queryByTestId("commentary-card-closing")).toBeNull();
  });

  it("a Level 3 server shows only the time on air", async () => {
    mockPerks = { level: 3, tournament_commentary_hours: 0 };
    const view = await render(wrap(<CommentaryCard tournament={live({}, { on_air_since: iso(Date.now() - 4 * HOUR) })} />));
    expect(view.getByTestId("commentary-card-on-air").props.children).toMatch(/^On air 4:00:0\d$/);
  });

  it("warns ten minutes before the close, with the Level 3 hint", async () => {
    mockPerks = { level: 0, tournament_commentary_hours: 3 };
    const view = await render(wrap(<CommentaryCard tournament={live({}, { on_air_since: iso(Date.now() - 3 * HOUR + 8 * MIN), closes_at: iso(Date.now() + 8 * MIN) })} />));
    expect(view.getByTestId("commentary-card-closing")).toBeTruthy();
    expect(view.getByText("Today's broadcast time ends in 8 minutes. Level 3 has no limit.")).toBeTruthy();
  });

  it("counts down to the server's closes_at, left today", async () => {
    mockPerks = { level: 0, tournament_commentary_hours: 3 };
    const view = await render(wrap(<CommentaryCard tournament={live({}, { on_air_since: iso(Date.now() - 5 * MIN), closes_at: iso(Date.now() + 20 * MIN) })} />));
    expect(view.getByTestId("commentary-card-on-air").props.children).toMatch(/^On air 05:0\d · (19:5\d|20:00) left today$/);
    expect(view.queryByTestId("commentary-card-closing")).toBeNull();
  });

  it("warns from the gateway's event when the perks are not known", async () => {
    keepCommentaryClosing("T1", Date.now() + 4 * MIN + 30_000);
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("Today's broadcast time ends in 5 minutes. Level 3 has no limit.")).toBeTruthy();
  });

  it("says the broadcast ended; a commentator can open it again", async () => {
    mockPerks = { level: 0, tournament_commentary_hours: 3 };
    mockMe = "caster";
    const ended = live({}, { on_air_since: iso(Date.now() - 3 * HOUR), closed_at: iso(Date.now()) });
    const view = await render(wrap(<CommentaryCard tournament={ended} />));
    expect(view.getByText("The broadcast ended")).toBeTruthy();
    expect(view.getByText("The broadcast time for today is used up; it opens again tomorrow.")).toBeTruthy();
    expect(view.getByTestId("commentary-card-ended-level")).toBeTruthy();
    expect(view.getByText("Level 3 has no limit.")).toBeTruthy();
    expect(view.queryByTestId("commentary-card-listen")).toBeNull();
    await fireEvent.press(view.getByTestId("commentary-card-reopen"));
    await settle();
    expect(mockApi.openCommentary).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });

  it("a listener cannot reopen an ended broadcast", async () => {
    const view = await render(wrap(<CommentaryCard tournament={live({}, { closed_at: iso(Date.now()) })} />));
    expect(view.getByText("The broadcast ended")).toBeTruthy();
    expect(view.queryByTestId("commentary-card-reopen")).toBeNull();
    // no perks: no Level 3 hint
    expect(view.queryByTestId("commentary-card-ended-level")).toBeNull();
  });
});

describe("listeners (server cost)", () => {
  const channel = (count: number) => ({ id: "CH", voiceParticipants: new Map(Array.from({ length: count }, (_, i) => [`l${i}`, {}])) });
  afterEach(() => {
    mockClient.channels.get = () => undefined;
  });
  it("a full free room names 25 and the Level 3 hint names the route's top (500)", async () => {
    mockPerks = { level: 0, tournament_listeners: 25, top: { tournament_listeners: 500 } };
    mockClient.channels.get = (() => channel(25)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("The room is full (25 listeners). Try again in a moment.")).toBeTruthy();
    expect(view.getByText("On a Level 3 server up to 500 people can listen at once.")).toBeTruthy();
  });
  it("without the route's top there is no number to promise, so no hint", async () => {
    mockPerks = { level: 0, tournament_listeners: 25 };
    mockClient.channels.get = (() => channel(25)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("The room is full (25 listeners). Try again in a moment.")).toBeTruthy();
    expect(view.queryByTestId("commentary-card-full-level")).toBeNull();
  });
  it("without perks nothing is full on the phone (the server says so)", async () => {
    mockClient.channels.get = (() => channel(2000)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("2,000 listening")).toBeTruthy();
  });
  it("a Level 3 room is full at 500, with no hint", async () => {
    mockPerks = { level: 3, tournament_listeners: 500, top: { tournament_listeners: 500 } };
    mockClient.channels.get = (() => channel(500)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("The room is full (500 listeners). Try again in a moment.")).toBeTruthy();
    expect(view.queryByTestId("commentary-card-full-level")).toBeNull();
  });
});

describe("an archived tournament (server cost)", () => {
  const archived = (extra: Partial<Tournament> = {}) => T({ status: "Finished", archived: true, champion: "A", ...extra });

  it("reads the server's final tables", () => {
    // a list of tables (one per group); the difference is score_for − score_against
    expect(
      standingsOf([
        [{ participant: "A", played: 3, wins: 3, losses: 0, score_for: 7, score_against: 2 }, { nothing: true }],
        [{ participant: "B", played: 3, wins: 1, losses: 2, score_for: 3, score_against: 6 }],
      ]),
    ).toEqual([[{ participant: "A", played: 3, wins: 3, losses: 0, diff: 5 }], [{ participant: "B", played: 3, wins: 1, losses: 2, diff: -3 }]]);
    // older names as a fallback; a flat list is one table
    expect(standingsOf([{ _id: "C", scored: 1, conceded: 4 }, { participant: "D", diff: 2 }, 3])).toEqual([
      [
        { participant: "C", played: 0, wins: 0, losses: 0, diff: -3 },
        { participant: "D", played: 0, wins: 0, losses: 0, diff: 2 },
      ],
    ]);
    expect(standingsOf(undefined)).toEqual([]);
  });

  it("keeps the summary, champion and table, hides the bracket, with the 90-day line and the Level 3 hint", async () => {
    mockPerks = { level: 0, tournament_history_days: 90 };
    keepTournament(archived());
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [P("A"), P("B", { status: "Eliminated" })], true);
      return [];
    });
    mockApi.fetchMatches.mockImplementation(async () => {
      keepStandings("T1", [[{ participant: "A", played: 1, wins: 1, losses: 0, score_for: 3, score_against: 1 }], [{ participant: "B", played: 1, wins: 0, losses: 1, score_for: 1, score_against: 3 }]]);
      throw new Error("gone");
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await settle();
    expect(view.getByTestId("tournament-champion")).toBeTruthy();
    expect(view.getByText("This tournament ended more than 90 days ago. Only its summary, standings and trophies are kept.")).toBeTruthy();
    expect(view.getByTestId("tournament-archived-level")).toBeTruthy();
    await fireEvent.press(view.getByTestId("tab-bracket"));
    expect(view.queryByTestId("bracket")).toBeNull();
    expect(view.queryByTestId("bracket-empty")).toBeNull();
    expect(view.getByTestId("bracket-archived-note")).toBeTruthy();
    expect(view.getByTestId("table-row-A")).toBeTruthy();
    expect(view.getByText("Group B")).toBeTruthy();
    expect(view.getByTestId("table-row-B")).toBeTruthy();
    // a failed matches request of an archived tournament is no error
    expect(view.queryByText("gone")).toBeNull();
  });

  it("on Level 3, or without the days perk, the line is shorter and has no hint", async () => {
    mockPerks = { level: 3, tournament_history_days: 0 };
    keepTournament(archived());
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await settle();
    expect(view.getByText("Only the summary, standings and trophies of this tournament are kept.")).toBeTruthy();
    expect(view.queryByTestId("tournament-archived-level")).toBeNull();
  });

  it("a match page of an archived tournament shows the note, not an error", async () => {
    keepTournament(archived());
    mockApi.fetchMatches.mockImplementation(async () => {
      throw new Error("gone");
    });
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    await settle();
    expect(view.getByTestId("match-archived")).toBeTruthy();
    expect(view.queryByText("gone")).toBeNull();
  });

  it("the organise tab has no log", async () => {
    mockManage = true;
    const view = await render(wrap(<OrganiseTab tournament={archived()} organiser />));
    expect(view.queryByTestId("log-show")).toBeNull();
    const kept = await render(wrap(<OrganiseTab tournament={archived({ archived: undefined })} organiser />));
    expect(kept.getByTestId("log-show")).toBeTruthy();
  });

  it("a gateway update without archived reads as before", () => {
    keepTournament(T({ status: "Finished" }));
    applyTournamentEvent({ kind: "tournament", id: "T1", data: { mvp: "u1" } });
    expect(readTournamentEvent({ type: "TournamentUpdate", id: "T1", data: {} })).toEqual({ kind: "tournament", id: "T1", data: {}, clear: [] });
  });
});

describe("the review pass: closed rooms", () => {
  it("reads the server's closed_reason, the reopen's answer first, and guesses only without one", () => {
    expect(endedReason("Organiser", undefined, true)).toBe("organiser");
    expect(endedReason("TournamentOver", undefined, true)).toBe("tournament_over");
    expect(endedReason("DailyLimit", undefined, false)).toBe("daily_limit");
    expect(endedReason("DailyLimit", "instance_busy", true)).toBe("instance_busy");
    expect(endedReason(undefined, undefined, true)).toBe("daily_limit");
    expect(endedReason(null, undefined, false)).toBe("instance_busy");
  });
  it("keeps a finished tournament's room live while it is still on air (the hour after the finish)", () => {
    const base = { _id: "T", server: "S", status: "Finished", commentary: { enabled: true, commentators: [], on_air_since: "2026-12-07T10:00:00Z" } } as never;
    expect(commentaryLive(base)).toBe(true);
    const over = { ...(base as object), commentary: { enabled: true, commentators: [], closed_at: "2026-12-07T11:00:00Z", closed_reason: "TournamentOver" } } as never;
    expect(commentaryLive(over)).toBe(false);
  });
});

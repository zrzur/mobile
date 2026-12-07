import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { router } from "expo-router";

import { showToast } from "@/chat/overlays";

import { BracketView } from "../BracketView";
import { CommentaryCard } from "../Commentary";
import { MatchScreen } from "../MatchScreen";
import { OrganiseTab } from "../OrganiseTab";
import { PlayersTab } from "../PlayersTab";
import { applyTournamentEvent, keepMatch, keepParticipant, keepParticipants, keepTournament, refreshTournaments, resetTournamentStore } from "../store";
import { TournamentEditor } from "../TournamentEditor";
import { TournamentScreen } from "../TournamentScreen";
import type { Match, Participant, Tournament, TournamentMvp } from "../types";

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
  withdrawInvite: jest.fn(async () => undefined),
  swapPlayer: jest.fn(async () => undefined),
  cloneTournament: jest.fn(async () => ({ _id: "T2" })),
  fetchCalendar: jest.fn(async () => "BEGIN:VCALENDAR"),
  acceptInvite: jest.fn(async () => undefined),
  fetchLog: jest.fn(async (..._args: unknown[]): Promise<unknown[]> => []),
  openCommentary: jest.fn(async () => undefined),
  approve: jest.fn(async () => undefined),
  reject: jest.fn(async () => undefined),
  PAGE: { server: 50, participants: 100, log: 100, discover: 50, profile: 30 },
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
  useTournamentsGateway: () => undefined,
}));
jest.mock("@/ui/server/perks", () => ({ ...jest.requireActual("@/ui/server/perks"), usePerks: () => mockPerks }));

const mockClient = { users: { get: (_id: string): unknown => undefined, fetch: async () => undefined }, serverMembers: { getByKey: () => undefined }, channels: { get: (_id: string): unknown => undefined }, uploadFile: jest.fn(async () => "FILE") };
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
const M = (extra: Partial<Match> = {}): Match => ({ _id: "M1", tournament: "T1", bracket: "Winners", round: 0, position: 0, best_of: 3, a: "A", b: "B", status: "Running", reports: {}, ...extra });

const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
beforeEach(() => {
  resetTournamentStore();
  jest.clearAllMocks();
  mockManage = false;
  mockMe = "me";
  mockMember = true;
  mockPerks = null;
});

// ----- the deep review's fixes -------------------------------------------------


const fill = (list: Participant[]) =>
  mockApi.fetchParticipants.mockImplementation(async () => {
    keepParticipants("T1", [], false);
    for (const p of list) keepParticipant(p);
    return [];
  });

describe("review: taking part", () => {
  it("shows the rules next to an invitation's Join and sends accept_rules", async () => {
    keepTournament(T({ team_size: 2, rules: "Be fair", rules_acceptance: true }));
    fill([P("X", { name: "Falcons", members: ["uX"], invited: ["me"] })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByText("⁨Falcons⁩ invited you to their team.")).toBeTruthy();
    expect(view.getByTestId("invite-accept-X")).toBeDisabled();
    await fireEvent.press(view.getByTestId("invite-accept-rules"));
    await fireEvent.press(view.getByTestId("invite-accept-X"));
    await act(async () => undefined);
    expect(mockApi.acceptInvite).toHaveBeenCalledWith(mockClient, "S1", "T1", "X");
  });

  it("hides an invitation's Join once registration is closed", async () => {
    keepTournament(T({ team_size: 2, registration_closes_at: "2020-01-01T00:00:00Z" }));
    fill([P("X", { members: ["uX"], invited: ["me"] })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.queryByTestId("invite-accept-X")).toBeNull();
  });

  it("lets a waitlisted entry check in during check-in, and says why", async () => {
    keepTournament(T({ status: "CheckIn", starts_at: new Date(Date.now() + 20 * 60_000).toISOString() }));
    fill([P("ME", { captain: "me", members: ["me"], status: "Waitlisted", waitlist_at: "2026-12-03T00:00:00Z" })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("checkin-waitlisted")).toHaveTextContent(/keeps you ready to move up/);
    await fireEvent.press(view.getByTestId("checkin"));
    expect(mockApi.checkIn).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });

  it("tells an incomplete team from one waiting for approval", async () => {
    keepTournament(T({ team_size: 3 }));
    fill([P("ME", { captain: "me", members: ["me"], status: "Pending" })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-pending")).toHaveTextContent("Your team is not complete yet: 2 more players have to join. Then it takes a place.");
  });

  it("counts the places without entries disqualified before the start, and the waiting list", async () => {
    keepTournament(T({ max_participants: 2 }));
    fill([P("A"), P("D", { status: "Disqualified" }), P("W", { status: "Waitlisted" })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("tournament-places-taken")).toHaveTextContent(/1 of 2 places · 1 on the waiting list/);
  });

  it("lets a non-member enter a public tournament open to anyone", async () => {
    mockMember = false;
    keepTournament(T({ public: true, eligibility: { members_only: false, min_account_age_days: 0, approval_required: false } }));
    fill([]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.queryByTestId("register-join-server")).toBeNull();
    await fireEvent.press(view.getByTestId("register"));
    expect(mockApi.register).toHaveBeenCalled();
  });

  it("leaves the page with a note when the tournament is deleted", async () => {
    keepTournament(T());
    (router as unknown as { canGoBack: () => boolean }).canGoBack = () => true;
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await act(async () => applyTournamentEvent({ kind: "delete", id: "T1" } as never));
    expect(showToast).toHaveBeenCalledWith("This tournament was deleted.");
    expect(router.back).toHaveBeenCalled();
    await view.unmount();
  });

  it("fetches what it shows again on the gateway's Ready or when the app comes back", async () => {
    keepTournament(T());
    await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    const before = mockApi.fetchTournament.mock.calls.length;
    await act(async () => refreshTournaments());
    expect(mockApi.fetchTournament.mock.calls.length).toBe(before + 1);
  });

  it("says whom you voted for as MVP; there is no second vote", async () => {
    keepTournament(T({ status: "Finished" }));
    fill([P("ME", { captain: "me", members: ["me"], status: "Eliminated" }), P("X", { status: "Registered" })]);
    mockApi.fetchMvp.mockResolvedValueOnce({ counts: [{ user: "uX", votes: 1 }], mine: "uX", closes_at: "2099-01-01T00:00:00Z", mvp: null });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("mvp-voted")).toBeTruthy();
    expect(view.queryByTestId("mvp-vote")).toBeNull();
  });
});

describe("review: players", () => {
  it("has no Approve for a team that is not complete", async () => {
    mockManage = true;
    keepTournament(T({ team_size: 2 }));
    keepParticipants("T1", [P("A", { status: "Pending", members: ["uA"] }), P("B", { status: "Pending", members: ["uB", "uC"] })], true);
    const view = await render(wrap(<PlayersTab tournament={T({ team_size: 2 })} organiser referee />));
    expect(view.getByText("Not placed yet · 2")).toBeTruthy();
    expect(view.getByTestId("player-A")).toHaveTextContent(/Team not complete yet/);
    expect(view.getByTestId("player-B")).toHaveTextContent(/Waiting for approval/);
    await fireEvent.press(view.getByTestId("player-A"));
    expect(view.getByTestId("player-incomplete")).toBeTruthy();
    expect(view.queryByTestId("player-approve")).toBeNull();
    expect(view.getByTestId("player-reject")).toBeTruthy();
  });
});

describe("review: a match", () => {
  const setup = (match: Match, t: Partial<Tournament> = {}) => {
    keepTournament(T({ status: "Running", viewer: { organiser: false, referee: false }, ...t }));
    keepParticipant(P("A", { captain: "me", members: ["me"] }));
    keepParticipant(P("B"));
    keepMatch(match);
  };

  it("lets a referee settle a running tournament's match, and change a decided one while what it fed is undecided", async () => {
    mockManage = true;
    const done = { status: "Done" as const, result: { score_a: 2, score_b: 0, winner: "A", decided: "Agreed" as const }, next_win: { match: "M2", slot: "a" } };
    setup(M(done));
    keepMatch(M({ _id: "M2", status: "Pending", a: "A", b: null }));
    const open = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(open.getByTestId("resolve-open")).toHaveTextContent("Change the result as referee");
    await open.unmount();
    resetTournamentStore();
    setup(M(done));
    keepMatch(M({ _id: "M2", status: "Done", result: { score_a: 2, score_b: 1, winner: "A", decided: "Agreed" } }));
    const fedDone = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(fedDone.queryByTestId("resolve-open")).toBeNull();
    await fedDone.unmount();
    resetTournamentStore();
    setup(M({ status: "Disputed" }), { status: "Finished" });
    const finished = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(finished.queryByTestId("resolve-form")).toBeNull();
    await finished.unmount();
    resetTournamentStore();
    setup(M({ status: "Disputed" }));
    const disputed = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(disputed.getByTestId("resolve-form")).toBeTruthy();
  });

  it("gives commentators no stream editor", async () => {
    mockMe = "caster";
    setup(M(), { commentary: { enabled: true, commentators: ["caster"] } });
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.queryByTestId("match-stream-add")).toBeNull();
  });

  it("shows who is here and the no-show countdown, and says the deadline when marking here", async () => {
    const readyAt = new Date(Date.now() - 2 * 60_000).toISOString();
    setup(M({ status: "Ready", ready_at: readyAt, ready_b: true }));
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.getByTestId("match-here-b")).toHaveTextContent("⁨Player B⁩ is here");
    expect(view.getByTestId("match-here-a")).toHaveTextContent("Waiting for ⁨Player A⁩");
    expect(view.getByTestId("match-no-show")).toBeTruthy();
    await fireEvent.press(view.getByTestId("match-ready"));
    await act(async () => undefined);
    expect(view.getByText(/^Marked as here\. A side that is not here by .+ loses the match\.$/)).toBeTruthy();
  });

  it("refetches a tournament copy that lacks what the server says you are", async () => {
    keepTournament(T({ status: "Running" }));
    keepMatch(M());
    await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(mockApi.fetchTournament).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });
});

describe("review: organising", () => {
  it("offers no Finish while it runs, and says it finishes on its own", async () => {
    const view = await render(wrap(<OrganiseTab tournament={T({ status: "Running" })} organiser />));
    expect(view.queryByTestId("state-finish")).toBeNull();
    expect(view.getByTestId("state-cancel")).toBeTruthy();
    expect(view.getByTestId("organise-steps-note")).toHaveTextContent("It finishes on its own once the last match is decided.");
  });

  it("writes the log in words, Zrzur for its own steps, and pages older entries", async () => {
    keepParticipant(P("A", { name: "Falcons" }));
    const page = Array.from({ length: 100 }, (_, i) => ({ _id: `L${i}`, tournament: "T1", actor: i ? "boss" : "", action: i ? "Disqualify" : "Start", target: "A", at: "2026-12-05T10:00:00Z" }));
    mockApi.fetchLog.mockResolvedValueOnce(page).mockResolvedValueOnce([{ _id: "OLD", tournament: "T1", actor: "boss", action: "Unknown", at: "2026-12-01T10:00:00Z" }]);
    const view = await render(wrap(<OrganiseTab tournament={T({ status: "Running" })} organiser />));
    await fireEvent.press(view.getByTestId("log-show"));
    await act(async () => undefined);
    expect(view.getByTestId("log-L0")).toHaveTextContent(/Started the tournament/);
    expect(view.getByTestId("log-L0")).toHaveTextContent(/Zrzur/);
    expect(view.getByTestId("log-L1")).toHaveTextContent(/Disqualified an entry/);
    expect(view.getByTestId("log-L1")).toHaveTextContent(/Falcons/);
    expect(view.getByTestId("log-L1")).not.toHaveTextContent(/Disqualify ·/);
    await fireEvent.press(view.getByTestId("log-older"));
    await act(async () => undefined);
    expect(mockApi.fetchLog).toHaveBeenLastCalledWith(mockClient, "S1", "T1", "L99");
    expect(view.getByTestId("log-OLD")).toHaveTextContent(/Made a change/);
    expect(view.queryByTestId("log-older")).toBeNull();
  });
});

describe("review: the editor", () => {
  it("keeps the structure fixed once it runs", async () => {
    mockManage = true;
    keepTournament(T({ status: "Running" }));
    const view = await render(wrap(<TournamentEditor serverId="S1" tournamentId="T1" />));
    expect(view.getByTestId("tournament-fixed")).toBeTruthy();
  });

  it("lets commentary be switched off after the server lost the perk", async () => {
    mockManage = true;
    mockPerks = { level: 0, tournament_commentary: false };
    keepTournament(T({ commentary: { enabled: true, commentators: ["caster"] } }));
    const view = await render(wrap(<TournamentEditor serverId="S1" tournamentId="T1" />));
    expect(view.getByTestId("tournament-commentary-level")).toBeTruthy();
    await fireEvent.press(view.getByTestId("tournament-commentary"));
    await fireEvent.press(view.getByTestId("tournament-save"));
    await act(async () => undefined);
    expect(mockApi.editTournament).toHaveBeenCalled();
  });
});

describe("review: commentary", () => {
  const channel = (count: number) => ({ id: "CH", voiceParticipants: new Map(Array.from({ length: count }, (_, i) => [`l${i}`, {}])) });
  const live = (extra: Partial<Tournament["commentary"] & object> = {}) => T({ status: "Running", commentary_channel: "CH", commentary: { enabled: true, commentators: ["caster"], ...extra } });
  afterEach(() => {
    mockClient.channels.get = () => undefined;
  });
  it("an organiser can always listen, even in a full room", async () => {
    mockManage = true;
    mockPerks = { level: 0, tournament_listeners: 25 };
    mockClient.channels.get = (() => channel(25)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByTestId("commentary-card-listen")).not.toBeDisabled();
  });
  it("says Zrzur's rooms are in use when a reopen meets instance_busy, without the Level 3 hint", async () => {
    mockMe = "caster";
    mockPerks = { level: 0, tournament_commentary_hours: 3 };
    mockApi.openCommentary.mockRejectedValueOnce(Object.assign(new Error("busy"), { body: { type: "TournamentConflict", reason: "instance_busy" } }));
    const view = await render(wrap(<CommentaryCard tournament={live({ closed_at: new Date().toISOString() })} />));
    expect(view.getByTestId("commentary-card-ended-level")).toBeTruthy();
    await fireEvent.press(view.getByTestId("commentary-card-reopen"));
    await act(async () => undefined);
    expect(view.getByText("Zrzur's live rooms are all in use right now. Try opening it again in a while.")).toBeTruthy();
    expect(view.queryByTestId("commentary-card-ended-level")).toBeNull();
  });
  it("a Level 3 room that closed was closed by the instance, not the day's time", async () => {
    mockPerks = { level: 3, tournament_commentary_hours: 0 };
    const view = await render(wrap(<CommentaryCard tournament={live({ closed_at: new Date().toISOString() })} />));
    expect(view.getByText("Zrzur's live rooms are all in use right now. Try opening it again in a while.")).toBeTruthy();
  });
  it("isolates the commentators' names", async () => {
    mockClient.users.get = ((id: string) => (id === "caster" ? { displayName: "سامي" } : undefined)) as never;
    const view = await render(wrap(<CommentaryCard tournament={live()} />));
    expect(view.getByText("With ⁨سامي⁩ · 0 listening")).toBeTruthy();
    mockClient.users.get = () => undefined;
  });
});

describe("review: the bracket", () => {
  const names = [P("A"), P("B"), P("C"), P("D")];
  it("uses the server's tables and names groups past Z", async () => {
    const group = (index: number) => M({ _id: `G${index}`, bracket: { Group: { index } }, a: "A", b: "B", status: "Pending" });
    const matches = [group(0), group(26)];
    const tables = [[{ participant: "B", played: 1, wins: 1, losses: 0, diff: 3 }]];
    const view = await render(wrap(<BracketView tournament={T({ format: "GroupsKnockout", status: "Running" })} matches={matches} participants={names} tables={tables} onOpen={() => undefined} />));
    expect(view.getByText("Group AA")).toBeTruthy();
    // group 0: the server's row (B first, played 1) instead of the worked-out one
    expect(view.getByTestId("bracket-group-0")).toHaveTextContent(/Player B/);
    // group 0 from the server (only B, +3); group 26 worked out here (A and B, no results yet)
    expect(view.getAllByTestId("table-row-B").map((n) => n.props.accessibilityLabel)).toEqual(["1. Player B: 1 win, 0 losses, difference 3", expect.stringMatching(/Player B: 0 wins/)]);
    expect(view.getAllByTestId("table-row-A")).toHaveLength(1);
  });

  it("draws only the first columns of a big tree before it is laid out", async () => {
    const rounds = 6;
    const matches: Match[] = [];
    for (let r = 0; r < rounds; r++) for (let i = 0; i < 2 ** (rounds - 1 - r); i++) matches.push(M({ _id: `R${r}-${i}`, round: r, position: i, a: null, b: null, status: "Pending" }));
    const view = await render(wrap(<BracketView tournament={T({ status: "Running" })} matches={matches} participants={[]} onOpen={() => undefined} />));
    expect(view.getByTestId("bracket-column-0")).toBeTruthy();
    expect(view.queryByTestId("bracket-column-5")).toBeNull();
    expect(view.queryByTestId("match-card-R5-0")).toBeNull();
    // laid out and scrolled to the end: the last columns are drawn
    const tree = view.getByTestId("bracket-tree");
    await fireEvent(tree, "layout", { nativeEvent: { layout: { width: 400, height: 600 } } });
    await fireEvent.scroll(tree, { nativeEvent: { contentOffset: { x: 5 * 216, y: 0 }, contentSize: { width: 6 * 216, height: 600 }, layoutMeasurement: { width: 400, height: 600 } } });
    expect(view.getByTestId("match-card-R5-0")).toBeTruthy();
    expect(view.queryByTestId("bracket-column-0")).toBeNull();
  });
});


// ----- the backend's review pass (invitations, closed rooms) --------------------

describe("review pass: invitations", () => {
  it("lets a captain withdraw a team invitation", async () => {
    keepTournament(T({ team_size: 3 }));
    fill([P("ME", { captain: "me", members: ["me"], invited: ["u2"], status: "Pending" })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.press(view.getByTestId("team-uninvite-u2"));
    await act(async () => undefined);
    expect(mockApi.withdrawInvite).toHaveBeenCalledWith(mockClient, "S1", "T1", "ME", "u2");
  });

  it("hides Invite once the team has the free places and two spare invited", async () => {
    keepTournament(T({ team_size: 2 }));
    fill([P("ME", { captain: "me", members: ["me"], invited: ["u2", "u3", "u4"], status: "Pending" })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.queryByTestId("team-invite")).toBeNull();
  });

  it("lets the invited decline a team invitation", async () => {
    keepTournament(T({ team_size: 2 }));
    fill([P("X", { name: "Falcons", members: ["uX"], invited: ["me"] })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.press(view.getByTestId("invite-decline-X"));
    await act(async () => undefined);
    expect(mockApi.withdrawInvite).toHaveBeenCalledWith(mockClient, "S1", "T1", "X", "me");
  });

  it("asks a substitute invitee to accept the rules while the tournament runs, and lets them decline", async () => {
    keepTournament(T({ team_size: 2, status: "Running", rules: "Be fair", rules_acceptance: true }));
    fill([P("X", { name: "Falcons", members: ["uX", "u2"], invited_substitutes: ["me"] })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByText("⁨Falcons⁩ asked you to be their substitute.")).toBeTruthy();
    expect(view.queryByTestId("register")).toBeNull();
    expect(view.getByTestId("sub-invite-accept-X")).toBeDisabled();
    await fireEvent.press(view.getByTestId("invite-accept-rules"));
    await fireEvent.press(view.getByTestId("sub-invite-accept-X"));
    await act(async () => undefined);
    expect(mockApi.acceptInvite).toHaveBeenCalledWith(mockClient, "S1", "T1", "X");
    await fireEvent.press(view.getByTestId("sub-invite-decline-X"));
    await act(async () => undefined);
    expect(mockApi.removeSubstitute).toHaveBeenCalledWith(mockClient, "S1", "T1", "X", "me");
  });

  it("shows a captain the pending substitutes, counted toward the two, with Withdraw", async () => {
    keepTournament(T({ team_size: 2 }));
    fill([P("ME", { captain: "me", members: ["me", "u2"], substitutes: ["u3"], invited_substitutes: ["u4"] })]);
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-substitutes")).toHaveTextContent(/Substitutes \(2 of 2\)/);
    expect(view.getByTestId("substitute-invited-u4")).toHaveTextContent(/\(invited\)/);
    expect(view.queryByTestId("substitute-add")).toBeNull();
    expect(view.queryByTestId("substitute-swap-u4")).toBeNull();
    await fireEvent.press(view.getByTestId("substitute-withdraw-u4"));
    await act(async () => undefined);
    expect(mockApi.removeSubstitute).toHaveBeenCalledWith(mockClient, "S1", "T1", "ME", "u4");
  });
});

describe("review pass: a closed commentary room", () => {
  const closed = (reason?: string) =>
    T({ status: "Running", commentary_channel: "CH", commentary: { enabled: true, commentators: ["caster"], closed_at: new Date().toISOString(), closed_reason: reason as never } });
  it("says the server's reason instead of guessing it", async () => {
    mockMe = "caster";
    mockPerks = { level: 3, tournament_commentary_hours: 0 };
    const daily = await render(wrap(<CommentaryCard tournament={closed("DailyLimit")} />));
    expect(daily.getByText("The broadcast time for today is used up; it opens again tomorrow.")).toBeTruthy();
    await daily.unmount();
    mockPerks = { level: 0, tournament_commentary_hours: 3 };
    const busy = await render(wrap(<CommentaryCard tournament={closed("InstanceBusy")} />));
    expect(busy.getByText("Zrzur's live rooms are all in use right now. Try opening it again in a while.")).toBeTruthy();
    expect(busy.queryByTestId("commentary-card-ended-level")).toBeNull();
    expect(busy.getByTestId("commentary-card-reopen")).toBeTruthy();
    await busy.unmount();
    const off = await render(wrap(<CommentaryCard tournament={closed("Organiser")} />));
    expect(off.getByText("An organiser switched the commentary off.")).toBeTruthy();
    expect(off.queryByTestId("commentary-card-reopen")).toBeNull();
  });
});

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { MatchScreen } from "../MatchScreen";
import { PlayersTab } from "../PlayersTab";
import { keepMatch, keepParticipant, keepParticipants, keepServerList, keepTournament, resetTournamentStore } from "../store";
import { TournamentEditor } from "../TournamentEditor";
import { TournamentScreen } from "../TournamentScreen";
import { TournamentsScreen } from "../TournamentsScreen";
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
  swapPlayer: jest.fn(async () => undefined),
  cloneTournament: jest.fn(async () => ({ _id: "T2" })),
  fetchCalendar: jest.fn(async () => "BEGIN:VCALENDAR"),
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

const mockClient = { users: { get: () => undefined, fetch: async () => undefined }, serverMembers: { getByKey: () => undefined }, channels: { get: () => undefined }, uploadFile: jest.fn(async () => "FILE") };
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

describe("a server's tournaments", () => {
  it("lists upcoming, live and finished ones apart", async () => {
    mockApi.fetchServerTournaments.mockImplementationOnce(async () => {
      keepServerList("S1", [T(), T({ _id: "T2", name: "Winter cup", status: "Running" }), T({ _id: "T3", name: "Old cup", status: "Finished" })]);
      return [];
    });
    const view = await render(wrap(<TournamentsScreen serverId="S1" />));
    expect(view.getByTestId("tournament-row-T1")).toBeTruthy();
    expect(view.queryByTestId("tournament-row-T2")).toBeNull();
    await fireEvent.press(view.getByTestId("tournaments-tab-live"));
    expect(view.getByTestId("tournament-row-T2")).toBeTruthy();
    await fireEvent.press(view.getByTestId("tournaments-tab-finished"));
    expect(view.getByTestId("tournament-row-T3")).toBeTruthy();
    // members see no drafts and no create button
    expect(view.queryByTestId("tournaments-create")).toBeNull();
  });

  it("locks creating a second one at the free level", async () => {
    mockManage = true;
    mockPerks = { level: 0, tournaments_active: 1 };
    keepServerList("S1", [T()]);
    const view = await render(wrap(<TournamentsScreen serverId="S1" />));
    expect(view.getByTestId("tournaments-active-level")).toBeTruthy();
  });
});

describe("taking part", () => {
  it("registers a solo player", async () => {
    keepTournament(T());
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("X"));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.press(view.getByTestId("register"));
    expect(mockApi.register).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });

  it("asks a team's captain for the team name first", async () => {
    keepTournament(T({ team_size: 3 }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("X"));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.changeText(view.getByTestId("register-team-name"), "Falcons");
    await fireEvent.press(view.getByTestId("register"));
    expect(mockApi.register).toHaveBeenCalledWith(mockClient, "S1", "T1", "Falcons");
  });

  it("asks the organiser's questions and for the rules before registering", async () => {
    keepTournament(T({ rules: "Be kind", rules_acceptance: true, questions: [{ id: "ign", label: "In-game name", required: true }, { id: "rank", label: "Rank", required: false }] }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("X"));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("register")).toBeDisabled();
    await fireEvent.changeText(view.getByTestId("register-answer-ign"), "Falcon#1");
    expect(view.getByTestId("register")).toBeDisabled();
    await fireEvent.press(view.getByTestId("register-accept-rules"));
    await fireEvent.press(view.getByTestId("register"));
    expect(mockApi.register).toHaveBeenCalledWith(mockClient, "S1", "T1", undefined, {
      answers: [
        { question: "ign", value: "Falcon#1" },
        { question: "rank", value: "" },
      ],
      acceptRules: true,
    });
  });

  it("shows your own answers on your entry, and no one else's", async () => {
    keepTournament(T({ questions: [{ id: "ign", label: "In-game name", required: true }] }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("ME", { captain: "me", members: ["me"], answers: [{ question: "ign", value: "Falcon#1" }] }));
      keepParticipant(P("X", { answers: [{ question: "ign", value: "Hawk#2" }] }));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-answers")).toHaveTextContent(/In-game name.*Falcon#1/);
    expect(view.queryByText("Hawk#2")).toBeNull();
  });

  it("shows organisers the answers in a player's sheet", async () => {
    const tt = T({ questions: [{ id: "ign", label: "In-game name", required: true }] });
    keepParticipants("T1", [P("X", { answers: [{ question: "ign", value: "Falcon#1" }] })], true);
    const view = await render(wrap(<PlayersTab tournament={tt} organiser referee />));
    await fireEvent.press(view.getByTestId("player-X"));
    expect(view.getByTestId("player-answers")).toHaveTextContent(/In-game name.*Falcon#1/);
  });

  it("adds the tournament to the calendar with the server's file", async () => {
    keepTournament(T());
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.press(view.getByTestId("tournament-calendar"));
    await act(async () => undefined);
    expect(mockApi.fetchCalendar).toHaveBeenCalledWith(mockClient, "S1", "T1");
    expect(mockShare).toHaveBeenCalledWith("BEGIN:VCALENDAR", "Spring-cup.ics", "text/calendar", "public.calendar-event");
  });

  it("lets a player vote for another player's MVP after the final", async () => {
    keepTournament(T({ status: "Finished", ended_at: "2026-12-01T00:00:00Z" }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("ME", { captain: "me", members: ["me"], status: "Eliminated" }));
      keepParticipant(P("X", { status: "Registered" }));
      return [];
    });
    mockApi.fetchMvp.mockResolvedValueOnce({ counts: [{ user: "uX", votes: 2 }], mine: null, closes_at: "2099-01-01T00:00:00Z", mvp: null });
    mockApi.voteMvp.mockResolvedValueOnce({ counts: [{ user: "uX", votes: 3 }], mine: "uX", closes_at: "2099-01-01T00:00:00Z", mvp: null });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("mvp-count-uX")).toHaveTextContent(/2 votes/);
    await fireEvent.press(view.getByTestId("mvp-vote"));
    expect(view.queryByTestId("mvp-candidate-me")).toBeNull();
    await fireEvent.press(view.getByTestId("mvp-candidate-uX"));
    await act(async () => undefined);
    expect(mockApi.voteMvp).toHaveBeenCalledWith(mockClient, "S1", "T1", "uX");
    expect(view.getByTestId("mvp-count-uX")).toHaveTextContent(/3 votes/);
    // one vote, kept: it says whom, with no way to change it
    expect(view.getByTestId("mvp-voted")).toHaveTextContent(/^You voted for ⁨.+⁩\.$/);
    expect(view.queryByTestId("mvp-vote")).toBeNull();
  });

  it("shows the MVP once the vote is over", async () => {
    keepTournament(T({ status: "Finished", mvp: "uX", mvp_closed: true }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      return [];
    });
    mockApi.fetchMvp.mockResolvedValueOnce({ counts: [{ user: "uX", votes: 4 }], mine: null, closes_at: "2026-12-04T00:00:00Z", mvp: "uX" });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("mvp-winner")).toBeTruthy();
    expect(view.queryByTestId("mvp-vote")).toBeNull();
  });

  it("lets a captain swap a substitute in for a player", async () => {
    keepTournament(T({ team_size: 2, status: "Running" }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("ME", { captain: "me", members: ["me", "u2"], substitutes: ["u3"] }));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-substitutes")).toHaveTextContent(/Substitutes \(1 of 2\)/);
    await fireEvent.press(view.getByTestId("substitute-swap-u3"));
    // the captain never sits out
    expect(view.queryByTestId("substitute-out-me")).toBeNull();
    await fireEvent.press(view.getByTestId("substitute-out-u2"));
    await fireEvent.press(view.getByTestId("substitute-swap-send"));
    await act(async () => undefined);
    expect(mockApi.swapPlayer).toHaveBeenCalledWith(mockClient, "S1", "T1", "ME", "u2", "u3");
    expect(view.getByTestId("substitute-add")).toBeTruthy();
  });

  it("shows a substitute their team and lets them step down", async () => {
    keepTournament(T({ team_size: 2 }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("X", { name: "Falcons", members: ["uX", "u2"], substitutes: ["me"] }));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-benched")).toHaveTextContent("You are a substitute for ⁨Falcons⁩.");
    expect(view.queryByTestId("register")).toBeNull();
    expect(view.queryByTestId("substitute-add")).toBeNull();
    await fireEvent.press(view.getByTestId("substitute-remove-me"));
    await act(async () => undefined);
    expect(mockApi.removeSubstitute).toHaveBeenCalledWith(mockClient, "S1", "T1", "X", "me");
  });

  it("lets an organiser run a finished tournament again", async () => {
    mockManage = true;
    keepTournament(T({ status: "Finished" }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    await fireEvent.press(view.getByTestId("tournament-run-again"));
    await act(async () => undefined);
    expect(mockApi.cloneTournament).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });

  it("sends someone from Discover to the server first", async () => {
    mockMember = false;
    keepTournament(T({ public: true }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.queryByTestId("register")).toBeNull();
    expect(view.getByTestId("register-join-server")).toBeTruthy();
  });

  it("counts down and checks in during check-in", async () => {
    keepTournament(T({ status: "CheckIn", starts_at: new Date(Date.now() + 20 * 60_000).toISOString() }));
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("ME", { captain: "me", members: ["me"] }));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("checkin-countdown")).toBeTruthy();
    await fireEvent.press(view.getByTestId("checkin"));
    expect(mockApi.checkIn).toHaveBeenCalledWith(mockClient, "S1", "T1");
  });

  it("shows the place on the waiting list", async () => {
    keepTournament(T());
    mockApi.fetchParticipants.mockImplementation(async () => {
      keepParticipants("T1", [], false);
      keepParticipant(P("OTHER", { status: "Waitlisted", waitlist_at: "2026-12-02T00:00:00Z" }));
      keepParticipant(P("ME", { captain: "me", members: ["me"], status: "Waitlisted", waitlist_at: "2026-12-03T00:00:00Z" }));
      return [];
    });
    const view = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await act(async () => undefined);
    expect(view.getByTestId("entry-waitlist")).toHaveTextContent(/Number 2/);
  });

  it("shows the organiser's tab to organisers only", async () => {
    keepTournament(T());
    const member = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    expect(member.queryByTestId("tab-organise")).toBeNull();
    await member.unmount();
    mockManage = true;
    const boss = await render(wrap(<TournamentScreen serverId="S1" tournamentId="T1" />));
    await fireEvent.press(boss.getByTestId("tab-organise"));
    expect(boss.getByTestId("state-checkin")).toBeTruthy();
    expect(boss.getByTestId("state-cancel")).toBeTruthy();
  });
});

describe("a match", () => {
  const setup = (match: Match) => {
    keepTournament(T({ status: "Running" }));
    keepParticipant(P("A", { captain: "me", members: ["me"] }));
    keepParticipant(P("B"));
    keepMatch(match);
  };

  it("checks the score before sending it", async () => {
    setup(M());
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    await fireEvent.changeText(view.getByTestId("score-a"), "1");
    await fireEvent.changeText(view.getByTestId("score-b"), "1");
    await fireEvent.press(view.getByTestId("report-send"));
    expect(mockApi.reportScore).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByTestId("score-a"), "2");
    await fireEvent.press(view.getByTestId("report-send"));
    await act(async () => undefined);
    expect(mockApi.reportScore).toHaveBeenCalledWith(mockClient, "S1", "T1", "M1", { score_a: 2, score_b: 1, evidence: [] });
  });

  it("lets a referee settle a dispute, with a reason", async () => {
    mockMe = "ref";
    keepTournament(T({ status: "Running", referees: ["ref"] }));
    keepParticipant(P("A"));
    keepParticipant(P("B"));
    keepMatch(M({ status: "Disputed", reports: { a: { score_a: 2, score_b: 0, evidence: [], by: "uA", at: "" }, b: { score_a: 0, score_b: 2, evidence: [], by: "uB", at: "" } } }));
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.getAllByTestId("match-report")).toHaveLength(2);
    expect(view.queryByTestId("report-form")).toBeNull();
    await fireEvent.changeText(view.getByTestId("score-a"), "2");
    await fireEvent.changeText(view.getByTestId("score-b"), "0");
    await fireEvent.press(view.getByTestId("resolve-send"));
    expect(mockApi.resolveMatch).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByTestId("resolve-reason"), "Screenshot shows 2-0");
    await fireEvent.press(view.getByTestId("resolve-send"));
    await act(async () => undefined);
    expect(mockApi.resolveMatch).toHaveBeenCalledWith(mockClient, "S1", "T1", "M1", { score_a: 2, score_b: 0, winner: "A", reason: "Screenshot shows 2-0" });
  });

  const veto = { maps: ["Ascent", "Bind", "Haven"], bans: 1 };

  it("lets the captain whose turn it is ban a map", async () => {
    keepTournament(T({ status: "Running", veto }));
    keepParticipant(P("A", { captain: "me", members: ["me"] }));
    keepParticipant(P("B"));
    keepMatch(M({ best_of: 1, status: "Ready" }));
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.getByTestId("veto-your-turn")).toHaveTextContent("Your turn: ban a map.");
    expect(view.getByTestId("veto-send")).toBeDisabled();
    await fireEvent.press(view.getByTestId("veto-map-Bind"));
    await fireEvent.press(view.getByTestId("veto-send"));
    await act(async () => undefined);
    expect(mockApi.vetoStep).toHaveBeenCalledWith(mockClient, "S1", "T1", "M1", "Bind");
  });

  it("lets the other captain accept a proposed league time", async () => {
    keepTournament(T({ status: "Running", format: "RoundRobin" }));
    keepParticipant(P("A"));
    keepParticipant(P("B", { captain: "me", members: ["me"] }));
    keepMatch(M({ bracket: "League", round: 1, status: "Pending", proposal: { at: "2099-12-11T18:00:00.000Z", slot: "a" } }));
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.getByTestId("schedule-proposal")).toHaveTextContent(/Player A proposes/);
    await fireEvent.press(view.getByTestId("schedule-accept"));
    await act(async () => undefined);
    expect(mockApi.scheduleMatch).toHaveBeenCalledWith(mockClient, "S1", "T1", "M1", new Date("2099-12-11T18:00:00.000Z"));
    // knockout matches have no agreed time
    await act(async () => keepMatch(M({ status: "Pending" })));
    expect(view.queryByTestId("match-schedule")).toBeNull();
  });

  it("shows the other side's turn and then the maps in play order", async () => {
    keepTournament(T({ status: "Running", veto }));
    keepParticipant(P("A", { captain: "me", members: ["me"] }));
    keepParticipant(P("B"));
    keepMatch(M({ best_of: 1, status: "Ready", veto: [{ slot: "a", action: "Ban", map: "Bind" }] }));
    const view = await render(wrap(<MatchScreen serverId="S1" tournamentId="T1" matchId="M1" />));
    expect(view.getByTestId("veto-waiting")).toHaveTextContent("Player B picks a map.");
    expect(view.queryByTestId("veto-send")).toBeNull();
    await act(async () =>
      keepMatch(
        M({
          best_of: 1,
          status: "Ready",
          veto: [
            { slot: "a", action: "Ban", map: "Bind" },
            { slot: "b", action: "Pick", map: "Haven" },
          ],
        }),
      ),
    );
    expect(view.getByTestId("veto-series")).toHaveTextContent("Maps in play order: Haven");
  });
});

describe("the editor", () => {
  it("says what is missing and does not send", async () => {
    mockManage = true;
    const view = await render(wrap(<TournamentEditor serverId="S1" />));
    await fireEvent.press(view.getByTestId("tournament-save"));
    expect(view.getByTestId("tournament-problem")).toHaveTextContent("Give the tournament a name (up to 64 characters).");
    expect(mockApi.createTournament).not.toHaveBeenCalled();
  });

  it("locks the level-3 formats and caps the places from perks", async () => {
    mockManage = true;
    mockPerks = { level: 0, tournament_participants: 16, tournament_formats: ["SingleElimination", "RoundRobin"] };
    const view = await render(wrap(<TournamentEditor serverId="S1" />));
    expect(view.getByTestId("tournament-format-DoubleElimination-lock")).toBeTruthy();
    expect(view.queryByTestId("tournament-format-RoundRobin-lock")).toBeNull();
    expect(view.getByTestId("tournament-places-lock")).toBeTruthy();
    await fireEvent.changeText(view.getByTestId("tournament-name"), "Cup");
    await fireEvent.changeText(view.getByTestId("tournament-game"), "Chess");
    await fireEvent.press(view.getByTestId("tournament-save"));
    await act(async () => undefined);
    expect(mockApi.createTournament).toHaveBeenCalledWith(mockClient, "S1", expect.objectContaining({ name: "Cup", max_participants: 16 }));
  });
});

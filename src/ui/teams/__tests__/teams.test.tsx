import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { DiscoverTeams, recruitingOrder } from "../DiscoverTeams";
import { AuthError } from "@/auth/flow";
import { teamErrorText } from "@/auth/teamErrors";

import { createBody, draftProblem, editChanges, logoSizeCap, logoTooLarge, lookDraftOf, memberActions, normaliseTag, sortMembers, TAG_PATTERN, teamOf } from "../logic";
import { MyTeamsScreen } from "../MyTeamsScreen";
import { attachTeams, noteUser, readTeamEvent, resetTeams, shownTeamOf } from "../store";
import { TeamCreateScreen, TeamEditScreen } from "../TeamCreateScreen";
import { TeamManageScreen } from "../TeamManageScreen";
import { TeamTagSetting } from "../TeamTagSetting";
import { TeamScreen } from "../TeamScreen";
import { TeamTag } from "../TeamTag";
import type { Team } from "../types";

const mockApi = {
  fetchTeam: jest.fn(async (): Promise<unknown> => undefined),
  fetchMembers: jest.fn(async (): Promise<unknown> => ({ members: [], users: [] })),
  myRequests: jest.fn(async (): Promise<unknown> => ({ requests: [], teams: [], users: [] })),
  userTeams: jest.fn(async (): Promise<unknown> => []),
  discoverTeams: jest.fn(async (): Promise<unknown> => ({ teams: [] })),
  createTeam: jest.fn(async (): Promise<unknown> => ({ _id: "NEW" })),
  apply: jest.fn(async () => undefined),
  acceptInvite: jest.fn(async () => undefined),
  declineInvite: jest.fn(async () => undefined),
  withdraw: jest.fn(async () => undefined),
  removeMember: jest.fn(async () => undefined),
  setShownTeam: jest.fn(async () => undefined),
  teamRequests: jest.fn(async (): Promise<unknown> => ({ requests: [], users: [] })),
  setRole: jest.fn(async () => undefined),
  handOver: jest.fn(async () => undefined),
  invite: jest.fn(async () => undefined),
  acceptApplication: jest.fn(async () => undefined),
  refuseApplication: jest.fn(async () => undefined),
  disbandTeam: jest.fn(async () => undefined),
  editTeam: jest.fn(async () => undefined),
  uploadTeamFile: jest.fn(async () => "FILE"),
};
jest.mock("../api", () => new Proxy({}, { get: (_, key: string) => (mockApi as Record<string, unknown>)[key] ?? jest.fn(async () => undefined) }));

let mockMe = "me";
const mockPeople = [
  { id: "f1", username: "lina", displayName: "Lina", relationship: "Friend", bot: false },
  { id: "x1", username: "karim", displayName: "Karim", relationship: "None", bot: false },
];
const mockClient = {
  configuration: { features: { autumn: { url: "https://media.test" }, teams: true } },
  configured: () => true,
  users: { get: () => undefined, filter: (pick: (u: (typeof mockPeople)[number]) => boolean) => mockPeople.filter(pick) },
};
jest.mock("@/sdk/bridge", () => ({ useSolid: (read: () => unknown) => read() }));
jest.mock("@/ui/profile/ReportFlow", () => {
  const { Text } = jest.requireActual("react-native");
  return { ReportSheet: (p: { spec: unknown }) => (p.spec ? <Text>report-open</Text> : null) };
});
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(async (): Promise<unknown> => ({ canceled: true })) }));
const mockPicker = jest.requireMock<{ launchImageLibraryAsync: jest.Mock }>("expo-image-picker").launchImageLibraryAsync;
const picked = (fileSize?: number) => ({ canceled: false, assets: [{ uri: "file:///logo.png", fileName: "logo.png", mimeType: "image/png", fileSize }] });
jest.mock("@/ui/settings/parts", () => {
  const { Pressable, Text, View } = jest.requireActual("react-native");
  return {
    Toggle: (p: { value: boolean; onChange: (v: boolean) => void; testID?: string }) => <Pressable testID={p.testID} onPress={() => p.onChange(!p.value)} />,
    ControlRow: (p: { control: ReactNode }) => <View>{p.control}</View>,
    SettingsSection: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    InlineError: (p: { message?: string }) => <Text>{p.message}</Text>,
    Choices: (p: { options: { value: string; title: string }[]; onChange: (v: string) => void }) => (
      <View>
        {p.options.map((o) => (
          <Pressable key={o.value} testID={`choice-${o.value}`} onPress={() => p.onChange(o.value)}>
            <Text>{o.title}</Text>
          </Pressable>
        ))}
      </View>
    ),
  };
});
jest.mock("@/client/ClientProvider", () => ({ useClient: () => mockClient }));
jest.mock("@/client/hooks", () => ({ useSelfId: () => mockMe }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }), appearance: {} }) }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("@/ui/Avatar", () => ({ Avatar: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useIsFocused: () => true }));
const mockRouter = jest.requireMock<{ router: { push: jest.Mock; replace: jest.Mock; back: jest.Mock } }>("expo-router").router;
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock("@/ui/app/parts", () => {
  const { View, TextInput } = jest.requireActual("react-native");
  return {
    ScreenHeader: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    RowGroup: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    SearchField: (p: { value: string; onChange: (v: string) => void; testID?: string }) => <TextInput testID={p.testID} value={p.value} onChangeText={p.onChange} />,
  };
});

const TEAM = (extra: Partial<Team> = {}): Team => ({
  _id: "T1",
  name: "Zrzur Falcons",
  tag: "ZRZ",
  description: "We play FC every evening.",
  games: ["EA SPORTS FC", "Rocket League"],
  region: "Levant",
  languages: ["ar", "en"],
  captain: "cap",
  recruiting: { open: true, games: [], note: "Need a keeper", questions: ["Which position?"] },
  record: { tournaments: 4, wins: 1, matches_won: 9, matches_lost: 3 },
  trophies: [{ tournament: "TR1", server: "S1", placed: 1, at: "2026-11-20T00:00:00Z", name: "Winter Cup" }],
  member_count: 2,
  perks: { plus: false, team_members: 10 },
  ...extra,
});
const MEMBERS = {
  members: [
    { team: "T1", user: "co", role: "CoCaptain", joined_at: 2 },
    { team: "T1", user: "cap", role: "Captain", joined_at: 1 },
  ],
  users: [
    { _id: "cap", username: "sara", display_name: "Sara" },
    { _id: "co", username: "omar", display_name: "Omar" },
  ],
};

const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
const settle = () => act(async () => undefined);

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
beforeEach(() => {
  resetTeams();
  jest.clearAllMocks();
  mockMe = "me";
  mockApi.fetchTeam.mockImplementation(async () => TEAM());
  mockApi.fetchMembers.mockImplementation(async () => MEMBERS);
  mockApi.myRequests.mockImplementation(async () => ({ requests: [], teams: [], users: [] }));
  mockApi.teamRequests.mockImplementation(async () => ({ requests: [], users: [] }));
});

describe("team rules", () => {
  it("takes 2 to 4 capitals, Arabic letters or digits as a tag", () => {
    for (const tag of ["ZRZ", "AB", "A1B2", "زرز"]) expect(TAG_PATTERN.test(tag)).toBe(true);
    for (const tag of ["A", "ABCDE", "ab", "Z-R"]) expect(TAG_PATTERN.test(tag)).toBe(false);
    expect(normaliseTag(" zr z ")).toBe("ZRZ");
  });
  it("names the first problem of a draft and sends only the base fields", () => {
    const draft = { name: "Falcons", tag: "FLC", description: " ", games: ["FC"], languages: ["ar"] };
    expect(draftProblem(draft)).toBeUndefined();
    expect(draftProblem({ ...draft, name: "F" })).toBe("name");
    expect(draftProblem({ ...draft, tag: "F" })).toBe("tag");
    expect(createBody(draft)).toEqual({ name: "Falcons", tag: "FLC", games: ["FC"], languages: ["ar"] });
  });
  it("puts the captain first, then co-captains, then who came first", () => {
    const sorted = sortMembers([
      { role: "Member" as const, joined_at: 5, user: "m2" },
      { role: "CoCaptain" as const, joined_at: 9, user: "c" },
      { role: "Member" as const, joined_at: 2, user: "m1" },
      { role: "Captain" as const, joined_at: 7, user: "cap" },
    ]);
    expect(sorted.map((m) => m.user)).toEqual(["cap", "c", "m1", "m2"]);
  });
  it("fills what the server left out and lists featured teams first", () => {
    const team = teamOf({ _id: "T", name: "N", tag: "TG" });
    expect(team.games).toEqual([]);
    expect(team.record.wins).toBe(0);
    expect(recruitingOrder([TEAM({ _id: "a" }), TEAM({ _id: "b", featured: true })]).map((x) => x._id)).toEqual(["b", "a"]);
  });
});

describe("the tag beside names", () => {
  it("reads shown_team from users the SDK takes in and from the gateway", () => {
    const seen: string[] = [];
    const on = jest.fn();
    const client = {
      users: {
        getOrCreate: (id: string) => {
          seen.push(id);
          return { id };
        },
        hydrateIfNotHas: (id: string) => {
          seen.push(id);
          return undefined;
        },
      },
      events: { on },
    };
    attachTeams(client as never);
    attachTeams(client as never);
    (client.users.getOrCreate as (id: string, data: unknown) => unknown)("u1", { _id: "u1", shown_team: { id: "T1", tag: "ZRZ" } });
    (client.users.hydrateIfNotHas as (id: string, data: unknown) => unknown)("u2", { _id: "u2", shown_team: { id: "T2", tag: "FLC" } });
    expect(seen).toEqual(["u1", "u2"]);
    expect(shownTeamOf("u1")?.tag).toBe("ZRZ");
    expect(shownTeamOf("u2")?.tag).toBe("FLC");
    expect(on).toHaveBeenCalledTimes(1);
  });

  it("shows, renames and drops the tag with the team's events", async () => {
    noteUser({ _id: "u1", shown_team: { id: "T1", tag: "ZRZ" } });
    const view = await render(wrap(<TeamTag userId="u1" />));
    expect(view.getByText("ZRZ")).toBeTruthy();
    expect(view.getByLabelText("Team tag ZRZ")).toBeTruthy();

    await act(async () => void readTeamEvent({ type: "TeamUpdate", ...TEAM({ tag: "FLC" }) }));
    expect(view.getByText("FLC")).toBeTruthy();

    // someone else joining changes nothing; u1 leaving drops the tag
    await act(async () => void readTeamEvent({ type: "TeamMemberUpdate", team: "T1", user: "u9", member: { role: "Member" } }));
    expect(view.getByText("FLC")).toBeTruthy();
    await act(async () => void readTeamEvent({ type: "TeamMemberUpdate", team: "T1", user: "u1" }));
    expect(view.queryByText("FLC")).toBeNull();

    await act(async () => void readTeamEvent({ type: "UserUpdate", id: "u1", data: { shown_team: { id: "T1", tag: "FLC" } } }));
    expect(view.getByText("FLC")).toBeTruthy();
    await act(async () => void readTeamEvent({ type: "TeamDelete", id: "T1" }));
    expect(view.queryByText("FLC")).toBeNull();
  });

  it("reads left to right inside Arabic and opens the team", async () => {
    noteUser({ _id: "u1", shown_team: { id: "T1", tag: "ZRZ" } });
    const view = await render(wrap(<TeamTag userId="u1" />));
    expect(view.getByText("ZRZ").props.style).toEqual(expect.arrayContaining([expect.objectContaining({ writingDirection: "ltr" })]));
    await fireEvent.press(view.getByLabelText("Team tag ZRZ"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/team/[id]", params: { id: "T1" } });
  });
});

describe("a team's page", () => {
  it("shows the team, its record, trophies and roster, captain first", async () => {
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    expect(view.getByTestId("team-name").props.children).toBe("Zrzur Falcons");
    expect(view.getByText("ZRZ")).toBeTruthy();
    expect(view.getByTestId("team-member-count").props.children).toBe("2 of 10 members · Levant");
    expect(view.getByTestId("team-record-tournaments").props.children).toBe("4");
    expect(view.getByText("Winter Cup")).toBeTruthy();
    expect(view.getByText("Need a keeper")).toBeTruthy();
    const rows = view.getAllByTestId(/^team-member-(cap|co)$/).map((r) => r.props.testID);
    expect(rows).toEqual(["team-member-cap", "team-member-co"]);
  });

  it("lets an outsider apply once every question has an answer", async () => {
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-apply"));
    const send = view.getByTestId("team-apply-send");
    await fireEvent.press(send);
    expect(mockApi.apply).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByTestId("team-apply-answer-0"), "Goalkeeper");
    await fireEvent.press(view.getByTestId("team-apply-send"));
    await settle();
    expect(mockApi.apply).toHaveBeenCalledWith(mockClient, "T1", "", ["Goalkeeper"]);
  });

  it("turns a pending invite into Join and Decline", async () => {
    mockApi.myRequests.mockImplementation(async () => ({ requests: [{ _id: "R2", team: "T1", user: "me", kind: "Invite", by: "cap", status: "Pending", answers: [] }], teams: [], users: [] }));
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    expect(view.queryByTestId("team-apply")).toBeNull();
    await fireEvent.press(view.getByTestId("team-join"));
    await settle();
    expect(mockApi.acceptInvite).toHaveBeenCalledWith(mockClient, "R2");
  });

  it("gives a co-captain the team chat, Manage and Leave, but not Edit or Report", async () => {
    mockMe = "co";
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ chat: "G1" }));
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    expect(view.queryByTestId("team-edit")).toBeNull();
    expect(view.queryByTestId("team-report")).toBeNull();
    await fireEvent.press(view.getByTestId("team-chat"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/channel/[id]", params: { id: "G1" } });
    await fireEvent.press(view.getByTestId("team-manage"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/team-manage/[id]", params: { id: "T1" } });
    // Leave asks twice
    await fireEvent.press(view.getByTestId("team-leave"));
    expect(mockApi.removeMember).not.toHaveBeenCalled();
    await fireEvent.press(view.getByTestId("team-leave"));
    await settle();
    expect(mockApi.removeMember).toHaveBeenCalledWith(mockClient, "T1", "co");
  });
});

describe("my teams", () => {
  it("answers invites and withdraws applications", async () => {
    mockApi.myRequests.mockImplementation(async () => ({
      requests: [
        { _id: "R1", team: "T1", user: "me", kind: "Invite", by: "cap", status: "Pending", answers: [] },
        { _id: "R2", team: "T2", user: "me", kind: "Application", by: "me", status: "Pending", answers: [] },
      ],
      teams: [TEAM(), TEAM({ _id: "T2", name: "Desert Hawks", tag: "DH" })],
      users: [{ _id: "cap", username: "sara", display_name: "Sara" }],
    }));
    const view = await render(wrap(<MyTeamsScreen />));
    await settle();
    expect(view.getByText("Invited by Sara")).toBeTruthy();
    expect(view.getByTestId("my-teams-empty")).toBeTruthy();
    await fireEvent.press(view.getByTestId("my-teams-decline-R1"));
    await settle();
    expect(mockApi.declineInvite).toHaveBeenCalledWith(mockClient, "R1");
    await fireEvent.press(view.getByTestId("my-teams-withdraw-R2"));
    await settle();
    expect(mockApi.withdraw).toHaveBeenCalledWith(mockClient, "R2");
  });
});

describe("Discover's teams", () => {
  it("lists recruiting teams and filters by region", async () => {
    mockApi.discoverTeams.mockImplementation(async () => ({ teams: [TEAM()] }));
    const view = await render(wrap(<DiscoverTeams />));
    await settle();
    expect(view.getByTestId("discover-team-T1")).toBeTruthy();
    await fireEvent.press(view.getByTestId("discover-teams-region-Gulf"));
    await settle();
    expect(mockApi.discoverTeams).toHaveBeenLastCalledWith(mockClient, { region: "Gulf" });
  });
});

describe("creating a team", () => {
  it("checks the draft, then creates it and opens it", async () => {
    const view = await render(wrap(<TeamCreateScreen />));
    await fireEvent.press(view.getByTestId("team-create-submit"));
    await settle();
    expect(mockApi.createTeam).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByTestId("team-create-name"), "Zrzur Falcons");
    await fireEvent.changeText(view.getByTestId("team-create-tag"), "zrz");
    expect(view.getByTestId("team-create-preview")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-create-region-Levant"));
    await fireEvent.press(view.getByTestId("team-create-submit"));
    await settle();
    expect(mockApi.createTeam).toHaveBeenCalledWith(mockClient, expect.objectContaining({ name: "Zrzur Falcons", tag: "ZRZ", region: "Levant" }));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/team/[id]", params: { id: "NEW" } });
  });
});

describe("the team page for others and the captain", () => {
  it("lets an outsider report the team", async () => {
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-report"));
    expect(view.getByText("report-open")).toBeTruthy();
  });
  it("gives the captain Edit, and shows the trophy's tournament and server", async () => {
    mockMe = "cap";
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ trophies: [{ tournament: "TR1", server: "S1", placed: 2, at: "2026-11-20T00:00:00Z", tournament_name: "Spring Cup", server_name: "Zrzur HQ" }] }));
    const view = await render(wrap(<TeamScreen teamId="T1" />));
    await settle();
    expect(view.getByText("Spring Cup")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-edit"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/team-edit/[id]", params: { id: "T1" } });
  });
});

describe("the leaders' rules", () => {
  it("let the captain do everything to others, a co-captain only remove members", () => {
    expect(memberActions("Captain", "Member")).toEqual({ promote: true, demote: false, handOver: true, remove: true });
    expect(memberActions("Captain", "CoCaptain")).toEqual({ promote: false, demote: true, handOver: true, remove: true });
    expect(memberActions("CoCaptain", "Member")).toEqual({ promote: false, demote: false, handOver: false, remove: true });
    expect(memberActions("CoCaptain", "CoCaptain").remove).toBe(false);
    expect(memberActions("Captain", "Captain").remove).toBe(false);
  });
  it("send only what changed, and remove what was cleared", () => {
    const team = TEAM({ tag_colour: "#E0195F" });
    const draft = { name: "Zrzur Falcons", tag: "ZRZ", description: "", games: team.games, region: undefined, languages: team.languages };
    const look = { ...lookDraftOf(team), tagColour: "", open: false };
    expect(editChanges(team, draft, look, { logo: "L1" })).toEqual({
      logo: "L1",
      recruiting: { open: false, note: "Need a keeper", questions: ["Which position?"] },
      remove: ["Description", "Region", "TagColour"],
    });
  });
});

describe("managing a team", () => {
  beforeEach(() => {
    mockMe = "cap";
    mockApi.fetchMembers.mockImplementation(async () => ({
      members: [
        { team: "T1", user: "cap", role: "Captain", joined_at: 1 },
        { team: "T1", user: "m1", role: "Member", joined_at: 2 },
      ],
      users: [
        { _id: "cap", username: "sara", display_name: "Sara" },
        { _id: "m1", username: "omar", display_name: "Omar" },
      ],
    }));
  });

  it("makes a co-captain and removes, asking twice where it can't be undone", async () => {
    const view = await render(wrap(<TeamManageScreen teamId="T1" />));
    await settle();
    expect(view.getByTestId("team-manage-feather-hint")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-manage-member-m1"));
    await fireEvent.press(view.getByTestId("team-manage-promote-m1"));
    await settle();
    expect(mockApi.setRole).toHaveBeenCalledWith(mockClient, "T1", "m1", "CoCaptain");
    // the row stays open after a change
    await fireEvent.press(view.getByTestId("team-manage-remove-m1"));
    expect(mockApi.removeMember).not.toHaveBeenCalled();
    await fireEvent.press(view.getByTestId("team-manage-remove-m1"));
    await settle();
    expect(mockApi.removeMember).toHaveBeenCalledWith(mockClient, "T1", "m1");
  });

  it("invites a friend with a message and cancels a sent invite", async () => {
    mockApi.teamRequests.mockImplementation(async () => ({ requests: [{ _id: "R9", team: "T1", user: "x1", kind: "Invite", by: "cap", status: "Pending", answers: [] }], users: [{ _id: "x1", username: "karim", display_name: "Karim" }] }));
    const view = await render(wrap(<TeamManageScreen teamId="T1" />));
    await settle();
    // friends are offered before any search
    expect(view.getByTestId("team-manage-offer-f1")).toBeTruthy();
    await fireEvent.changeText(view.getByTestId("team-manage-invite-message"), "Join us");
    await fireEvent.press(view.getByTestId("team-manage-invite-f1"));
    await settle();
    expect(mockApi.invite).toHaveBeenCalledWith(mockClient, "T1", "f1", "Join us");
    await fireEvent.press(view.getByTestId("team-manage-cancel-R9"));
    await settle();
    expect(mockApi.withdraw).toHaveBeenCalledWith(mockClient, "R9");
  });

  it("accepts an application, or refuses it with a reason", async () => {
    mockApi.teamRequests.mockImplementation(async () => ({
      requests: [
        { _id: "A1", team: "T1", user: "x1", kind: "Application", by: "x1", status: "Pending", message: "Hi", answers: ["Keeper"] },
        { _id: "A2", team: "T1", user: "f1", kind: "Application", by: "f1", status: "Pending", answers: ["Striker"] },
      ],
      users: [],
    }));
    const view = await render(wrap(<TeamManageScreen teamId="T1" />));
    await settle();
    expect(view.getByText("Keeper")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-manage-accept-A1"));
    await settle();
    expect(mockApi.acceptApplication).toHaveBeenCalledWith(mockClient, "T1", "A1");
    await fireEvent.changeText(view.getByTestId("team-manage-reason-A2"), "Full for now");
    await fireEvent.press(view.getByTestId("team-manage-refuse-A2"));
    await settle();
    expect(mockApi.refuseApplication).toHaveBeenCalledWith(mockClient, "T1", "A2", "Full for now");
  });

  it("disbands only when the name is typed again", async () => {
    const view = await render(wrap(<TeamManageScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-manage-disband-confirm"));
    expect(mockApi.disbandTeam).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByTestId("team-manage-disband-name"), "zrzur  falcons");
    await fireEvent.press(view.getByTestId("team-manage-disband-confirm"));
    await settle();
    expect(mockApi.disbandTeam).toHaveBeenCalledWith(mockClient, "T1", "zrzur  falcons");
    expect(mockRouter.replace).toHaveBeenCalledWith("/teams");
  });
});

describe("editing a team", () => {
  it("without Feather: the hint instead of banner and colour; saves recruiting", async () => {
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    expect(view.getByTestId("team-edit-feather-hint")).toBeTruthy();
    expect(view.queryByTestId("team-edit-banner")).toBeNull();
    expect(view.queryByTestId("team-edit-colour-none")).toBeNull();
    // the free plan has one question, and it is used
    expect(view.getByTestId("team-edit-questions-hint")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-edit-open"));
    await fireEvent.press(view.getByTestId("team-edit-save"));
    await settle();
    expect(mockApi.editTeam).toHaveBeenCalledWith(mockClient, "T1", { recruiting: { open: false, note: "Need a keeper", questions: ["Which position?"] } });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("with Feather: banner, tag colour and more questions", async () => {
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ perks: { plus: true, team_banner: true, team_questions: 3, team_members: 50 } }));
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    expect(view.getByTestId("team-edit-banner")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-edit-colour-#55DCC8"));
    await fireEvent.press(view.getByTestId("team-edit-question-add"));
    await fireEvent.changeText(view.getByTestId("team-edit-question-1"), "Your rank?");
    await fireEvent.press(view.getByTestId("team-edit-save"));
    await settle();
    expect(mockApi.editTeam).toHaveBeenCalledWith(mockClient, "T1", {
      tag_colour: "#55DCC8",
      recruiting: { open: true, note: "Need a keeper", questions: ["Which position?", "Your rank?"] },
    });
  });
});

describe("the logo size (server cost)", () => {
  const MB = 1024 * 1024;
  it("reads team_logo_size defensively: missing or 0 leaves it to the server", () => {
    expect(logoSizeCap(TEAM({ perks: { plus: false, team_logo_size: MB } }))).toBe(MB);
    expect(logoSizeCap(TEAM({ perks: { plus: false } }))).toBeUndefined();
    expect(logoSizeCap(TEAM({ perks: { plus: true, team_logo_size: 0 } }))).toBeUndefined();
    expect(logoSizeCap(undefined)).toBeUndefined();
    expect(logoTooLarge(MB + 1, MB)).toBe(true);
    expect(logoTooLarge(MB, MB)).toBe(false);
    expect(logoTooLarge(undefined, MB)).toBe(false);
    expect(logoTooLarge(50 * MB, undefined)).toBe(false);
  });

  it("names the limit in the server's error", () => {
    const text = teamErrorText("TeamLogoTooLarge", { max: MB, plus_max: 8 * MB });
    expect(text && i18n._(text)).toBe("This logo is too large. A team logo can be at most 1 MB.");
    const bare = teamErrorText("TeamLogoTooLarge", {});
    expect(bare && i18n._(bare)).toBe("This logo is too large.");
  });

  it("refuses a logo over the cap before it uploads, with the Feather hint", async () => {
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ perks: { plus: false, team_logo_size: MB } }));
    mockPicker.mockResolvedValueOnce(picked(3 * MB));
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-edit-logo"));
    await settle();
    expect(view.getByText("This logo is 3 MB. A team logo can be at most 1 MB.")).toBeTruthy();
    expect(view.getByTestId("team-edit-logo-feather-hint")).toBeTruthy();
    await fireEvent.press(view.getByTestId("team-edit-save"));
    await settle();
    expect(mockApi.uploadTeamFile).not.toHaveBeenCalled();
  });

  it("uploads a logo under the cap, without the size it read", async () => {
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ perks: { plus: false, team_logo_size: MB } }));
    mockPicker.mockResolvedValueOnce(picked(200 * 1024));
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-edit-logo"));
    await settle();
    expect(view.queryByTestId("team-edit-logo-refused")).toBeNull();
    await fireEvent.press(view.getByTestId("team-edit-save"));
    await settle();
    expect(mockApi.uploadTeamFile).toHaveBeenCalledWith(mockClient, "icons", { uri: "file:///logo.png", name: "logo.png", type: "image/png" });
    expect(mockApi.editTeam).toHaveBeenCalledWith(mockClient, "T1", { logo: "FILE" });
  });

  it("without team_logo_size, behaves as before and shows the server's refusal", async () => {
    mockPicker.mockResolvedValueOnce(picked(3 * MB));
    mockApi.editTeam.mockImplementationOnce(async () => {
      throw new AuthError("Unknown", "too large", { type: "TeamLogoTooLarge", body: { type: "TeamLogoTooLarge", max: MB, plus_max: 8 * MB } });
    });
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-edit-logo"));
    await settle();
    expect(view.queryByTestId("team-edit-logo-refused")).toBeNull();
    await fireEvent.press(view.getByTestId("team-edit-save"));
    await settle();
    expect(mockApi.uploadTeamFile).toHaveBeenCalled();
    expect(view.getByText("This logo is too large. A team logo can be at most 1 MB.")).toBeTruthy();
    expect(view.getByTestId("team-edit-logo-feather-hint")).toBeTruthy();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it("a captain with Feather sees no Feather hint", async () => {
    mockApi.fetchTeam.mockImplementation(async () => TEAM({ perks: { plus: true, team_banner: true, team_logo_size: 8 * MB } }));
    mockPicker.mockResolvedValueOnce(picked(9 * MB));
    const view = await render(wrap(<TeamEditScreen teamId="T1" />));
    await settle();
    await fireEvent.press(view.getByTestId("team-edit-logo"));
    await settle();
    expect(view.getByText("This logo is 9 MB. A team logo can be at most 8 MB.")).toBeTruthy();
    expect(view.queryByTestId("team-edit-logo-feather-hint")).toBeNull();
  });
});

describe("the team tag setting", () => {
  it("shows one of your teams' tags, or none", async () => {
    mockApi.userTeams.mockImplementation(async () => [{ team: TEAM(), role: "Member" }]);
    const view = await render(wrap(<TeamTagSetting />));
    await settle();
    expect(view.getByText("[ZRZ] Zrzur Falcons")).toBeTruthy();
    await fireEvent.press(view.getByTestId("choice-T1"));
    await settle();
    expect(mockApi.setShownTeam).toHaveBeenCalledWith(mockClient, "me", expect.objectContaining({ _id: "T1" }));
  });
});

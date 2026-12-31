import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { ProfileTournaments, useProfileTournaments } from "../ProfileTournaments";

const mockProfile = jest.fn();
jest.mock("../api", () => ({ PAGE: { profile: 30 }, profileTournaments: (...args: unknown[]) => mockProfile(...args) }));
jest.mock("../hooks", () => ({ useTournamentsAvailable: () => true }));
const mockClient = {};
jest.mock("@/client/ClientProvider", () => ({ useClient: () => mockClient }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }), appearance: {} }) }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/ui/profile/parts", () => {
  const { View, Text, Pressable } = jest.requireActual("react-native");
  return {
    useInk: () => new Proxy({}, { get: () => "#000000" }),
    Section: ({ children, title }: { children: ReactNode; title: string }) => (
      <View>
        <Text>{title}</Text>
        {children}
      </View>
    ),
    Chip: ({ children, testID, onPress }: { children: ReactNode; testID?: string; onPress?: () => void }) => (
      <Pressable testID={testID} onPress={onPress}>
        {children}
      </Pressable>
    ),
    ChipText: ({ children }: { children: string }) => <Text>{children}</Text>,
  };
});

const entry = (id: string, status: string) => ({
  tournament: { _id: id, server: "S1", name: `Cup ${id}`, game: { name: "Chess" }, team_size: 1, status: "Finished" },
  participant: { _id: `P${id}`, name: "Me", status },
  champion: status === "Registered",
});

function Probe({ user }: { user: string }) {
  const data = useProfileTournaments(user, true);
  return data ? <ProfileTournaments data={data} first /> : null;
}

const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));

describe("tournaments on a profile", () => {
  it("shows trophies first, then the other tournaments played", async () => {
    const won = entry("A", "Registered");
    mockProfile.mockResolvedValue({ entries: [won, entry("B", "Eliminated")], trophies: [won] });
    const view = await render(wrap(<Probe user="u1" />));
    await act(async () => undefined);
    expect(view.getByTestId("profile-trophy-A")).toBeTruthy();
    expect(view.queryByTestId("profile-tournament-A")).toBeNull();
    expect(view.getByTestId("profile-tournament-B")).toHaveTextContent(/Chess/);
  });

  it("draws nothing for someone without tournaments, or when the server refuses", async () => {
    mockProfile.mockResolvedValue({ entries: [], trophies: [] });
    const empty = await render(wrap(<Probe user="u2" />));
    await act(async () => undefined);
    expect(empty.toJSON()).toBeNull();
    mockProfile.mockRejectedValue({ type: "NotFound" });
    const refused = await render(wrap(<Probe user="u3" />));
    await act(async () => undefined);
    expect(refused.toJSON()).toBeNull();
  });
});

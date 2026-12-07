import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { DiscoverTournaments } from "../DiscoverTournaments";

const mockList = jest.fn(async (_c: unknown, _q: unknown) => [] as unknown[]);
jest.mock("../api", () => ({
  discoverSummary: async () => ({ starting_today: 2, open_registration: 5, live_now: 1 }),
  discoverTournaments: (c: unknown, q: unknown) => mockList(c, q),
}));
const mockClient = {};
jest.mock("@/client/ClientProvider", () => ({ useClient: () => mockClient }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }), appearance: {} }) }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("@/ui/kit/Skeleton", () => ({ SkeletonRows: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/voice/call", () => ({ call: { join: jest.fn() }, callStore: { get: () => ({}), subscribe: () => () => undefined } }));
jest.mock("@/ui/app/parts", () => {
  const { View, TextInput } = jest.requireActual("react-native");
  return {
    RowGroup: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    SearchField: (p: { value: string; onChange: (v: string) => void; testID?: string }) => <TextInput testID={p.testID} value={p.value} onChangeText={p.onChange} />,
  };
});

const T = (id: string, extra: Record<string, unknown> = {}) => ({
  _id: id,
  server: "S1",
  server_name: "Falcon House",
  name: `Cup ${id}`,
  game: { name: "Chess" },
  format: "SingleElimination",
  status: "Registration",
  starts_at: "2099-12-10T18:00:00Z",
  ...extra,
});

const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
beforeEach(() => mockList.mockClear());

describe("Discover › Tournaments", () => {
  it("shows the summary and the public tournaments, marking live commentary", async () => {
    mockList.mockImplementation(async () => [T("A"), T("B", { status: "Running", commentary: { enabled: true, commentators: ["u"] } })]);
    const view = await render(wrap(<DiscoverTournaments />));
    await act(async () => undefined);
    expect(view.getByTestId("discover-tournaments-open")).toHaveTextContent("5");
    expect(view.getByTestId("discover-tournament-A")).toBeTruthy();
    expect(view.getByTestId("discover-tournament-commentary-B")).toBeTruthy();
    expect(view.queryByTestId("discover-tournament-commentary-A")).toBeNull();
  });

  it("filters by status and region", async () => {
    mockList.mockImplementation(async () => []);
    const view = await render(wrap(<DiscoverTournaments />));
    await act(async () => undefined);
    expect(view.getByTestId("discover-tournaments-empty")).toBeTruthy();
    await fireEvent.press(view.getByTestId("discover-tournaments-status-Running"));
    await fireEvent.press(view.getByTestId("discover-tournaments-region-Gulf"));
    await act(async () => undefined);
    expect(mockList).toHaveBeenLastCalledWith({}, { status: "Running", region: "Gulf" });
  });
});

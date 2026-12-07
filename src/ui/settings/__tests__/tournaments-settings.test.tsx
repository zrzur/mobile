import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { keepServerList, keepSettings, resetTournamentStore } from "@/ui/tournaments/store";

import { settingsBody, TournamentsSettingsPage } from "../server/TournamentsSettings";

const mockSave = jest.fn(async (_c: unknown, server: string, value: unknown) => {
  const { keepSettings: keep } = jest.requireActual("@/ui/tournaments/store");
  keep(server, value);
  return value;
});
jest.mock("@/ui/tournaments/api", () => ({
  fetchSettings: jest.fn(async () => null),
  fetchServerTournaments: jest.fn(async () => []),
  saveSettings: (...args: unknown[]) => mockSave(...(args as [unknown, string, unknown])),
}));
let mockPerks: Record<string, unknown> | null = null;
jest.mock("@/ui/server/perks", () => ({ ...jest.requireActual("@/ui/server/perks"), usePerks: () => mockPerks }));
jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));
jest.mock("@/client/hooks", () => ({ useFields: (target: unknown, pick: (t: unknown) => unknown) => (target ? pick(target) : undefined) }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }), appearance: {} }) }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("@/ui/tournaments/PeopleField", () => ({ PeopleField: () => null }));
jest.mock("@/ui/app/parts", () => {
  const { View } = jest.requireActual("react-native");
  return { RowGroup: ({ children }: { children: ReactNode }) => <View>{children}</View> };
});
jest.mock("@/ui/kit/Select", () => ({ Select: () => null }));
jest.mock("../parts", () => {
  const { View, Pressable, Text } = jest.requireActual("react-native");
  return {
    SettingsPage: ({ children, footer }: { children: ReactNode; footer?: ReactNode }) => (
      <View>
        {children}
        {footer}
      </View>
    ),
    SettingsSection: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    ControlRow: ({ control }: { control: ReactNode }) => <View>{control}</View>,
    Toggle: (p: { value: boolean; onChange: (v: boolean) => void; testID?: string }) => (
      <Pressable testID={p.testID} accessibilityState={{ checked: p.value }} onPress={() => p.onChange(!p.value)} />
    ),
    InlineError: ({ message }: { message?: string }) => (message ? <Text>{message}</Text> : null),
    SaveBar: (p: { dirty: boolean; onSave: () => void }) => (p.dirty ? <Pressable testID="save-changes" onPress={p.onSave} /> : null),
    ConfirmDialog: (p: { visible: boolean; text?: string; onConfirm: () => Promise<void>; onClose: () => void }) =>
      p.visible ? (
        <View testID="confirm">
          <Text>{p.text}</Text>
          <Pressable testID="confirm-yes" onPress={() => void p.onConfirm().then(p.onClose)} />
        </View>
      ) : null,
  };
});
jest.mock("../server/controls", () => {
  const { Text } = jest.requireActual("react-native");
  return { FieldLabel: ({ children }: { children: string }) => <Text>{children}</Text> };
});

const server = { id: "S1", havePermission: () => true, channels: [], orderedRoles: [] } as never;
const wrap = (node: ReactNode) => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
const T = (id: string, status: string) => ({ _id: id, server: "S1", name: id, status }) as never;

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
beforeEach(() => {
  resetTournamentStore();
  mockSave.mockClear();
  mockPerks = null;
});

describe("Server settings › Tournaments", () => {
  it("turns tournaments on at once", async () => {
    keepSettings("S1", null);
    const view = await render(wrap(<TournamentsSettingsPage server={server} />));
    await fireEvent.press(view.getByTestId("tournaments-switch"));
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledWith({}, "S1", { enabled: true, referees: [], public_by_default: false });
    expect(view.getByTestId("tournaments-public")).toBeTruthy();
  });

  it("asks before turning off while tournaments are not over", async () => {
    keepSettings("S1", { enabled: true, referees: [], public_by_default: true });
    keepServerList("S1", [T("A", "Running"), T("B", "Finished")]);
    const view = await render(wrap(<TournamentsSettingsPage server={server} />));
    await fireEvent.press(view.getByTestId("tournaments-switch"));
    expect(mockSave).not.toHaveBeenCalled();
    expect(view.getByTestId("confirm")).toHaveTextContent(/1 tournament is not over/);
    await fireEvent.press(view.getByTestId("confirm-yes"));
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledWith({}, "S1", { enabled: false, referees: [], public_by_default: true });
  });

  it("saves the defaults with the save bar", async () => {
    keepSettings("S1", { enabled: true, referees: [], public_by_default: false });
    const view = await render(wrap(<TournamentsSettingsPage server={server} />));
    expect(view.queryByTestId("save-changes")).toBeNull();
    await fireEvent.press(view.getByTestId("tournaments-public"));
    await fireEvent.press(view.getByTestId("save-changes"));
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledWith({}, "S1", { enabled: true, referees: [], public_by_default: true });
  });

  it("locks more default referees below level 3", async () => {
    mockPerks = { level: 0, tournament_referees: 1 };
    keepSettings("S1", { enabled: true, referees: [], public_by_default: false });
    const view = await render(wrap(<TournamentsSettingsPage server={server} />));
    expect(view.getByTestId("tournaments-referees-lock")).toBeTruthy();
  });

  it("sends only the fields that are set", () => {
    expect(settingsBody(true, { announce: "C1", participantRole: "", championRole: "R1", referees: ["u"], publicByDefault: false })).toEqual({
      enabled: true,
      announce_channel: "C1",
      champion_role: "R1",
      referees: ["u"],
      public_by_default: false,
    });
  });
});

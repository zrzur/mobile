import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { fireEvent, render } from "@testing-library/react-native";

import { DesignPickerSheet } from "../lookShelf";

const mockList = jest.fn();
const mockDetails = jest.fn();
jest.mock("@/ui/designs/api", () => ({ communityApi: { list: (...a: unknown[]) => mockList(...a), details: (...a: unknown[]) => mockDetails(...a) } }));
const mockClient = {};
jest.mock("@/client/ClientProvider", () => ({ useClient: () => mockClient }));
jest.mock("@/ui/invite/media", () => ({ useCdn: () => "https://cdn.test" }));
jest.mock("@/ui/designs/parts", () => ({ Decorated: ({ children }: { children: unknown }) => children }));
jest.mock("@/ui/Avatar", () => ({ Avatar: () => null }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }) }) }));
jest.mock("../profile-look", () => {
  const { Pressable, Text, View } = jest.requireActual("react-native");
  return {
    LookPickerSheet: (p: { items: { id: string; label: string }[]; loading?: boolean; onApply: (id?: string) => void; extra: unknown }) => (
      <View>
        {p.loading ? <Text>loading</Text> : null}
        {p.items.map((item) => (
          <Pressable key={item.id} testID={`pick-${item.id}`} onPress={() => p.onApply(item.id)}>
            <Text>{item.label}</Text>
          </Pressable>
        ))}
        {p.extra as never}
      </View>
    ),
  };
});
jest.mock("../../parts", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return { SmallButton: (p: { label: string; onPress: () => void; testID?: string }) => <Pressable testID={p.testID} onPress={p.onPress}><Text>{p.label}</Text></Pressable> };
});

const item = (id: string, name: string) => ({ _id: id, kind: "Decoration", name, creator_id: "u", file: { _id: `file-${id}` }, status: "Published", popularity: 1 });

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));

it("offers the popular creators' designs and picks one with its image", async () => {
  mockList.mockResolvedValue({ items: [item("1", "Moon ring"), item("2", "Leaf crown")], creators: [] });
  const onApply = jest.fn();
  const onSeeAll = jest.fn();
  const view = await render(
    <I18nProvider i18n={i18n}>
      <DesignPickerSheet kind="decorations" testID="d" title="t" searchLabel="s" noneLabel="None" emptyText="e" value={undefined} file={undefined} onApply={onApply} onSeeAll={onSeeAll} onClose={() => {}} />
    </I18nProvider>,
  );
  await view.findByTestId("pick-c:2");
  expect(mockList).toHaveBeenCalledWith(expect.anything(), "decorations", expect.objectContaining({ sort: "popular" }));
  await fireEvent.press(view.getByTestId("pick-c:2"));
  expect(onApply).toHaveBeenCalledWith({ ref: "c:2", file: "file-2" });
  await fireEvent.press(view.getByTestId("d-all"));
  expect(onSeeAll).toHaveBeenCalled();
  await view.unmount();
});

it("keeps the design worn now first, by its name, even when it is not popular", async () => {
  mockList.mockResolvedValue({ items: [item("1", "Moon ring")], creators: [] });
  mockDetails.mockResolvedValue({ item: item("9", "My own ring") });
  const view = await render(
    <I18nProvider i18n={i18n}>
      <DesignPickerSheet kind="nameplates" title="t" searchLabel="s" noneLabel="None" emptyText="e" value="c:9" file="file-9" onApply={() => {}} onSeeAll={() => {}} onClose={() => {}} />
    </I18nProvider>,
  );
  expect(await view.findByText("My own ring")).toBeTruthy();
});

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { render } from "@testing-library/react-native";

import { CommandPicker } from "../CommandPicker";

jest.mock("@/ui/kit", () => {
  const { Text } = jest.requireActual("react-native");
  return { AText: Text };
});
jest.mock("@/ui/Avatar", () => ({ Avatar: () => null }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("../../Suggestions", () => ({ BuiltinMark: () => null, useBuiltinDetail: () => () => "detail" }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }) }) }));

it("draws with bots and built-ins", async () => {
  const load = {
    status: "ready",
    list: {
      applications: [{ _id: "A", username: "melzo" }, { _id: "B", username: "haris" }],
      commands: [
        { _id: "1", application_id: "A", name: "play", type: "ChatInput", description: "Play" },
        { _id: "2", application_id: "B", name: "about", type: "ChatInput", description: "About" },
      ],
    },
  } as never;
  i18n.loadAndActivate({ locale: "en", messages: {} });
  const view = await render(<I18nProvider i18n={i18n}><CommandPicker load={load} query="" onPick={() => {}} builtins={[{ name: "shrug", face: "x" } as never]} onPickBuiltin={() => {}} /></I18nProvider>);
  expect(view.getByTestId("command-picker")).toBeTruthy();
});

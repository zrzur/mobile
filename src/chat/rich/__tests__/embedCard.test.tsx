import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { TextEmbedCard } from "../Embed";

jest.mock("@/chat/MessageContent", () => ({ MessageContent: () => null }));
jest.mock("@/ui/Icon", () => ({ Icon: () => null }));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("../media", () => ({ FreeImage: () => null, LazyVideo: () => null, SizedImage: () => null, Thumb: () => null }));
jest.mock("../parts", () => {
  const { Text } = jest.requireActual("react-native");
  return { BOX_RADIUS: 8, RText: Text };
});
jest.mock("@/ui/kit/bidi", () => ({ autoDirStyle: () => undefined }));
jest.mock("../SpecialEmbed", () => ({ SpecialEmbed: () => null }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: new Proxy({}, { get: () => "#000000" }) }) }));

// a GitHub link's card on a phone was a tall empty strip: the card shrank to its
// content while its words' column was flex 1, which Android measured 0 wide
it("a link card takes its full width, not its content's", async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  const embed = {
    type: "Website",
    url: "https://github.com/zrzur/mobile/releases",
    siteName: "GitHub",
    title: "Release v26.3.6 · zrzur/mobile",
    description: "Zrzur Android 26.3.6",
  } as never;
  const view = await render(
    <I18nProvider i18n={i18n}>
      <TextEmbedCard embed={embed} room={300} onOpenLink={() => {}} />
    </I18nProvider>,
  );
  const style = StyleSheet.flatten(view.getByTestId("embed-card").props.style);
  expect(style.width).toBe(300);
});

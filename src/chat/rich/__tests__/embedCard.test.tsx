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
  const { Text, View } = jest.requireActual("react-native");
  return { BOX_RADIUS: 8, STRIPE: 4, RText: Text, StartStripe: ({ colour }: { colour: string }) => <View testID="start-stripe" style={{ backgroundColor: colour }} /> };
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

// a thick border thins out along the card's corner; and a colour that is none stops the drawing
it("the stripe is its own box, in the bot's colour only when it is one", async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  const stripe = async (colour?: string) => {
    const embed = { type: "Text", title: "Now playing", colour } as never;
    const view = await render(
      <I18nProvider i18n={i18n}>
        <TextEmbedCard embed={embed} room={300} onOpenLink={() => {}} />
      </I18nProvider>,
    );
    const card = StyleSheet.flatten(view.getByTestId("embed-card").props.style);
    expect(card.overflow).toBe("hidden");
    expect(card.borderStartWidth).toBeUndefined();
    const colourShown = StyleSheet.flatten(view.getByTestId("start-stripe").props.style).backgroundColor;
    await view.unmount();
    return colourShown;
  };
  expect(await stripe("#E0195F")).toBe("#E0195F");
  expect(await stripe()).toBe("#000000");
  expect(await stripe("linear-gradient(red, blue)")).toBe("#000000");
  expect(await stripe("#12345")).toBe("#000000");
});

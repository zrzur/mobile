import { render } from "@testing-library/react-native";

import { haptics } from "../haptics";
import { activeToastLayer, showToast, ToastLayer } from "../toast";

const calls: { kind: string; text: string; options: { id?: string; toasterId?: string } }[] = [];

jest.mock("sonner-native", () => {
  const record = (kind: string) => (text: string, options: { id?: string; toasterId?: string }) => calls.push({ kind, text, options });
  return {
    toast: Object.assign(record("note"), { success: record("success"), error: record("error"), warning: record("warning"), dismiss: jest.fn() }),
    Toaster: () => null,
  };
});
jest.mock("../haptics", () => ({ haptics: { error: jest.fn() } }));
jest.mock("@/theme/ThemeProvider", () => ({ useTheme: () => ({ palette: jest.requireActual<typeof import("@/theme/palette")>("@/theme/palette").DARK }) }));
jest.mock("@lingui/react", () => ({ useLingui: () => ({ i18n: { locale: "en" } }) }));

beforeEach(() => {
  calls.length = 0;
});

describe("toasts", () => {
  it("go to the layer opened last, and back when it closes", async () => {
    const root = await render(<ToastLayer />);
    const rootLayer = activeToastLayer();
    expect(rootLayer).toBeDefined();

    const sheet = await render(<ToastLayer />);
    const sheetLayer = activeToastLayer();
    expect(sheetLayer).not.toBe(rootLayer);
    showToast("Copied", "success");
    expect(calls[0]).toMatchObject({ kind: "success", text: "Copied", options: { toasterId: sheetLayer } });

    await sheet.unmount();
    showToast("Saved");
    expect(calls[1]).toMatchObject({ kind: "note", options: { toasterId: rootLayer } });
    await root.unmount();
    expect(activeToastLayer()).toBeUndefined();
  });

  it("buzz once for an error and replace the same text instead of stacking", () => {
    showToast("That didn't work", "error");
    showToast("That didn't work", "error");
    expect(haptics.error).toHaveBeenCalledTimes(2);
    expect(calls[0].options.id).toBe(calls[1].options.id);
  });

  it("show nothing for an empty text", () => {
    showToast("");
    expect(calls).toHaveLength(0);
  });
});

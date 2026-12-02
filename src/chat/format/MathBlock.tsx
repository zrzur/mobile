import { useLingui } from "@lingui/react/macro";
import { memo, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { useTheme } from "@/theme/ThemeProvider";

import { KATEX_CDN, katexPage } from "./math";

const SIZE = 16;

/**
 * A `$$ … $$` block (web: rehype-katex display maths), drawn by KaTeX in a
 * small see-through web view that takes the height of the formula. Until it
 * has drawn, and when KaTeX can't load (no network), the formula shows as
 * Unicode text, so it never stays empty.
 */
export const MathBlock = memo(function MathBlock({ tex, fallback }: { tex: string; fallback: string }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const [height, setHeight] = useState(0);
  const [failed, setFailed] = useState(false);
  const html = useMemo(() => katexPage(tex, palette.fg, SIZE), [tex, palette.fg]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const { ok, h } = JSON.parse(event.nativeEvent.data) as { ok: boolean; h: number };
      if (!ok) setFailed(true);
      else if (h > 0) setHeight(h);
    } catch {
      setFailed(true);
    }
  };

  const drawn = height > 0 && !failed;
  return (
    <View testID="math-block" accessible accessibilityLabel={t`Formula: ${fallback}`} style={{ marginVertical: 4 }}>
      {drawn ? null : (
        <Text selectable style={{ color: palette.fg, fontSize: SIZE, fontStyle: "italic", textAlign: "center" }}>
          {fallback}
        </Text>
      )}
      {failed ? null : (
        <WebView
          originWhitelist={["about:blank", KATEX_CDN]}
          source={{ html, baseUrl: KATEX_CDN }}
          onMessage={onMessage}
          onError={() => setFailed(true)}
          // only KaTeX's own files load; a link in the formula opens nothing
          onShouldStartLoadWithRequest={(req) => req.url.startsWith("about:") || req.url.startsWith(KATEX_CDN) || req.url.startsWith("data:")}
          scrollEnabled={false}
          javaScriptEnabled
          style={{ backgroundColor: "transparent", height: drawn ? height : 1, opacity: drawn ? 1 : 0 }}
          containerStyle={drawn ? undefined : { position: "absolute", width: "100%", height: 1 }}
          androidLayerType="hardware"
          setSupportMultipleWindows={false}
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </View>
  );
});

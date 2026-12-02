import { memo, useMemo } from "react";
import { Text, View } from "react-native";

import { monoFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { paragraphSideStyle } from "@/ui/kit/bidi";

import { ansiRuns } from "./ansi";
import { ANSI_BG, ANSI_FG, CODE_COLOURS, FIX_COLOUR } from "./codeColours";
import { highlight } from "./highlight";

/**
 * A fenced code block (web Codeblock): the same dark block in both themes,
 * radius 10, as wide as its lines, always left to right. A block in a
 * language the highlighter knows is coloured (GitHub Dark), ```ansi takes its
 * colour codes and ```fix is yellow; anything else stays plain. Drawn in
 * the code font chosen in Appearance (web: theme.monospaceFont).
 */
export const CodeBlock = memo(function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const { palette } = useTheme();
  const language = lang?.toLowerCase();
  const body = useMemo(() => {
    if (language === "ansi") {
      return ansiRuns(code).map((run, i) =>
        run.fg || run.bg || run.bold || run.underline ? (
          <Text
            key={i}
            style={{
              color: run.fg ? ANSI_FG[run.fg] : undefined,
              backgroundColor: run.bg ? ANSI_BG[run.bg] : undefined,
              fontWeight: run.bold ? "700" : undefined,
              textDecorationLine: run.underline ? "underline" : undefined,
            }}
          >
            {run.text}
          </Text>
        ) : (
          run.text
        ),
      );
    }
    if (language === "fix") return code;
    const tokens = highlight(code, language);
    if (!tokens) return code;
    return tokens.map((token, i) => {
      if (!token.k) return token.v;
      const look = CODE_COLOURS[token.k];
      return (
        <Text key={i} style={{ color: look.color, backgroundColor: look.backgroundColor, fontWeight: look.bold ? "700" : undefined }}>
          {token.v}
        </Text>
      );
    });
  }, [code, language]);

  return (
    <View
      testID="message-codeblock"
      style={{ backgroundColor: palette.codeBg, borderRadius: radius.md, padding: 8, marginVertical: 4, alignSelf: "flex-start", maxWidth: "100%" }}
    >
      <Text selectable style={[{ fontFamily: monoFamily(), fontSize: 13, lineHeight: 19, color: language === "fix" ? FIX_COLOUR : palette.codeFg }, paragraphSideStyle("ltr")]}>
        {body}
      </Text>
    </View>
  );
});

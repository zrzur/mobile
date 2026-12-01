import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, PixelRatio, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { secureStorage } from "@/lib/secureStorage";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, type as typeScale } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { AText, Button, haptics } from "@/ui/kit";
import { directionRuns, paragraphSideStyle } from "@/ui/kit/bidi";
import { MENU_DELAY } from "@/ui/kit/ContextMenu";
import { openExternal } from "@/ui/kit/openLink";
import { readPrefs, SAVE_DATA_DEFAULTS, SAVE_DATA_KEY } from "@/ui/settings/user/userPrefs";

import { humanFileSize } from "../limits";
import { AUTO_LOAD_MAX_BYTES, PREVIEW_LINES, type TextPreview as Preview, decodeText, isWebPageAnswer, previewText } from "../longMessage/textPreview";

/** The preview's text (web TextFile: 13 px on 18 px lines) */
const LINE = typeScale.small;
/** Unfolded, the text scrolls inside a box this tall (web: 480 px) */
const OPEN_MAX_HEIGHT = 480;
const PADDING_V = 8;

/** The code font for left-to-right lines; right-to-left lines in the app's Arabic font, which the code font lacks (web) */
const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

// texts already read, so a row that scrolls back in does not fetch again
const cache = new Map<string, Preview>();

let saveData = { value: false, at: 0 };
async function savingData(): Promise<boolean> {
  if (Date.now() - saveData.at < 10_000) return saveData.value;
  const raw = await secureStorage.get(SAVE_DATA_KEY).catch(() => null);
  saveData = { value: !!readPrefs(raw, SAVE_DATA_DEFAULTS).enabled, at: Date.now() };
  return saveData.value;
}

/** The text in lines that each read in their own direction (web: unicode-bidi: plaintext) */
function Lines({ text, color }: { text: string; color: string }) {
  const runs = useMemo(() => {
    const lines = text.split("\n");
    return directionRuns(lines).map((run) => ({ ...run, text: lines.slice(run.from, run.to).join("\n") }));
  }, [text]);
  return (
    <>
      {runs.map((run) => (
        <Text
          key={run.from}
          selectable
          style={[
            {
              fontFamily: run.dir === "rtl" ? fontFamily("ar") : MONO,
              fontSize: LINE.size,
              lineHeight: LINE.line,
              color,
            },
            paragraphSideStyle(run.dir),
          ]}
        >
          {run.text}
        </Text>
      ))}
    </>
  );
}

/**
 * A text attachment in a message (web: Attachment → FileInfo + TextFile), as
 * Discord shows a long message sent as `message.txt`: the file's name and
 * size with download, its first lines (6), then Expand / Collapse, the
 * number of lines, and when unfolded past what is shown a note to download
 * it. Files up to 512 kB load by themselves, bigger ones (and all while
 * saving data) on a tap. The text is read from the file's own name, not
 * `/original` (see longMessage/textPreview).
 */
export function TextPreview({
  id,
  name,
  size,
  bytes,
  url,
  textUrl,
  width,
  onHold,
}: {
  id: string;
  name?: string;
  /** size as people read it */
  size?: string;
  bytes?: number;
  /** where the file downloads */
  url?: string;
  /** where its text is read */
  textUrl: string;
  width: number;
  onHold?: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [preview, setPreview] = useState<Preview | undefined>(() => cache.get(textUrl));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // a small file loads by itself unless saving data (undefined while that is read)
  const eligible = !!bytes && bytes <= AUTO_LOAD_MAX_BYTES;
  const [auto, setAuto] = useState<boolean | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(textUrl);
      if (!res.ok) throw new Error(String(res.status));
      if (isWebPageAnswer(res.headers.get("content-type"), name)) throw new Error("not the file");
      const next = previewText(decodeText(await res.arrayBuffer()));
      cache.set(textUrl, next);
      if (alive.current) setPreview(next);
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [textUrl, name]);

  useEffect(() => {
    if (cache.has(textUrl) || !eligible) return;
    let live = true;
    void savingData().then((saving) => {
      if (!live) return;
      setAuto(!saving);
      if (!saving) void load();
    });
    return () => {
      live = false;
    };
  }, [textUrl, eligible, load]);

  const scale = Math.max(1, PixelRatio.getFontScale());
  const foldedHeight = PREVIEW_LINES * LINE.line * scale + PADDING_V * 2;
  const count = preview?.lines ?? 0;
  const download = () => url && void openExternal(url);

  return (
    <View testID={`attachment-${id}`} style={{ width, padding: 10, gap: 8, borderRadius: radius.lg, backgroundColor: palette.field }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={name}
        onPress={download}
        onLongPress={onHold}
        delayLongPress={MENU_DELAY}
        style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
      >
        <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
          <Icon name="file-text" size="xxl" color={palette.iconNeutral} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AText autoDir variant="labelTight" weight="medium" color={palette.fg} numberOfLines={1}>
            {name ?? id}
          </AText>
          {size ? (
            <AText variant="caption" color={palette.muted}>
              {size}
            </AText>
          ) : null}
        </View>
        <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="download-simple" size="lg" color={palette.iconMuted} />
        </View>
      </Pressable>
      <View
        testID={`text-preview-${id}`}
        style={{
          borderRadius: radius.sm,
          backgroundColor: palette.frame,
          maxHeight: preview && open ? OPEN_MAX_HEIGHT : foldedHeight,
          overflow: "hidden",
          minHeight: preview ? undefined : 52,
          justifyContent: "center",
        }}
      >
        {preview ? (
          open ? (
            <ScrollView nestedScrollEnabled contentContainerStyle={{ paddingVertical: PADDING_V, paddingHorizontal: 10 }}>
              <Lines text={preview.full} color={palette.fg2} />
            </ScrollView>
          ) : (
            <Pressable
              accessibilityRole="text"
              onLongPress={onHold}
              delayLongPress={MENU_DELAY}
              style={{ paddingVertical: PADDING_V, paddingHorizontal: 10 }}
            >
              <Lines text={preview.head} color={palette.fg2} />
            </Pressable>
          )
        ) : failed ? (
          // the words wrap on a narrow phone; the button stays short (one line ran off both edges)
          <View style={{ alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 8 }}>
            <AText variant="small" color={palette.muted} style={{ textAlign: "center" }}>
              {t`Could not load the file.`}
            </AText>
            <Button variant="ghost" size="sm" label={t`Try again`} onPress={() => void load()} testID={`text-preview-retry-${id}`} />
          </View>
        ) : loading || (eligible && auto !== false) ? (
          <ActivityIndicator color={palette.muted} />
        ) : (
          <View style={{ alignItems: "center", padding: 4 }}>
            <Button variant="primary" size="sm" label={t`Load file (${humanFileSize(bytes ?? 0)})`} onPress={() => void load()} testID={`text-preview-load-${id}`} />
          </View>
        )}
      </View>
      {preview ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8 }}>
          {preview.foldable ? (
            <Pressable
              testID={`text-preview-toggle-${id}`}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => {
                haptics.selection();
                setOpen((value) => !value);
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                marginStart: -6,
                paddingHorizontal: 6,
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                borderRadius: radius.sm,
                backgroundColor: pressed ? palette.navSelected : "transparent",
              })}
            >
              <Icon name={open ? "caret-up" : "caret-down"} size="md" color={palette.fg2} />
              <AText variant="caption" weight="semibold" color={palette.fg2}>
                {open ? t`Collapse` : t`Expand`}
              </AText>
            </Pressable>
          ) : null}
          <AText variant="caption" color={palette.muted} style={{ paddingVertical: preview.foldable ? 0 : 4 }}>
            {t`${plural(count, { one: "# line", other: "# lines" })}`}
          </AText>
          {open && preview.cut ? (
            <AText variant="caption" color={palette.muted}>
              {t`Download the file to read all of it.`}
            </AText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, View } from "react-native";

import { type Animations, type ReduceMotion, useTheme } from "@/theme/ThemeProvider";
import { ACCENTS, type Preset, PRESETS, type PresetId, type ThemeMode, presetById } from "@/theme/presets";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";

import { ControlRow, SettingsPage, SettingsSection, Toggle } from "../parts";
import { useHapticsSetting } from "@/ui/kit/haptics";
import { Slider, StackRow } from "./userParts";
import { Segmented } from "@/ui/kit/Tabs";
import { setAdvancedPrefs, useAdvancedPrefs } from "./advancedPrefs";
import { radius } from "@/theme/tokens";
import { type EmojiStyle, setEmojiStyle, useEmojiStyle } from "@/ui/emoji/emojiStyle";
import { UnicodeEmoji } from "@/ui/emoji/UnicodeEmoji";
import { STRONG_DEVICE } from "@/ui/kit/useMotion";

import { AnimationEditor } from "./AnimationEditor";
import { FontSettings } from "./FontSettings";
import { setLocalPrefs, useLocalPrefs } from "./localPrefs";

/** The emoji the web shows beside its emoji style choice */
const EMOJI_SAMPLE = ["😀", "❤️", "👋🏽", "🎮", "🎉"];

/**
 * Appearance (web: AppearanceMenu), kept on this device. On the phone:
 * theme presets, mode, accent colour, fonts (FontSettings), the emoji
 * style, message text size, the two animation switches and the animation
 * editor for the parts a phone has (AnimationEditor). The web's other
 * layout sliders and saved themes are desktop tools and are left out
 * (spec §12).
 */
export function AppearancePage() {
  const { t } = useLingui();
  const advanced = useAdvancedPrefs();
  const { palette, appearance, setAppearance } = useTheme();
  const [deviceReduce, setDeviceReduce] = useState(false);
  const [haptic, setHaptic] = useHapticsSetting();
  const emojiStyle = useEmojiStyle();
  const { showNameplates } = useLocalPrefs();

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => live && setDeviceReduce(on))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (on) => setDeviceReduce(on));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  const text: Record<PresetId, { name: string; description: string }> = {
    "signature-dark": { name: t`Midnight Pulse`, description: t`Gaming dark: deep midnight panels, Raspberry for actions and Neon Pink for highlights.` },
    graphite: { name: t`Graphite`, description: t`Cool graphite panels for long sessions. Same raspberry actions and pink highlights.` },
    amoled: { name: t`AMOLED`, description: t`Near-black for OLED screens. Soft steps so the eye stays comfortable.` },
    daylight: { name: t`Daylight`, description: t`Clean light surfaces with deep ink text and Raspberry actions.` },
    "high-contrast": { name: t`High Contrast`, description: t`Pure black and white with a bright accent, larger text, clear focus rings and underlined links, for low vision and bright screens.` },
    paper: { name: t`Paper`, description: t`A calm light theme in soft paper tones for bright rooms and daytime reading.` },
    "desert-dawn": { name: t`Desert Dawn`, description: t`A warm dark theme in sand and copper tones, easy on the eyes in the evening.` },
  };

  // the preset in effect: a mode that differs from the saved preset shows its default
  const effective = (() => {
    const saved = presetById(appearance.preset);
    if (saved && (saved.mode === "dark") === palette.dark) return saved.id;
    return palette.dark ? "signature-dark" : "daylight";
  })();
  const accent = appearance.accent ?? presetById(effective)?.accent ?? palette.accent;

  const animationHelp =
    appearance.animations === "off"
      ? t`Nothing moves. This is the default.`
      : appearance.animations === "on"
        ? t`Animations always play, with the settings below.`
        : STRONG_DEVICE
          ? t`Only on strong devices. This device is strong enough, so animations play.`
          : t`Only on strong devices. This device is not strong enough, so animations stay off.`;

  return (
    <SettingsPage title={t`Appearance`} testID="user-appearance">
      <SettingsSection title={t`Theme`}>
        {/* web ThemeLibrary: the theme tiles and Mode share one card */}
        <RowGroup>
          <View accessibilityRole="radiogroup" accessibilityLabel={t`Theme`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 16 }}>
            {PRESETS.map((p) => (
              <ThemeTile key={p.id} preset={p} name={text[p.id].name} description={text[p.id].description} on={p.id === effective} onPress={() => setAppearance({ preset: p.id, mode: p.mode, accent: null })} />
            ))}
          </View>
          <StackRow icon="circle-half" title={t`Mode`}>
            <Segmented<ThemeMode>
              label={t`Mode`}
              value={appearance.mode}
              onChange={(mode) => setAppearance({ mode })}
              options={[
                { value: "dark", label: t`Dark`, icon: "moon" },
                { value: "light", label: t`Light`, icon: "sun" },
                { value: "system", label: t`System`, icon: "monitor" },
              ]}
            />
          </StackRow>
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Colours`}>
        <RowGroup>
          <StackRow first icon="palette" title={t`Accent colour`}>
            <View accessibilityRole="radiogroup" accessibilityLabel={t`Accent colour`} style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {ACCENTS.map((c) => {
                const on = c.toLowerCase() === accent.toLowerCase();
                return (
                  <Pressable
                    key={c}
                    testID={`accent-${c.slice(1)}`}
                    accessibilityRole="radio"
                    accessibilityLabel={t`Accent ${c}`}
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    onPress={() => setAppearance({ accent: c })}
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: on ? c : "transparent" }}>
                      <View style={{ width: 28, height: 28, borderRadius: radius.full, backgroundColor: c, borderWidth: 1, borderColor: palette.borderSoft }} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {/* any colour, as on the web (Custom accent colour): applied once it is a full #RRGGBB */}
            <CustomAccent value={accent} onChange={(c) => setAppearance({ accent: c })} />
          </StackRow>
        </RowGroup>
      </SettingsSection>

      <FontSettings />

      <SettingsSection title={t`Emoji`}>
        <RowGroup>
          <StackRow first icon="smiley" title={t`Emoji style`}>
            {/* web EmojiSample: the emoji in the chosen style */}
            <View testID="emoji-style-sample" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {EMOJI_SAMPLE.map((emoji) => (
                <UnicodeEmoji key={emoji} emoji={emoji} size={24} />
              ))}
            </View>
            <Segmented<EmojiStyle>
              label={t`Emoji style`}
              value={emojiStyle}
              onChange={setEmojiStyle}
              options={[
                { value: "system", label: t`Your device's emoji` },
                { value: "twemoji", label: t`Twitter emoji` },
              ]}
            />
          </StackRow>
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Layout and text`}>
        <RowGroup>
          <StackRow first icon="text-aa" title={t`Message text size`}>
            <Slider
              label={t`Message text size`}
              value={advanced.messageSize}
              min={12}
              max={20}
              step={1}
              valueText={`${advanced.messageSize}px`}
              onChange={(messageSize) => setAdvancedPrefs({ messageSize: Math.round(messageSize) })}
              testID="message-text-size"
            />
          </StackRow>
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Animations`}>
        <RowGroup>
          <StackRow first icon="sparkle" title={t`Use animations`} description={animationHelp}>
            <Segmented<Animations>
              label={t`Use animations`}
              value={appearance.animations}
              onChange={(animations) => setAppearance({ animations })}
              options={[
                { value: "off", label: t`Off` },
                { value: "auto", label: t`Automatic` },
                { value: "on", label: t`On` },
              ]}
            />
          </StackRow>
          {appearance.animations !== "off" ? (
            <StackRow title={t`Reduce motion`} description={`${t`Swaps movement and zoom for short fades.`} ${deviceReduce ? t`Your device asks for less motion.` : t`Your device allows full motion.`}`}>
              <Segmented<ReduceMotion>
                label={t`Reduce motion`}
                value={appearance.reduceMotion}
                onChange={(reduceMotion) => setAppearance({ reduceMotion })}
                options={[
                  { value: "device", label: t`Follow device` },
                  { value: "reduce", label: t`Reduce` },
                  { value: "full", label: t`Full` },
                ]}
              />
            </StackRow>
          ) : null}
        </RowGroup>
        {/* web AnimationSettings: the editor; its status line says when it is not in effect */}
        <View style={{ marginTop: 12 }}>
          <AnimationEditor />
        </View>
      </SettingsSection>

      {/* K44: off on the phone unless the person wants them; kept on this device */}
      <SettingsSection title={t`Nameplates`}>
        <RowGroup>
          <ControlRow
            first
            icon="identification-card"
            title={t`Show nameplates`}
            description={t`The art some people put behind their name in member lists.`}
            control={<Toggle testID="nameplates-toggle" label={t`Show nameplates`} value={showNameplates} onChange={(on) => setLocalPrefs({ showNameplates: on })} />}
          />
        </RowGroup>
      </SettingsSection>

      {Platform.OS !== "web" ? (
        <SettingsSection title={t`Haptics`} description={t`Short vibrations when you switch tabs, flip a switch, swipe a row, open a menu or send a message. Kept on this device.`}>
          <RowGroup>
            <ControlRow first icon="device-mobile" title={t`Haptics`} control={<Toggle testID="haptics-toggle" label={t`Haptics`} value={haptic} onChange={setHaptic} />} />
          </RowGroup>
        </SettingsSection>
      ) : null}
    </SettingsPage>
  );
}

/**
 * One theme tile (web ThemeTile): a tiny window drawn from the preset's own
 * palette (rail, sidebar with the accent bar, chat with a composer), then
 * the name with the accent dots; the one in use has the accent border
 * (design rules: selection is a border, never a check mark).
 */
function ThemeTile({ preset, name, description, on, onPress }: { preset: Preset; name: string; description: string; on: boolean; onPress: () => void }) {
  const { palette } = useTheme();
  const [app, sidebar, chat, raised] = preset.swatches;
  // the hairlines inside the thumbnail follow the preset, not the app theme
  const line = preset.mode === "light" ? "rgba(21,24,32,0.14)" : "rgba(238,241,247,0.14)";
  const bar = (width: `${number}%`, colour = line) => <View style={{ height: 4, width, borderRadius: radius.full, backgroundColor: colour }} />;
  return (
    <Pressable
      testID={`theme-${preset.id}`}
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: 156,
        flexGrow: 1,
        padding: 8,
        gap: 8,
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: on ? palette.accent : pressed ? palette.borderStrong : palette.tonalBorder,
        backgroundColor: pressed ? palette.navHover : "transparent",
      })}
    >
      <View style={{ height: 60, borderRadius: radius.sm, overflow: "hidden", flexDirection: "row", backgroundColor: app, borderWidth: 1, borderColor: line }}>
        <View style={{ width: "12%", backgroundColor: app }} />
        <View style={{ width: "30%", paddingVertical: 8, paddingHorizontal: 4, gap: 4, backgroundColor: sidebar }}>
          <View style={{ height: 4, borderRadius: radius.full, backgroundColor: preset.accent, opacity: 0.85 }} />
          {bar("100%")}
          {bar("100%")}
        </View>
        <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, gap: 4, justifyContent: "flex-end", backgroundColor: chat }}>
          {bar("70%")}
          {bar("45%")}
          <View style={{ height: 8, borderRadius: radius.full, backgroundColor: raised }} />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4, minHeight: 20 }}>
        <AText variant="smallLoose" weight="medium" color={on ? palette.fg : palette.fg2} style={{ flex: 1 }} numberOfLines={1}>
          {name}
        </AText>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {[preset.accent, ...preset.dots].map((c, i) => (
            <View key={i} style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: c }} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

/** A typed accent: the hex field and a dot of the colour; a full #RRGGBB is applied at once */
function CustomAccent({ value, onChange }: { value: string; onChange: (colour: string) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [draft, setDraft] = useState(value);
  // a swatch picked above replaces what was typed (state adjusted while rendering)
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(value);
  }
  const hex = /^#?[0-9a-fA-F]{6}$/.test(draft.trim()) ? `#${draft.trim().replace(/^#/, "")}`.toUpperCase() : undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 }}>
      <View style={{ width: 28, height: 28, borderRadius: radius.full, backgroundColor: hex ?? palette.field, borderWidth: 1, borderColor: palette.borderSoft }} />
      <View style={{ flex: 1 }}>
        <TextField
          label={t`Custom accent colour`}
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            const next = /^#?[0-9a-fA-F]{6}$/.test(text.trim()) ? `#${text.trim().replace(/^#/, "")}`.toUpperCase() : undefined;
            if (next) onChange(next);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          placeholder="#E0195F"
          testID="accent-custom"
        />
      </View>
    </View>
  );
}

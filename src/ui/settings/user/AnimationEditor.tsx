import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import Animated from "react-native-reanimated";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { resetMotion, setAreaEnabled, setAreaPhase, useMotionAreas } from "@/ui/kit/motionPrefs";
import {
  type MotionArea,
  type MotionDirection,
  type MotionEasing,
  type MotionStyle,
  AREA_DEFINITIONS,
  controlsFor,
  DURATION_STEP,
  MAX_DURATION,
  MIN_DURATION,
  MOTION_AREAS,
  MOTION_EASINGS,
  resolveMotion,
} from "@/ui/kit/motionPresets";
import { useMotionStatus, usePreviewMotion } from "@/ui/kit/useMotion";

import { ControlRow, Toggle } from "../parts";
import { PickerSheet, SelectField } from "../server/controls";
import { Slider, StackRow } from "./userParts";

/** Pause between the preview's opening and closing, in ms (web AnimationSettings) */
const PREVIEW_HOLD_MS = 700;
const PREVIEW_REST_MS = 250;

/**
 * Appearance → Animations, the editor (web AnimationSettings): pick a part
 * of the app, then its style, direction, duration and speed curve, with a
 * small preview. One set of controls changes both the opening and the
 * closing (the web's simple view). The settings play only while animations
 * are on and motion is not reduced; the status line says when they do not.
 */
export function AnimationEditor() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const areas = useMotionAreas();
  const { active, reduced } = useMotionStatus();
  const [selected, setSelected] = useState<MotionArea>("popouts");
  const [picker, setPicker] = useState<"style" | "direction" | "easing" | null>(null);

  const areaText: Record<MotionArea, { name: string; description: string }> = {
    servers: { name: t`Switching servers`, description: t`The channel list and page when you open another server.` },
    channels: { name: t`Switching channels`, description: t`The page when you open another channel or conversation.` },
    settings: { name: t`Settings pages`, description: t`Each settings page as it opens.` },
    // the phone's popouts are its bottom sheets
    popouts: { name: t`Popouts`, description: t`Menus and sheets that open from the bottom of the screen.` },
    messages: { name: t`New and deleted messages`, description: t`Messages from others as they arrive, and messages as they are removed.` },
    channelList: { name: t`Channel categories`, description: t`Channel rows when you open or close a category.` },
    modals: { name: t`Dialogs`, description: t`Windows that open on top of the app.` },
    backdrop: { name: t`Dialog background`, description: t`The dimmed page behind a dialog.` },
    panels: { name: t`Side panels`, description: t`Member list, search results and pinned messages.` },
  };
  const styleName: Record<MotionStyle, string> = {
    none: t`None`,
    fade: t`Fade`,
    slide: t`Slide`,
    scale: t`Scale`,
    blur: t`Blur`,
    rise: t`Rise`,
    glide: t`Glide`,
    pop: t`Pop`,
    unfold: t`Unfold`,
  };
  const easingName: Record<MotionEasing, string> = {
    smooth: t`Smooth`,
    settle: t`Soft landing`,
    accelerate: t`Speed up`,
    even: t`Even`,
    bouncy: t`Bouncy`,
    linear: t`Steady`,
  };
  const directionName: Record<MotionDirection, string> = {
    up: t`From below`,
    down: t`From above`,
    start: t`From the start`,
    end: t`From the end`,
  };

  const settings = areas[selected];
  const definition = AREA_DEFINITIONS[selected];
  // the simple view shows the opening's values and changes both
  const value = settings.enter;
  const shows = controlsFor(selected, value, Platform.OS);
  const disabled = !settings.enabled;
  const set = (patch: Parameters<typeof setAreaPhase>[1]) => setAreaPhase(selected, patch);

  /*
   * Live preview: the selected part's opening, then its closing, with the
   * real settings; replays whenever a setting changes (web play()).
   */
  const preview = usePreviewMotion();
  const run = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const play = () => {
    const id = ++run.current;
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    if (!active) {
      preview.play(undefined, "enter", false);
      return;
    }
    const after = (ms: number, fn: () => void) => timers.current.push(setTimeout(() => id === run.current && fn(), ms));
    const enter = preview.play(resolveMotion(settings, "enter"), "enter", reduced);
    after(enter + PREVIEW_HOLD_MS, () => {
      const exit = preview.play(resolveMotion(settings, "exit"), "exit", reduced);
      after(exit + PREVIEW_REST_MS, () => preview.play(resolveMotion(settings, "enter"), "enter", reduced));
    });
  };
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });
  const key = `${selected}|${JSON.stringify(settings)}|${active}|${reduced}`;
  useEffect(() => {
    const timer = setTimeout(() => playRef.current(), 120);
    return () => clearTimeout(timer);
  }, [key]);
  useEffect(
    () => () => {
      run.current += 1;
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  const status = !active
    ? t`Animations are off on this device, so the preview stays still.`
    : reduced
      ? t`Motion is reduced, so the preview shows a short fade.`
      : areaText[selected].description;
  const v = value.duration;

  return (
    <RowGroup>
      <StackRow first icon="sliders-horizontal" title={t`Part of the app`}>
        {/* web AreaPicker: chips, a part that is off says so */}
        <View accessibilityRole="radiogroup" accessibilityLabel={t`Part of the app`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {MOTION_AREAS.map((area) => (
            <Chip
              key={area}
              radio
              testID={`motion-area-${area}`}
              selected={area === selected}
              label={areas[area].enabled ? areaText[area].name : `${areaText[area].name} · ${t`Off`}`}
              onPress={() => setSelected(area)}
            />
          ))}
        </View>
        {/* web Stage: a small drawing of the part that plays its motion */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 112, borderRadius: radius.md, backgroundColor: palette.frame, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          {selected === "backdrop" ? (
            <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: palette.sheetScrim }, preview.style]} />
          ) : null}
          <Animated.View style={[{ width: 160, padding: 12, gap: 8, borderRadius: radius.md, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.borderSoft }, selected === "backdrop" ? null : preview.style]}>
            <View style={{ height: 8, width: "60%", borderRadius: radius.full, backgroundColor: palette.accent }} />
            <View style={{ height: 6, width: "100%", borderRadius: radius.full, backgroundColor: palette.borderStrong }} />
            <View style={{ height: 6, width: "80%", borderRadius: radius.full, backgroundColor: palette.borderStrong }} />
          </Animated.View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <AText variant="small" color={palette.muted} style={{ flex: 1 }} testID="motion-status">
            {status}
          </AText>
          <Button label={t`Play preview`} icon="play" variant="tonal" size="sm" onPress={play} testID="motion-preview" />
        </View>
      </StackRow>

      <ControlRow
        icon="eye"
        title={t`Animate this part`}
        description={areaText[selected].name}
        control={<Toggle testID="motion-enabled" label={t`Animate this part`} value={settings.enabled} onChange={(on) => setAreaEnabled(selected, on)} />}
      />
      <StackRow icon="sparkle" title={t`Style`}>
        <SelectField label={t`Style`} value={styleName[value.style]} onPress={() => setPicker("style")} disabled={disabled} testID="motion-style" />
      </StackRow>
      {shows.direction ? (
        <StackRow icon="compass" title={t`Direction`}>
          <SelectField label={t`Direction`} value={directionName[value.direction]} onPress={() => setPicker("direction")} disabled={disabled} testID="motion-direction" />
        </StackRow>
      ) : null}
      {shows.duration ? (
        <StackRow icon="timer" title={t`Duration`}>
          <Slider
            label={t`Duration`}
            value={v}
            min={MIN_DURATION}
            max={MAX_DURATION}
            step={DURATION_STEP}
            valueText={t`${v} ms`}
            disabled={disabled}
            onChange={(duration) => set({ duration: Math.round(duration) })}
            testID="motion-duration"
          />
        </StackRow>
      ) : null}
      {shows.curve ? (
        <StackRow icon="waveform" title={t`Speed curve`}>
          <SelectField label={t`Speed curve`} value={easingName[value.easing]} onPress={() => setPicker("easing")} disabled={disabled} testID="motion-curve" />
        </StackRow>
      ) : null}
      {/* web Resets */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
        <Button label={t`Reset this part`} icon="arrow-counter-clockwise" variant="ghost" size="sm" onPress={() => resetMotion(selected)} testID="motion-reset" />
        <Button label={t`Reset all animations`} variant="ghost" size="sm" onPress={() => resetMotion()} testID="motion-reset-all" />
      </View>

      <PickerSheet
        visible={picker === "style"}
        title={t`Style`}
        options={definition.styles.map((s) => ({ value: s, label: styleName[s] }))}
        value={value.style}
        onPick={(style) => set({ style })}
        onClose={() => setPicker(null)}
        testID="motion-style-sheet"
      />
      <PickerSheet
        visible={picker === "direction"}
        title={t`Direction`}
        options={definition.directions.map((d) => ({ value: d, label: directionName[d] }))}
        value={value.direction}
        onPick={(direction) => set({ direction })}
        onClose={() => setPicker(null)}
        testID="motion-direction-sheet"
      />
      <PickerSheet
        visible={picker === "easing"}
        title={t`Speed curve`}
        options={MOTION_EASINGS.map((e) => ({ value: e, label: easingName[e] }))}
        value={value.easing}
        onPick={(easing) => set({ easing })}
        onClose={() => setPicker(null)}
        testID="motion-curve-sheet"
      />
    </RowGroup>
  );
}

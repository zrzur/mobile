import { useLingui } from "@lingui/react/macro";
import { type AudioPlayer, createAudioPlayer, RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";

import { callActive, claimPlayback, playback, prepareAudio } from "@/media/playback";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { haptics } from "@/ui/kit/haptics";
import { dbText, levelPercent, MIC_TEST_SECONDS, MIC_TEST_TICK_MS, meterDb, takeLevels } from "@/voice/micTest";

import { ControlRow, SettingsSection } from "../parts";

type Phase = "idle" | "recording" | "ready" | "failed" | "in-call";

const OPTIONS = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, isMeteringEnabled: true };

/** Stop without throwing: the recorder may be released already */
function safeStop(recorder: { stop(): Promise<void> }) {
  try {
    return recorder.stop().catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

/**
 * Microphone test (web: MicTestOptions): record a few seconds, then hear the
 * take as others would, with how loud the background and the voice were.
 * Nothing leaves the device. A phone has no on-device noise filter to
 * compare (the web's RNNoise and DeepFilterNet), so only the take itself.
 * A call holds the microphone: the test waits until it is over.
 */
export function VoiceMicTest() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const recorder = useAudioRecorder(OPTIONS);
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(-100);
  const [take, setTake] = useState<{ uri: string; noise: number; voice: number }>();
  const [playing, setPlaying] = useState(false);
  const levels = useRef<number[]>([]);
  const recording = useRef(false);
  const player = useRef<{ player: AudioPlayer; release: () => void; sub: { remove: () => void } } | undefined>(undefined);

  const stopPlayback = () => {
    const current = player.current;
    player.current = undefined;
    if (!current) return;
    current.sub.remove();
    try {
      current.player.pause();
      current.player.remove();
    } catch {
      // released already
    }
    current.release();
    setPlaying(false);
  };

  const endRecording = async (keep: boolean) => {
    if (!recording.current) return;
    recording.current = false;
    await safeStop(recorder);
    void prepareAudio("record-end");
    const uri = recorder.uri;
    if (keep && uri) {
      setTake({ uri, ...takeLevels(levels.current) });
      setPhase("ready");
    } else setPhase("idle");
  };

  const record = async () => {
    stopPlayback();
    if (callActive()) {
      setPhase("in-call");
      return;
    }
    setTake(undefined);
    setElapsed(0);
    setLevel(-100);
    levels.current = [];
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPhase("failed");
        return;
      }
      playback.pauseCurrent();
      await prepareAudio("record");
      await recorder.prepareToRecordAsync(OPTIONS);
      recorder.record();
      recording.current = true;
      setPhase("recording");
    } catch (error) {
      console.warn("[mic test]", error);
      recording.current = false;
      setPhase("failed");
    }
  };

  // the level about ten times a second; done after MIC_TEST_SECONDS
  useEffect(() => {
    if (phase !== "recording") return;
    const timer = setInterval(() => {
      const status = recorder.getStatus();
      const seconds = status.durationMillis / 1000;
      const db = meterDb(status.metering);
      levels.current.push(db);
      setLevel(db);
      setElapsed(seconds);
      // a phone call or Siri took the microphone: keep what was recorded
      if (!status.isRecording || seconds >= MIC_TEST_SECONDS) void endRecording(levels.current.length > 0);
    }, MIC_TEST_TICK_MS);
    return () => clearInterval(timer);
    // endRecording reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, recorder]);

  // leaving the app stops the test; nothing plays or records on
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "background") return;
      void endRecording(false);
      stopPlayback();
    });
    return () => {
      sub.remove();
      if (recording.current) {
        recording.current = false;
        void safeStop(recorder);
        void prepareAudio("record-end");
      }
      stopPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder]);

  const play = async () => {
    if (playing || !take) {
      stopPlayback();
      return;
    }
    try {
      await prepareAudio("play");
      const next = createAudioPlayer({ uri: take.uri });
      const sub = next.addListener("playbackStatusUpdate", (status) => {
        if (status.didJustFinish) stopPlayback();
      });
      player.current = { player: next, sub, release: claimPlayback(() => stopPlayback()) };
      next.play();
      setPlaying(true);
    } catch (error) {
      console.warn("[mic test] not played", error);
      stopPlayback();
    }
  };

  const left = Math.max(0, Math.ceil(MIC_TEST_SECONDS - elapsed));
  const description =
    phase === "recording"
      ? t`Talk normally, with the noise around you on. ${Math.max(0, Math.ceil(MIC_TEST_SECONDS - elapsed))} s`
      : phase === "failed"
        ? t`The microphone could not be recorded. Check access to it.`
        : phase === "in-call"
          ? t`The microphone test can't run during a call.`
          : t`Records ${MIC_TEST_SECONDS} seconds, then plays it back. It stays on this device.`;

  return (
    <SettingsSection title={t`Microphone test`}>
      <RowGroup>
        <ControlRow
          first
          icon="microphone"
          title={t`Hear what others hear`}
          description={description}
          control={
            <Button
              size="sm"
              variant={phase === "recording" ? "tonal" : "primary"}
              testID="voice-mic-test"
              accessibilityLabel={phase === "recording" ? `${t`Stop`}, ${left} s` : undefined}
              label={phase === "recording" ? t`Stop` : phase === "ready" ? t`Record again` : t`Record`}
              onPress={() => {
                haptics.light();
                if (phase === "recording") void endRecording(false);
                else void record();
              }}
            />
          }
        />
        {phase === "recording" ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 6, marginHorizontal: 16, marginBottom: 12, borderRadius: radius.full, overflow: "hidden", backgroundColor: palette.tonal }}>
            <View style={{ height: "100%", width: `${levelPercent(level)}%`, borderRadius: radius.full, backgroundColor: palette.online }} />
          </View>
        ) : null}
        {phase === "ready" && take ? (
          <ControlRow
            icon="waveform"
            title={t`Original`}
            description={t`Background ${dbText(take.noise)} · voice ${dbText(take.voice)}`}
            control={
              <Button
                size="sm"
                variant="tonal"
                testID="voice-mic-test-play"
                accessibilityLabel={playing ? t`Stop ${t`Original`}` : t`Play ${t`Original`}`}
                label={playing ? t`Stop` : t`Play`}
                onPress={() => void play()}
              />
            }
          />
        ) : null}
      </RowGroup>
    </SettingsSection>
  );
}

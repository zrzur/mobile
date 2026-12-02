import { useLingui } from "@lingui/react/macro";

import { useClient } from "@/client/ClientProvider";
import { RowGroup } from "@/ui/app/parts";

import { Choices, ControlRow, SettingsPage, SettingsSection, Toggle } from "../parts";
import { useDevicePrefs } from "./devicePrefs";
import { Slider, StackRow } from "./userParts";
import { VOICE_DEFAULTS, VOICE_KEY, type VoicePrefs } from "./userPrefs";
import { VoiceCameraTest } from "./VoiceCameraTest";
import { VoiceMicTest } from "./VoiceMicTest";

/**
 * Voice & Video (web: VoiceSettings), the parts that make sense on a phone,
 * kept on this device like the web `voice` store. Left out (spec §15):
 * device pickers, push to talk and its key, game keys, screen share options,
 * the live input meter (needs microphone access while the page is open) and
 * the AI noise filters. The microphone test records and plays back a take;
 * the camera test shows the front camera at the size a call sends.
 */
export function VoicePage() {
  const { t } = useLingui();
  const client = useClient();
  const [voice, setVoice, ready] = useDevicePrefs<VoicePrefs>(VOICE_KEY, VOICE_DEFAULTS);
  const video = !!client.configuration?.features?.limits?.default?.video;
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  const processing = voice.highQuality;

  return (
    <SettingsPage title={video ? t`Voice & Video` : t`Voice`} testID="user-voice">
      <SettingsSection title={t`Volume`}>
        <RowGroup>
          <StackRow first icon="microphone" title={t`Input volume`}>
            <Slider label={t`Input volume`} value={voice.inputVolume} min={0} max={3} step={0.1} valueText={percent(voice.inputVolume)} disabled={!ready} onChange={(inputVolume) => setVoice({ inputVolume })} testID="voice-input-volume" />
          </StackRow>
          <StackRow icon="speaker-high" title={t`Output volume`}>
            <Slider label={t`Output volume`} value={voice.outputVolume} min={0} max={3} step={0.1} valueText={percent(voice.outputVolume)} disabled={!ready} onChange={(outputVolume) => setVoice({ outputVolume })} testID="voice-output-volume" />
          </StackRow>
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Talking`}>
        <Choices
          label={t`Input mode`}
          value={voice.pushToTalk ? "ptt" : "vad"}
          disabled={!ready}
          options={[
            { value: "vad", title: t`Voice activity`, text: t`Your microphone sends whenever you speak.` },
            { value: "ptt", title: t`Push to talk`, text: t`In a call, hold the microphone button while you talk.` },
          ]}
          onChange={(mode) => setVoice({ pushToTalk: mode === "ptt" })}
        />
      </SettingsSection>
      <SettingsSection title={t`Input sensitivity`} description={t`Below the threshold, others hear silence.`}>
        <RowGroup>
          <ControlRow
            first
            icon="sparkle"
            title={t`Automatic`}
            control={<Toggle label={t`Automatic`} value={voice.autoSensitivity} disabled={!ready} onChange={(autoSensitivity) => setVoice({ autoSensitivity })} testID="voice-auto-sensitivity" />}
          />
          {voice.autoSensitivity ? null : (
            <StackRow icon="waveform" title={t`Threshold`}>
              <Slider
                label={t`Input sensitivity threshold`}
                value={voice.threshold}
                min={-80}
                max={0}
                step={1}
                valueText={t`${voice.threshold} dB`}
                onChange={(threshold) => setVoice({ threshold })}
                testID="voice-threshold"
              />
            </StackRow>
          )}
        </RowGroup>
      </SettingsSection>

      <SettingsSection title={t`Voice processing`}>
        <RowGroup>
          <ControlRow
            first
            icon="waveform"
            title={t`Noise suppression`}
            description={processing ? t`Off in music mode.` : t`Filters keyboard and fan noise on your device.`}
            control={<Toggle label={t`Noise suppression`} value={voice.noiseSuppression && !processing} disabled={!ready || processing} onChange={(noiseSuppression) => setVoice({ noiseSuppression })} testID="voice-noise" />}
          />
          <ControlRow
            icon="speaker-low"
            title={t`Echo cancellation`}
            description={processing ? t`Off in music mode.` : t`For speakers instead of headphones.`}
            control={<Toggle label={t`Echo cancellation`} value={voice.echoCancellation && !processing} disabled={!ready || processing} onChange={(echoCancellation) => setVoice({ echoCancellation })} testID="voice-echo" />}
          />
          <ControlRow
            icon="sliders-horizontal"
            title={t`Automatic volume`}
            description={processing ? t`Off in music mode.` : t`Evens out your volume.`}
            control={<Toggle label={t`Automatic volume`} value={voice.autoGain && !processing} disabled={!ready || processing} onChange={(autoGain) => setVoice({ autoGain })} testID="voice-gain" />}
          />
          {/* web VoiceProcessingOptions: music mode last, below what it turns off */}
          <ControlRow
            icon="music-note"
            title={t`Music mode`}
            description={t`For music and instruments: stereo at 128 kbps, without voice processing.`}
            control={<Toggle label={t`Music mode`} value={voice.highQuality} disabled={!ready} onChange={(highQuality) => setVoice({ highQuality })} testID="voice-high-quality" />}
          />
        </RowGroup>
      </SettingsSection>

      <VoiceMicTest />

      {/* web: the Camera tab, only where the server allows video */}
      {video ? <VoiceCameraTest /> : null}

      <SettingsSection title={t`Soundboard`}>
        <RowGroup>
          <ControlRow
            first
            icon="speaker-slash"
            title={t`Mute the soundboard`}
            control={<Toggle label={t`Mute the soundboard`} value={voice.soundboardMuted} disabled={!ready} onChange={(soundboardMuted) => setVoice({ soundboardMuted })} testID="voice-soundboard-mute" />}
          />
          <StackRow icon="music-note" title={t`Soundboard volume`}>
            <Slider
              label={t`Soundboard volume`}
              value={voice.soundboardVolume}
              min={0}
              max={1}
              step={0.05}
              valueText={percent(voice.soundboardVolume)}
              disabled={!ready || voice.soundboardMuted}
              onChange={(soundboardVolume) => setVoice({ soundboardVolume })}
              testID="voice-soundboard-volume"
            />
          </StackRow>
        </RowGroup>
      </SettingsSection>
    </SettingsPage>
  );
}

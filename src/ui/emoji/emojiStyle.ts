import { useEffect, useSyncExternalStore } from "react";

import { secureStorage } from "@/lib/secureStorage";

/**
 * The emoji style (web: settings "appearance:unicode_emoji", emojiPacks.ts):
 * the device's own emoji, the default, or Twitter's Twemoji 14.0.2. Kept on
 * this device, like the web, which does not sync it.
 */
export type EmojiStyle = "system" | "twemoji";

export const EMOJI_STYLES: EmojiStyle[] = ["system", "twemoji"];

/** The style a reader gets until they choose */
export const DEFAULT_EMOJI_STYLE: EmojiStyle = "system";

const KEY = "zrzur.emoji-style";

/** A saved value, or the default for anything else (the retired Fluent and Noto too) */
export const readEmojiStyle = (raw: string | null | undefined): EmojiStyle => ((EMOJI_STYLES as (string | null | undefined)[]).includes(raw) ? (raw as EmojiStyle) : DEFAULT_EMOJI_STYLE);

let current: EmojiStyle = DEFAULT_EMOJI_STYLE;
let loaded = false;
let chosen = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function load() {
  if (loaded) return;
  loaded = true;
  secureStorage
    .get(KEY)
    .then((raw) => {
      // a choice made while it was loading wins
      if (chosen) return;
      const saved = readEmojiStyle(raw);
      if (saved !== current) {
        current = saved;
        emit();
      }
    })
    .catch(() => {});
}

/** The style, for code outside components */
export const emojiStyle = () => current;

export function setEmojiStyle(style: EmojiStyle) {
  chosen = true;
  if (style === current) return;
  current = style;
  emit();
  void secureStorage.set(KEY, style).catch(() => {});
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function useEmojiStyle(): EmojiStyle {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, emojiStyle, emojiStyle);
}

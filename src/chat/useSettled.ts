import { useEffect, useState } from "react";

import { isPictureReady, readyPictures } from "./messagePictures";

/**
 * What a message shows, changed only once its new pictures are ready (web
 * settled.ts). An edited message (a bot's board after a move) keeps showing
 * its previous pictures until every new one is fetched (at most
 * `READY_WAIT_MS`), then shows the edit whole: no empty box in between.
 * Nothing waits when no picture is new, or when `skip` (Save Data).
 * @param value What the message shows now (a stable value, as `useFields` gives)
 * @param urls Addresses of the pictures in it
 */
export function useSettled<T>(value: T, urls: string[], skip = false): T {
  const key = urls.join("\n");
  // the value and pictures last shown whole
  const [shown, setShown] = useState({ key, value });
  const had = shown.key ? shown.key.split("\n") : [];
  const fresh = skip ? [] : urls.filter((url) => !had.includes(url) && !isPictureReady(url));
  const waiting = fresh.length > 0;
  const freshKey = fresh.join("\n");

  // nothing new to wait for: take the value at once (state adjusted while rendering, as React advises)
  if (!waiting && (shown.key !== key || shown.value !== value)) setShown({ key, value });

  useEffect(() => {
    if (!freshKey) return;
    let live = true;
    void readyPictures(freshKey.split("\n")).then(() => {
      if (live) setShown({ key, value });
    });
    return () => {
      live = false;
    };
  }, [freshKey, key, value]);

  // while new pictures come: the last value shown whole
  return waiting ? shown.value : value;
}

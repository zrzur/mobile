import { useEffect, useRef, useState } from "react";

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
  // the pictures last shown whole
  const [settled, setSettled] = useState(key);
  const shown = useRef(value);
  const had = settled ? settled.split("\n") : [];
  const fresh = skip ? [] : urls.filter((url) => !had.includes(url) && !isPictureReady(url));
  const waiting = fresh.length > 0;
  const freshKey = fresh.join("\n");

  useEffect(() => {
    if (!waiting) {
      shown.current = value;
      setSettled(key);
    }
  }, [waiting, value, key]);

  useEffect(() => {
    if (!freshKey) return;
    let live = true;
    void readyPictures(freshKey.split("\n")).then(() => {
      if (live) setSettled(key);
    });
    return () => {
      live = false;
    };
  }, [freshKey, key]);

  // while new pictures come: the last value shown whole
  return waiting ? shown.current : value;
}

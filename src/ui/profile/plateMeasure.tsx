/**
 * Where a nameplate's drawing sits in its image (web userStyle plateDrawn).
 * Most nameplate images carry an empty margin round the drawing (a tenth or
 * more of their height); the web measures each one on a canvas and leaves
 * the margin out, so the drawing fills the row's height. A phone has no
 * canvas of its own, so one hidden web view measures them the same way,
 * one file at a time, and the answers are kept on disk: each file is
 * measured once. The view loads as app.zrzur.com, which the media server
 * lets read its images' pixels, as it does the web app.
 *
 * Until a file is measured (a moment) its row shows no plate, as on the web;
 * an image that can't be read, or isn't measured in 4 s, is shown whole.
 */
import { File, Paths } from "expo-file-system";
import { type ComponentType, type Ref, memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";

import type { PlateDrawn } from "./plate";

/** the web view with its ref typed (as Captcha does: its class type takes no ref) */
const Web = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

const ORIGIN = "https://app.zrzur.com";
const STORE = "plate-drawn.json";
/** at most this long per file, then it shows whole (web: 4 s) */
const WAIT = 4000;
/** answers kept on disk, the newest */
const KEEP = 300;

/** uri → its drawing (null: can't be read, shown whole) */
const known = new Map<string, PlateDrawn | null>();
/** uris asked for and not yet answered, in order */
const queue: string[] = [];
const listeners = new Set<() => void>();
let loaded = false;
let measurers = 0;

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const file = new File(Paths.cache, STORE);
    if (!file.exists) return;
    const saved = JSON.parse(file.textSync()) as Record<string, PlateDrawn>;
    for (const [uri, drawn] of Object.entries(saved)) if (drawn && drawn.box) known.set(uri, drawn);
  } catch {
    // a broken store is measured again
  }
}

let saving: ReturnType<typeof setTimeout> | undefined;
function save() {
  if (saving) clearTimeout(saving);
  saving = setTimeout(() => {
    saving = undefined;
    // only real measures are kept: an image that failed is tried again next time
    const entries = [...known.entries()].filter((e): e is [string, PlateDrawn] => !!e[1]).slice(-KEEP);
    try {
      const file = new File(Paths.cache, STORE);
      if (!file.exists) file.create();
      file.write(JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // kept for this session only
    }
  }, 500);
}

function answer(uri: string, drawn: PlateDrawn | null) {
  if (known.get(uri) !== undefined) return;
  known.set(uri, drawn);
  const at = queue.indexOf(uri);
  if (at >= 0) queue.splice(at, 1);
  if (drawn) save();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The drawing of a nameplate image: undefined while it is measured, null when
 * it can't be (then it shows whole). Asks for the measure the first time.
 */
export function usePlateDrawn(uri: string): PlateDrawn | null | undefined {
  load();
  const drawn = useSyncExternalStore(subscribe, () => known.get(uri));
  useEffect(() => {
    if (known.get(uri) !== undefined) return;
    if (!queue.includes(uri)) {
      queue.push(uri);
      for (const listener of listeners) listener();
    }
    // a plate is never held back for long
    const timer = setTimeout(() => answer(uri, null), WAIT);
    return () => clearTimeout(timer);
  }, [uri]);
  return drawn;
}

/** The page in the hidden view: the web's drawnBox on a canvas */
const PAGE = `<!doctype html><html><body><script>
function measure(url) {
  var img = new Image();
  var done = false;
  function reply(v) { if (done) return; done = true; window.ReactNativeWebView.postMessage(JSON.stringify({ url: url, drawn: v })); }
  img.crossOrigin = "anonymous";
  img.onerror = function () { reply(null); };
  img.onload = function () {
    try {
      var w = img.naturalWidth, h = img.naturalHeight;
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx || !w || !h) return reply(null);
      ctx.drawImage(img, 0, 0);
      var d = ctx.getImageData(0, 0, w, h).data;
      var minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 12) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      reply(maxX < 0 ? null : { width: w, height: h, box: { minX: minX, minY: minY, maxX: maxX, maxY: maxY } });
    } catch (e) { reply(null); }
  };
  img.src = url;
}
window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
</script></body></html>`;

function isDrawn(value: unknown): value is PlateDrawn {
  const v = value as PlateDrawn | null;
  return !!v && typeof v.width === "number" && typeof v.height === "number" && !!v.box && typeof v.box.maxY === "number";
}

/**
 * The hidden view that measures; mount one where plates are shown (the
 * member list). Only the first one mounted works, and it closes itself when
 * nothing is left to measure.
 */
export const PlateMeasurer = memo(function PlateMeasurer() {
  // the first measurer mounted is the one that works
  const [owner] = useState(() => measurers === 0);
  const pending = useSyncExternalStore(subscribe, () => queue.length);
  useEffect(() => {
    measurers += 1;
    return () => {
      measurers -= 1;
    };
  }, []);
  // a fresh page each time there is work, so nothing is sent before it is ready
  return owner && pending > 0 ? <MeasureView pending={pending} /> : null;
});

function MeasureView({ pending }: { pending: number }) {
  const view = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const sent = useRef(new Set<string>());

  // each file in the queue goes to the page once
  useEffect(() => {
    if (!ready || !view.current) return;
    for (const uri of queue) {
      if (sent.current.has(uri)) continue;
      sent.current.add(uri);
      view.current.injectJavaScript(`measure(${JSON.stringify(uri)}); true;`);
    }
  }, [ready, pending]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { ready?: boolean; url?: string; drawn?: unknown };
      if (data.ready) {
        sent.current.clear();
        setReady(true);
        return;
      }
      if (typeof data.url === "string") answer(data.url, isDrawn(data.drawn) ? data.drawn : null);
    } catch {
      // not ours
    }
  };

  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" }}>
      <Web
        ref={view}
        source={{ html: PAGE, baseUrl: ORIGIN }}
        originWhitelist={["about:blank", ORIGIN]}
        onMessage={onMessage}
        onError={() => {
          for (const uri of [...queue]) answer(uri, null);
        }}
        onShouldStartLoadWithRequest={(req) => req.url.startsWith("about:") || req.url === ORIGIN || req.url.startsWith(`${ORIGIN}/`) || req.url.startsWith("data:")}
        javaScriptEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        style={{ width: 1, height: 1, backgroundColor: "transparent" }}
      />
    </View>
  );
}

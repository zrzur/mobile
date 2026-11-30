import { useLingui } from "@lingui/react/macro";
import type { Client } from "@zrzur/sdk/solid";
import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";
import { describeError } from "@/auth/errorText";
import { Platform, Share, View } from "react-native";

import { intlLocale } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { RowGroup } from "@/ui/app/parts";

import { useMfaTicket } from "../MfaFlow";
import { ControlRow, InlineError, SettingsPage, SmallButton } from "../parts";
import { type DataExportInfo, DATA_EXPORT_PATH, canRequest, contactOf, waitParts } from "./mydata-logic";
import { OutlinedButton, Pill, Toast, useLoad, useToast } from "./profile-parts";

const FILE_NAME = "zrzur-data.zip";

/** Fetch the ready copy with this session's headers and hand it to the system */
async function saveCopy(client: Client) {
  const url = `${client.api.baseURL}${DATA_EXPORT_PATH}/download`;
  const headers = client.api.config.headers ?? {};
  if (Platform.OS === "web") {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const href = URL.createObjectURL(await response.blob());
    const a = document.createElement("a");
    a.href = href;
    a.download = FILE_NAME;
    a.click();
    URL.revokeObjectURL(href);
    return;
  }
  const file = await File.downloadFileAsync(url, new File(Paths.cache, FILE_NAME), { headers, idempotent: true });
  if (Platform.OS === "android") {
    // Android: the person picks a folder (Downloads), the copy is written there
    const folder = await Directory.pickDirectoryAsync();
    const out = folder.createFile(FILE_NAME, "application/zip");
    out.write(await file.bytes());
  } else {
    // iOS: the share sheet offers "Save to Files"
    await Share.share({ url: file.uri });
  }
}

/** My data (web settings › My data): ask for a ZIP copy, then download it */
export function MyDataPage() {
  const { t, i18n } = useLingui();
  const client = useClient();
  const mfa = useMfaTicket();
  const [toast, showToast] = useToast();
  const fetchInfo = useCallback(() => client.api.raw<DataExportInfo>("get", DATA_EXPORT_PATH), [client]);
  const loaded = useLoad(fetchInfo);
  const info = loaded.data ?? null;
  const failed = !!loaded.error && !loaded.data;
  const load = loaded.reload;
  const setInfo = (next: DataExportInfo) => loaded.update(() => next);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [error, setError] = useState<string>();
  // the wait counts down here, from when the answer came (web: every 5 s);
  // a copy being prepared is fetched again on the same beat
  const pending = info?.status === "pending";
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    // counted from this answer: a new one starts the wait again
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
      if (pending) void load();
    }, 5000);
    return () => {
      clearInterval(timer);
      setElapsed(0);
    };
  }, [info, pending, load]);

  const request = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const ticket = await mfa.request();
      if (!ticket) return;
      const next = await client.api.raw<DataExportInfo>("post", DATA_EXPORT_PATH, undefined, { headers: { "X-MFA-Ticket": ticket.token } });
      if (next && typeof next === "object" && "status" in next) setInfo(next);
      else await load();
      showToast(t`We're preparing your copy.`);
    } catch (err) {
      setError(describeError(err));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setDownloading(true);
    try {
      await saveCopy(client);
    } catch {
      showToast(t`We couldn't download your copy. Please try again.`);
    } finally {
      setDownloading(false);
    }
  };

  const contact = contactOf(info ?? undefined);
  const secondsLeft = Math.max(0, (info?.next_request_in_seconds ?? 0) - elapsed);
  const wait = waitParts(secondsLeft);
  const h = wait.hours;
  const m = wait.minutes;
  const waiting = !!info && !pending && secondsLeft > 0;
  const requestText = pending
    ? t`Your copy is being prepared. This page updates by itself.`
    : waiting
      ? t`You can ask again in ${h} h ${m} min.`
      : t`A ZIP file, sent by e-mail. Once every 24 hours.`;
  const datetime = info?.expires_at
    ? new Intl.DateTimeFormat(intlLocale(i18n.locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(info.expires_at))
    : "";

  return (
    <SettingsPage title={t`My data`} testID="settings-my-data" footer={<Toast text={toast} testID="my-data-toast" />}>
      {/* the page's own title says "My data" (web: a section without a heading) */}
      <View style={{ gap: 8 }}>
        <RowGroup>
          <ControlRow
            first
            icon="download-simple"
            title={t`A copy of your data`}
            description={requestText}
            control={<SmallButton primary label={t`Request a copy`} onPress={() => void request()} disabled={!info || busy || !canRequest(info) || secondsLeft > 0} testID="my-data-request" />}
          />
          {failed ? (
            <ControlRow
              icon="warning"
              title={t`This page couldn't load`}
              description={t`Check your connection and try again.`}
              control={<OutlinedButton label={t`Try again`} onPress={() => void load()} testID="my-data-retry" />}
            />
          ) : null}
          {info?.status === "failed" ? <ControlRow icon="warning" title={t`It didn't work`} description={t`We couldn't prepare your copy. Ask again, or write to ${contact} and we will answer within one month.`} control={null} /> : null}
          {info?.status === "ready" ? (
            <ControlRow
              icon="download-simple"
              title={t`Your copy is ready`}
              description={t`Available until ${datetime}. Then the file is deleted.`}
              control={<OutlinedButton label={t`Download`} onPress={() => void download()} busy={downloading} disabled={busy} testID="my-data-download" />}
            />
          ) : null}
          {info?.status === "ready" ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <Pill label={t`Ready`} tone="success" />
            </View>
          ) : null}
          <ControlRow
            icon="info"
            title={t`If you sent a lot of messages`}
            description={t`The file holds the newest 50,000 messages you sent. For the rest, write to ${contact}; we answer within one month.`}
            control={null}
          />
        </RowGroup>
        <InlineError message={error} />
      </View>
      {mfa.element}
    </SettingsPage>
  );
}

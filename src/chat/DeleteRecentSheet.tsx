import { plural } from "@lingui/core/macro";
import { Plural, useLingui } from "@lingui/react/macro";
import type { Channel, Message } from "@zrzur/sdk/solid";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { ConfirmDialog } from "@/ui/settings/parts";
import { FieldLabel } from "@/ui/settings/server/controls";
import { PickerSheet, SelectField } from "@/ui/kit/Select";

import { pickRecent, RECENT_COUNTS } from "./selection";

function nameOf(m: Message) {
  return m.member?.nickname ?? m.author?.displayName ?? m.author?.username ?? m.username ?? m.authorId ?? "";
}

/**
 * Delete the most recent messages of a channel, optionally one member's
 * (web BulkDeleteMessages "Delete recent…"; needs Manage Messages). The
 * newest 100 are fetched once; the server takes 100 from the last 7 days.
 */
export function DeleteRecentSheet({ channel, onClose, onDone }: { channel: Channel; onClose: () => void; onDone: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [recent, setRecent] = useState<{ id: string; authorId?: string; name: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState<number>(RECENT_COUNTS[0]);
  const [author, setAuthor] = useState("");
  const [picking, setPicking] = useState<"count" | "author" | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    channel
      .fetchMessages({ limit: 100 })
      .then((list) => alive && setRecent(list.map((m) => ({ id: m.id, authorId: m.authorId, name: nameOf(m) }))))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [channel]);

  const authors = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of recent ?? []) if (m.authorId && !seen.has(m.authorId)) seen.set(m.authorId, m.name);
    return [...seen.entries()];
  }, [recent]);
  const ids = useMemo(() => pickRecent(recent ?? [], count, author || undefined, now), [recent, count, author, now]);
  const countLabel = (n: number) => t`${plural(n, { one: "Last # message", other: "Last # messages" })}`;
  const authorLabel = author ? (authors.find(([id]) => id === author)?.[1] ?? author) : t`Anyone`;

  return (
    <>
      <ConfirmDialog
        visible={!picking}
        title={t`Delete recent messages`}
        confirm={t`Delete`}
        disabled={!ids.length}
        onClose={onClose}
        onConfirm={async () => {
          await channel.deleteMessages(ids);
          onDone();
        }}
      >
        <View style={{ gap: 8 }}>
          <FieldLabel>{t`How many`}</FieldLabel>
          <SelectField testID="delete-recent-count" label={t`How many`} value={countLabel(count)} onPress={() => setPicking("count")} />
          <FieldLabel>{t`From`}</FieldLabel>
          <SelectField testID="delete-recent-from" label={t`From`} value={authorLabel} onPress={() => setPicking("author")} disabled={!recent} />
        </View>
        <AText variant="body" color={palette.fg2} accessibilityLiveRegion="polite">
          {failed ? (
            t`Couldn't load the messages. Try again.`
          ) : !recent ? (
            t`Looking for messages…`
          ) : ids.length ? (
            <Plural value={ids.length} one="# message will be deleted for everyone. This cannot be undone." other="# messages will be deleted for everyone. This cannot be undone." />
          ) : (
            t`There is nothing to delete: only messages from the last 7 days can be deleted together.`
          )}
        </AText>
      </ConfirmDialog>
      <PickerSheet
        visible={picking === "count"}
        title={t`How many`}
        options={RECENT_COUNTS.map((n) => ({ value: n as number, label: countLabel(n) }))}
        value={count}
        onPick={setCount}
        onClose={() => setPicking(null)}
      />
      <PickerSheet
        visible={picking === "author"}
        title={t`From`}
        options={[{ value: "", label: t`Anyone` }, ...authors.map(([id, name]) => ({ value: id, label: name }))]}
        value={author}
        onPick={setAuthor}
        onClose={() => setPicking(null)}
      />
    </>
  );
}

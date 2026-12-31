import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { deleteOwnSticker, stickerUrl } from "@zrzur/sdk/solid/stickers";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { SearchField } from "@/ui/app/parts";
import { Button, EmptyState, haptics, useReduceMotion } from "@/ui/kit";
import { ConfirmDialog } from "@/ui/settings/parts";

import { RText, RichSheet } from "./parts";
import { forgetOwnStickers, loadOwnStickers, loadServerStickers, matchStickers, type StickerLike } from "./stickers";

type Lists = { mine: StickerLike[]; server: StickerLike[]; serverName?: string };

/**
 * The sticker picker (web StickerPicker, Zrzur 26.5): your own stickers,
 * then the stickers of the channel's server when there is one, searchable
 * by name or emoji. A tap sends the sticker at once; holding one of your
 * own offers to remove it. Moving stickers show still while motion is
 * turned down.
 */
export function StickerPickerSheet({ channel, visible, onClose, onSend }: { channel: Channel; visible: boolean; onClose: () => void; onSend: (stickerId: string) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const reduce = useReduceMotion();
  const { width } = useWindowDimensions();
  // the loaded lists, or the failure, of one load (`nonce` counts Try again)
  const [got, setGot] = useState<{ nonce: number; lists?: Lists; failed?: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [filter, setFilter] = useState("");
  const media = client.configuration?.features?.autumn?.url ?? "";
  const server = channel.server;

  useEffect(() => {
    if (!visible) return;
    let live = true;
    Promise.all([loadOwnStickers(client, nonce > 0), server ? loadServerStickers(client, server, nonce > 0) : Promise.resolve(null)])
      .then(([mine, theirs]) => {
        if (live) setGot({ nonce, lists: { mine: mine.list, server: theirs?.list ?? [], serverName: server?.name } });
      })
      .catch(() => live && setGot({ nonce, failed: true }));
    return () => {
      live = false;
    };
  }, [client, server, visible, nonce]);
  const lists = got?.nonce === nonce ? (got.lists ?? null) : null;
  const failed = got?.nonce === nonce && !!got.failed;
  const setLists = (change: (now: Lists | null) => Lists | null) => setGot((g) => (g ? { ...g, lists: change(g.lists ?? null) ?? undefined } : g));
  const close = () => {
    setFilter("");
    onClose();
  };

  // four a row on a phone, more on a tablet (the sheet is at most 600 wide)
  const inner = Math.min(width, 600) - 32;
  const perRow = Math.max(4, Math.floor(inner / 96));
  const tile = Math.floor((inner - 8 * (perRow - 1)) / perRow);

  const send = (id: string) => {
    haptics.selection();
    onSend(id);
    close();
  };
  // one of your own, held: asked with the app's dialog before it goes
  const [removing, setRemoving] = useState<StickerLike | null>(null);
  const remove = (sticker: StickerLike) => setRemoving(sticker);
  const confirmRemove = async () => {
    const sticker = removing;
    if (!sticker) return;
    // a failure stays in the dialog and says why (ConfirmDialog); it closes on success
    await deleteOwnSticker(client, sticker._id);
    forgetOwnStickers(client);
    setLists((now) => (now ? { ...now, mine: now.mine.filter((s) => s._id !== sticker._id) } : now));
  };

  const grid = (list: StickerLike[], mine: boolean) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {list.map((s) => (
        <Pressable
          key={s._id}
          testID={`sticker-${s._id}`}
          accessibilityRole="button"
          accessibilityLabel={s.description ? `${s.name}, ${s.description}` : s.name}
          accessibilityHint={mine ? t`Hold to remove it from your stickers` : undefined}
          onPress={() => send(s._id)}
          onLongPress={mine ? () => remove(s) : undefined}
          style={({ pressed }) => ({ width: tile, height: tile, padding: 6, borderRadius: radius.row, backgroundColor: pressed ? palette.navHover : palette.field })}
        >
          <Image
            source={{ uri: stickerUrl(media, s._id, reduce || !s.animated ? "still" : "full") }}
            style={{ flex: 1 }}
            contentFit="contain"
            cachePolicy="memory-disk"
            key={s._id}
            recyclingKey={s._id}
          />
        </Pressable>
      ))}
    </View>
  );

  const mine = lists ? matchStickers(lists.mine, filter) : [];
  const theirs = lists ? matchStickers(lists.server, filter) : [];
  let body;
  if (failed) {
    body = <EmptyState alert icon="arrow-clockwise" title={t`Couldn't load stickers`} action={<Button label={t`Try again`} onPress={() => setNonce((n) => n + 1)} />} />;
  } else if (!lists) {
    body = (
      <View accessibilityRole="progressbar" accessibilityLabel={t`Loading`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Array.from({ length: perRow * 2 }, (_, i) => (
          <View key={i} style={{ width: tile, height: tile, borderRadius: radius.row, backgroundColor: palette.field }} />
        ))}
      </View>
    );
  } else if (!lists.mine.length && !lists.server.length) {
    body = <EmptyState icon="sticker" title={t`No stickers yet`} text={t`Save a sticker you like from a chat: hold the message and choose Save sticker.`} />;
  } else if (!mine.length && !theirs.length) {
    body = <EmptyState icon="magnifying-glass" title={t`No stickers found`} />;
  } else {
    body = (
      <View style={{ gap: 12 }}>
        {mine.length ? (
          <View style={{ gap: 8 }}>
            <RText variant="label" weight="bold" color={palette.muted}>{t`Your stickers`}</RText>
            {grid(mine, true)}
          </View>
        ) : null}
        {theirs.length ? (
          <View style={{ gap: 8 }}>
            <RText variant="label" weight="bold" color={palette.muted} numberOfLines={1}>{lists.serverName}</RText>
            {grid(theirs, false)}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <RichSheet visible={visible} onClose={close} height={0.62} testID="sticker-picker">
      <View accessibilityLabel={t`Stickers`} style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <SearchField testID="sticker-search" value={filter} onChange={setFilter} placeholder={t`Search stickers`} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {body}
        </ScrollView>
      </View>
      <ConfirmDialog
        visible={!!removing}
        title={t`Remove this sticker?`}
        text={removing ? t`"${removing.name}" leaves your stickers. Messages that carried it keep its name.` : undefined}
        confirm={t`Remove`}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </RichSheet>
  );
}

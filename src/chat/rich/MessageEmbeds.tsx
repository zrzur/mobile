import { useLingui } from "@lingui/react/macro";
import type { Message, MessageEmbed, TextEmbed, WebsiteEmbed } from "@zrzur/sdk/solid";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { ConfirmDialog } from "@/ui/settings/parts";
import { IconButton } from "@/ui/kit";

import { type EmbedWithPictures, pictureUrlsOf } from "../messagePictures";
import { useSettled } from "../useSettled";
import { EmbedView, type EmbedActions } from "./Embed";
import { cardDirection, embedKey } from "./embeds";
import { useRoom } from "./parts";

/**
 * Asks before a message's link previews are removed for everyone (web
 * RemoveLinkPreviews). The link stays in the message. Also for the
 * message menu's "Remove link previews" entry.
 */
export function RemovePreviewsDialog({ message, visible, onClose }: { message: Message; visible: boolean; onClose: () => void }) {
  const { t } = useLingui();
  return (
    <ConfirmDialog
      visible={visible}
      title={t`Remove link previews?`}
      text={t`The previews under this message will be removed for everyone. The link stays in the message.`}
      confirm={t`Remove previews`}
      onConfirm={() => message.removeEmbeds()}
      onClose={onClose}
    />
  );
}

/** One preview with its X: a press on the card shows the X, a second press hides it */
function Removable({ embed, room, onAsk, actions }: { embed: MessageEmbed; room: number; onAsk: () => void; actions: EmbedActions }) {
  const { t, i18n } = useLingui();
  const [open, setOpen] = useState(false);
  // the X goes to the card's own end: a card in the other direction puts it first
  const card = embed as WebsiteEmbed | TextEmbed;
  const dir = cardDirection([card.title, card.description]);
  const appRtl = i18n.locale === "ar";
  const flipped = !!dir && (dir === "rtl") !== appRtl;
  return (
    <View testID="link-preview" style={{ flexDirection: flipped ? "row-reverse" : "row", alignItems: "flex-start", maxWidth: "100%" }}>
      <Pressable
        onPress={() => setOpen(!open)}
        onLongPress={actions.onLongPress}
        delayLongPress={300}
        accessibilityHint={t`Remove link previews`}
        style={{ flexShrink: 1, minWidth: 0 }}
      >
        <EmbedView embed={embed} room={room} {...actions} />
      </Pressable>
      <View
        pointerEvents={open ? "auto" : "none"}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        style={{ zIndex: 1, marginTop: 6, marginStart: flipped ? 0 : -50, marginEnd: flipped ? -50 : 0, opacity: open ? 1 : 0 }}
      >
        <IconButton
          testID="remove-previews"
          icon="x"
          size="md"
          tone="field"
          box={44}
          label={t`Remove link previews`}
          onPress={() => {
            setOpen(false);
            onAsk();
          }}
        />
      </View>
    </View>
  );
}

/**
 * A message's embeds (web MessageEmbeds): previews of our own invite and
 * bot links are left out by the caller (`shownEmbeds`); link previews get
 * an X for the author and moderators after a press on the card.
 */
export function MessageEmbeds({
  message,
  embeds: current,
  canRemove,
  ...actions
}: { message: Message; embeds: readonly MessageEmbed[]; canRemove: boolean } & EmbedActions) {
  const room = useRoom();
  const [asking, setAsking] = useState(false);
  // an edit that changes a picture keeps the previous one until the new one is ready (web createSettled)
  const embeds = useSettled(current, pictureUrlsOf({ embeds: current as unknown as EmbedWithPictures[] }));
  if (!embeds.length) return null;
  return (
    <View style={{ gap: 4, marginTop: 4 }}>
      {embeds.map((embed, i) =>
        canRemove && embed.type !== "Text" ? (
          <Removable key={embedKey(message.id, embed, i)} embed={embed} room={room} onAsk={() => setAsking(true)} actions={actions} />
        ) : (
          <EmbedView key={embedKey(message.id, embed, i)} embed={embed} room={room} {...actions} />
        ),
      )}
      {canRemove ? <RemovePreviewsDialog message={message} visible={asking} onClose={() => setAsking(false)} /> : null}
    </View>
  );
}

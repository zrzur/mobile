import { useLingui } from "@lingui/react/macro";
import { settleReaction } from "@/chat/reactions/settle";
import { useAdvancedPrefs } from "@/ui/settings/user/advancedPrefs";
import type { Message } from "@zrzur/sdk/solid";
import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { Sheet } from "@/ui/kit/Sheet";
import { MenuRow } from "@/ui/kit/ContextMenu";
import { IconButton } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";
import { Icon, type IconName } from "@/ui/Icon";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ProfileSheet";
import { errorType } from "@/ui/profile/logic";
import { ConfirmDialog } from "@/ui/settings/parts";
import { ThreadMenuCard } from "@/ui/threads/ThreadChip";

import { canForwardMessage, forwardingEnabled } from "./forward";
import { saveMessage, savedRemindersEnabled, unsaveMessage, useKnownSaved } from "./keep";
import { canEndThisPoll, canRemoveLinkPreviews, EndPollDialog, RemovePreviewsDialog } from "./rich";
import { haptics } from "@/ui/kit/haptics";
import { copyImage, saveToPhotos, shareFile, shareText } from "@/ui/kit/share";
import { showError, showToast, type ToastKind } from "@/ui/kit/toast";
import { openExternal } from "@/ui/kit/openLink";
import { pickSheetFile, savesToPhotos, type SheetFile } from "@/media/pressedFile";

import { sheetFiles } from "./rich/sheetFiles";
import { forgetOwnStickers } from "./rich/stickers";
import { saveStickerFromMessage } from "@zrzur/sdk/solid/stickers";
import { MessageApps } from "@/chat/interactions";
import { radius } from "@/theme/tokens";
import { UnicodeEmoji } from "@/ui/emoji/UnicodeEmoji";

/** Run once the sheet has slid away: one modal at a time (iOS drops a modal opened while another closes) */
export function afterSheet(fn: () => void) {
  setTimeout(fn, 280);
}

const QUICK = ["❤️", "😂", "👍", "🔥", "🎉", "👀"];

export type MessageSheetActions = {
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  /** Open the full emoji picker to react (the sheet closes first) */
  onReactMore?: (message: Message) => void;
  onForward?: (message: Message) => void;
  onRemind?: (message: Message) => void;
  onMarkUnread?: (message: Message) => void;
  /** Start selection mode with this message */
  onSelect?: (message: Message) => void;
  onToast?: (text: string, kind?: ToastKind) => void;
};

/**
 * Long-press on a message (web: MessageContextMenu as a phone sheet), in
 * cards like the web's: the held file, quick reactions and the picker,
 * Reply / Forward / Copy / Delete, the thread, save and remind me, unread,
 * links and ids, the bots' apps, edit / pin / select / previews / poll,
 * then removing reactions and reporting.
 * Opens one dialog at a time: the sheet closes before anything else opens.
 */
export function MessageSheet({ message, selfId, onClose, ...actions }: { message: Message | null; selfId?: string; onClose: () => void } & MessageSheetActions) {
  const { t } = useLingui();
  // "Copy message ID" only for people who asked for it (Settings → Advanced, web advanced:copy_id)
  const { copyId } = useAdvancedPrefs();
  const { palette } = useTheme();
  const client = useClient();
  const [confirm, setConfirm] = useState<Message | null>(null);
  const [previews, setPreviews] = useState<Message | null>(null);
  const [endPoll, setEndPoll] = useState<Message | null>(null);
  const [clearAll, setClearAll] = useState<Message | null>(null);
  const [report, setReport] = useState<ReportSpec | null>(null);

  const deleteDialog = (
    <>
      {confirm ? (
        <ConfirmDialog
          visible
          title={t`Delete message`}
          text={(confirm.content ?? "").slice(0, 120) || undefined}
          confirm={t`Delete`}
          onConfirm={() => confirm.delete()}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {previews ? <RemovePreviewsDialog message={previews} visible onClose={() => setPreviews(null)} /> : null}
      {endPoll ? <EndPollDialog message={endPoll} visible onClose={() => setEndPoll(null)} /> : null}
      {clearAll ? (
        <ConfirmDialog
          visible
          title={t`Remove all reactions?`}
          text={t`Everyone's reactions on this message go away. This can't be undone.`}
          confirm={t`Remove all`}
          onConfirm={() => clearAll.clearReactions().catch(showError)}
          onClose={() => setClearAll(null)}
        />
      ) : null}
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </>
  );

  // before the early return: a hook (the menu says "Remove from saved" right after saving)
  const savedNow = useKnownSaved(message?.id ?? "");

  if (!message)
    return (
      <>
        <Sheet visible={false} onClose={onClose}>
          {null}
        </Sheet>
        {deleteDialog}
      </>
    );

  const own = !!selfId && message.authorId === selfId;
  const channel = message.channel;
  const canManage = !!channel?.havePermission("ManageMessages");
  const canDelete = own || canManage;
  const canReact = !channel || channel.type === "SavedMessages" || channel.type === "DirectMessage" || channel.type === "Group" || channel.havePermission("React");
  const text = message.content ?? "";
  const canForward = !!actions.onForward && forwardingEnabled(client) && canForwardMessage(message);
  const keep = savedRemindersEnabled(client) && !message.systemMessage;
  const toast = actions.onToast ?? showToast;
  const saved = savedNow;

  const close = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const toggleSaved = () =>
    void (saved ? unsaveMessage(client, message.id) : saveMessage(client, message.id))
      .then(() => toast(saved ? t`Removed from saved messages.` : t`Saved. Only you see your saved messages.`, "success"))
      .catch((err) => toast(describeError(err), "error"));

  const tile = (id: string, icon: IconName, label: string, onPress: () => void, danger?: boolean) => (
    <Pressable
      key={id}
      testID={`message-sheet-${id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 64,
        paddingHorizontal: 8,
        borderRadius: radius.lg,
        backgroundColor: pressed ? palette.navSelected : palette.field,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 8,
        gap: 6,
      })}
    >
      <Icon name={icon} size="xl" color={danger ? palette.danger : palette.fg} />
      <AText variant="caption" weight="medium" color={danger ? palette.danger : palette.fg} numberOfLines={1}>
        {label}
      </AText>
    </Pressable>
  );

  type Row = { id: string; icon: IconName; label: string; onPress: () => void; danger?: boolean };
  // the cards of the sheet, in the web's order (MessageContextMenu on a phone:
  // each divider is a gap between cards); the thread row has its own card
  const fileRows: Row[] = [];
  const keepRows: Row[] = [];
  const linkRows: Row[] = [];
  const manageRows: Row[] = [];
  const reportRows: Row[] = [];
  const copied = (value: string) => () => {
    void Clipboard.setStringAsync(value);
    haptics.success();
  };
  const link = message.url ?? `https://app.zrzur.com${message.path}`;
  // the message's files; the one held (or the only one) gets the file rows (web: the right-clicked file)
  const files = sheetFiles(message);
  const file = pickSheetFile(message.id, files);
  // photos and videos in the message can be saved to the phone's library
  const media = files.filter(savesToPhotos);
  if (file) {
    const saveFile = async (f: SheetFile) => {
      if (!savesToPhotos(f)) return void (await shareFile(f.url, f.name));
      const result = await saveToPhotos(f.url, f.name);
      if (result === "saved") toast(t`Saved to Photos.`, "success");
      else if (result === "failed") toast(t`Couldn't save. Try again.`, "error");
    };
    fileRows.push({ id: "open-file", icon: "arrow-square-out", label: t`Open file`, onPress: close(() => void openExternal(file.previewUrl ?? file.url)) });
    fileRows.push({ id: "copy-file-link", icon: "link", label: t`Copy link to file`, onPress: close(copied(file.previewUrl ?? file.url)) });
    if (file.kind === "image")
      fileRows.push({
        id: "copy-file",
        icon: "copy",
        label: t`Copy image`,
        onPress: close(() => void copyImage(file.url, file.name).then((ok) => (ok ? toast(t`Image copied.`, "success") : toast(t`Couldn't copy. Try again.`, "error")))),
      });
    fileRows.push({ id: "save-file", icon: "download-simple", label: t`Save file`, onPress: close(() => afterSheet(() => void saveFile(file))) });
    fileRows.push({ id: "share-file", icon: "upload-simple", label: t`Share file`, onPress: close(() => afterSheet(() => void shareFile(file.url, file.name))) });
  }
  // a sticker the message carries: keep it among your own (web MessageStickerView's Save)
  if (message.sticker)
    fileRows.push({
      id: "save-sticker",
      icon: "sticker",
      label: t`Save sticker`,
      onPress: close(() => {
        void saveStickerFromMessage(client, message.id)
          .then(() => {
            forgetOwnStickers(client);
            haptics.success();
            toast(t`Saved to your stickers`, "success");
          })
          .catch((err) => toast(errorType(err) === "TooManyStickers" ? t`All your sticker places are used.` : t`Couldn't save this sticker.`, "error"));
      }),
    });
  // every photo and video at once, when there is more than the one file above
  if (media.length && !(file && media.length === 1))
    fileRows.push({
      id: "save-photos",
      icon: "download-simple",
      label: t`Save to Photos`,
      onPress: close(() => {
        void (async () => {
          let result: "saved" | "denied" | "failed" = "saved";
          for (const m of media) {
            result = await saveToPhotos(m.url, m.name);
            if (result !== "saved") break;
          }
          if (result === "saved") toast(t`Saved to Photos.`, "success");
          else if (result === "failed") toast(t`Couldn't save. Try again.`, "error");
        })();
      }),
    });
  if (keep) {
    keepRows.push({ id: "save", icon: "bookmark-simple", label: saved ? t`Remove from saved` : t`Save message`, onPress: close(toggleSaved) });
    if (actions.onRemind) keepRows.push({ id: "remind", icon: "clock", label: t`Remind me`, onPress: close(() => actions.onRemind?.(message)) });
  }
  if (actions.onMarkUnread) linkRows.push({ id: "unread", icon: "eye-slash", label: t`Mark as unread`, onPress: close(() => actions.onMarkUnread?.(message)) });
  linkRows.push({ id: "copy-link", icon: "link", label: t`Copy message link`, onPress: close(copied(link)) });
  linkRows.push({ id: "share", icon: "share-network", label: t`Share`, onPress: close(() => afterSheet(() => void shareText({ message: text || undefined, url: link }))) });
  if (copyId) linkRows.push({ id: "copy-id", icon: "identification-badge", label: t`Copy message ID`, onPress: close(copied(message.id)) });
  // web editableByMe: your own, but not a forwarded copy or a poll (a picture alone can get words)
  if (own && !message.forwarded && !message.poll) manageRows.push({ id: "edit", icon: "pencil-simple", label: t`Edit message`, onPress: close(() => actions.onEdit(message)) });
  if (canManage)
    manageRows.push({ id: "pin", icon: "push-pin", label: message.pinned ? t`Unpin message` : t`Pin message`, onPress: close(() => void (message.pinned ? message.unpin() : message.pin()).catch((err: unknown) => toast(describeError(err), "error"))) });
  if (canManage && actions.onSelect) manageRows.push({ id: "select", icon: "check-square", label: t`Select messages`, onPress: close(() => actions.onSelect?.(message)) });
  if (canRemoveLinkPreviews(message))
    manageRows.push({ id: "remove-previews", icon: "x-circle", label: t`Remove link previews`, onPress: close(() => afterSheet(() => setPreviews(message))), danger: true });
  if (canEndThisPoll(message)) manageRows.push({ id: "end-poll", icon: "stop", label: t`End poll`, onPress: close(() => afterSheet(() => setEndPoll(message))), danger: true });
  if (canManage && (message.reactions?.size ?? 0) > 0)
    reportRows.push({ id: "remove-reactions", icon: "smiley", label: t`Remove all reactions`, onPress: close(() => afterSheet(() => setClearAll(message))), danger: true });
  if (!own && !message.systemMessage)
    reportRows.push({
      id: "report",
      icon: "flag",
      label: t`Report message`,
      onPress: close(() =>
        afterSheet(() =>
          setReport({
            kind: "Message",
            id: message.id,
            serverId: channel?.serverId || undefined,
            label: message.content || message.author?.displayName,
            image: message.author?.animatedAvatarURL,
          }),
        ),
      ),
      danger: true,
    });
  if (!own && message.webhook && message.authorId)
    reportRows.push({
      id: "report-webhook",
      icon: "flag",
      label: t`Report webhook`,
      onPress: close(() => afterSheet(() => setReport({ kind: "Webhook", id: message.authorId!, messageId: message.id, serverId: channel?.serverId || undefined, label: message.webhook?.name }))),
      danger: true,
    });
  if (!own && file && !message.systemMessage)
    reportRows.push({
      id: "report-file",
      icon: "flag",
      label: t`Report attachment`,
      onPress: close(() => afterSheet(() => setReport({ kind: "Attachment", id: file.id, messageId: message.id, serverId: channel?.serverId || undefined, label: file.name }))),
      danger: true,
    });
  const card = (rows: Row[]) =>
    rows.length ? (
      <RowGroup>
        {rows.map((r, i) => (
          <MenuRow key={r.id} testID={`message-sheet-${r.id}`} first={i === 0} icon={r.icon} label={r.label} onPress={r.onPress} danger={r.danger} />
        ))}
      </RowGroup>
    ) : null;

  return (
    <>
      <Sheet visible onClose={onClose} testID="message-sheet">
        {/* the held file comes first (web: the file rows above everything) */}
        {card(fileRows)}
        {canReact ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 4 }}>
            {QUICK.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={emoji}
                onPress={close(() => {
                  haptics.selection();
                  settleReaction(message.react(emoji));
                })}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: radius.md,
                  backgroundColor: pressed ? palette.navSelected : palette.field,
                  alignItems: "center",
                  justifyContent: "center",
                  transform: [{ scale: pressed ? 0.92 : 1 }],
                })}
              >
                <UnicodeEmoji emoji={emoji} size={24} />
              </Pressable>
            ))}
            {actions.onReactMore ? (
              <IconButton testID="message-sheet-react-more" icon="smiley" tone="field" box={44} label={t`Add reaction`} onPress={close(() => actions.onReactMore?.(message))} />
            ) : null}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {tile("reply", "arrow-bend-up-left", t`Reply`, close(() => actions.onReply(message)))}
          {canForward ? tile("forward", "arrow-bend-up-right", t`Forward`, close(() => actions.onForward?.(message))) : null}
          {text ? tile("copy", "copy", t`Copy`, close(copied(text))) : null}
          {canDelete ? tile("delete", "trash", t`Delete`, close(() => afterSheet(() => setConfirm(message))), true) : null}
        </View>
        <ThreadMenuCard message={message} onClose={onClose} />
        {card(keepRows)}
        {card(linkRows)}
        {/* the bots' message commands (web: Apps, after the interact group); not on an official account's message */}
        {!message.author?.official ? <MessageApps message={message} onDone={onClose} /> : null}
        {card(manageRows)}
        {card(reportRows)}
      </Sheet>
      {deleteDialog}
    </>
  );
}

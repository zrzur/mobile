import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import * as DocumentPicker from "expo-document-picker";
import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { AText, Button, Chip, SheetModal, TextField, Toggle } from "@/ui/kit";
import { KeyboardScrollView } from "@/ui/kit/keyboard";
import { InlineError } from "@/ui/settings/parts";

import { MessageContent } from "../MessageContent";
import { FieldLabel, PickField } from "./FormParts";
import {
  fileTypeAllowed,
  initialModalValue,
  modalAnswers,
  type ModalComponent,
  modalFieldRequired,
  type ModalItem,
  modalItems,
  modalProblem,
  type ModalProblem,
  MODAL_TEXT_MAX,
  type ModalValue,
  pickerTypes,
  toggleValue,
} from "./logic";
import { isSelect, menuOptions } from "./SelectSheet";
import { closeModal, submitModal, uploadOptionFile, useInteractionState } from "./store";
import type { Modal, ModalFieldValue } from "./types";

/**
 * The form a bot opened (web: InteractionModal + InteractionModalForm): a
 * tall sheet with the bot's title, its text lines and fields (short and long
 * text, menus, radio and check groups, a check box, files), Cancel and
 * Submit. Answers go to that bot only. Mount once per chat screen; it shows
 * when a bot opens a form in this channel.
 */
export function InteractionModalHost({ channelId }: { channelId: string }) {
  const modal = useInteractionState((s) => s.modal);
  if (!modal || modal.channelId !== channelId) return null;
  return <BotModalForm key={modal.id} id={modal.id} channelId={modal.channelId} modal={modal.modal} />;
}

/** A bot's form: the answers go to that bot only */
function BotModalForm({ id, channelId, modal }: { id: string; channelId: string; modal: Modal }) {
  const { t } = useLingui();
  const client = useClient();
  return (
    <ModalFormSheet
      modal={modal}
      serverId={client.channels.get(channelId)?.serverId || undefined}
      onClose={closeModal}
      send={(fields) => submitModal(client, id, channelId, modal.custom_id, fields)}
      failText={(err) => ((err as { type?: string } | null)?.type === "InteractionExpired" ? t`This form has expired.` : t`The form could not be sent.`)}
    />
  );
}

function useProblemText() {
  const { t } = useLingui();
  return (p: ModalProblem) => {
    const label = p.label;
    switch (p.kind) {
      case "fill":
        return t`Fill in "${label}".`;
      case "short":
        return t`"${label}" needs at least ${plural(p.min, { one: "# character", other: "# characters" })}.`;
      case "choose":
        return t`Choose an option for "${label}".`;
      case "atLeast": {
        const min = p.min;
        return t`Choose at least ${min} for "${label}".`;
      }
      case "file":
        return t`Add a file to "${label}".`;
    }
  };
}

/**
 * A form as a tall sheet: its title, its text lines and fields, Cancel and
 * Submit. Bots open it (above), and a server's application forms use the
 * same model (proposal 0011), so both are filled in here. `send` gets the
 * checked answers; a failure stays in the sheet with `failText`'s sentence.
 */
export function ModalFormSheet({
  modal,
  serverId,
  onClose,
  send,
  failText,
  intro,
  submitLabel,
  preview,
  testID = "interaction-modal",
}: {
  modal: Modal;
  serverId?: string;
  onClose: () => void;
  send: (fields: ModalFieldValue[]) => Promise<unknown>;
  failText: (err: unknown) => string;
  /** drawn above the fields (an application form's description and rules) */
  intro?: ReactNode;
  submitLabel?: string;
  /** shown as people will see it, with nothing to send (an application form's editor) */
  preview?: boolean;
  testID?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const problemText = useProblemText();
  const items = useMemo(() => modalItems(modal.components), [modal.components]);
  const fields = useMemo(() => items.flatMap((i) => (i.kind === "field" ? [i] : [])), [items]);
  const [values, setValues] = useState<Record<string, ModalValue>>(() => Object.fromEntries(fields.map((f) => [f.component.custom_id, initialModalValue(f.component)])));
  const [files, setFiles] = useState<Record<string, { id: string; name: string }[]>>({});
  const [uploading, setUploading] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [bad, setBad] = useState<string>();

  const set = (customId: string, value: ModalValue) => {
    setValues((v) => ({ ...v, [customId]: value }));
    setError(undefined);
    setBad(undefined);
  };

  async function addFiles(c: Extract<ModalComponent, { type: "FileUpload" }>) {
    const max = c.max_values ?? 1;
    const have = files[c.custom_id] ?? [];
    const room = Math.max(0, max - have.length);
    const result = await DocumentPicker.getDocumentAsync({ multiple: room > 1, copyToCacheDirectory: true, type: pickerTypes(c.file_types) });
    if (result.canceled) return;
    // the server refuses the whole form for one file of a type it does not take: check before uploading
    const wrong = result.assets.find((a) => !fileTypeAllowed(c.file_types, a.name, a.mimeType));
    if (wrong) {
      const name = wrong.name;
      setError(t`"${name}" is not a type of file this form accepts.`);
      return;
    }
    // more than fit: the first ones are kept, as on the web
    const chosen = result.assets.slice(0, room);
    if (!chosen.length) {
      setError(t`This field takes at most ${max} files.`);
      return;
    }
    setError(undefined);
    setUploading((n) => n + 1);
    try {
      const added: { id: string; name: string }[] = [];
      for (const a of chosen) {
        const fileId = await uploadOptionFile(client, { uri: a.uri, name: a.name, type: a.mimeType ?? "application/octet-stream", size: a.size });
        added.push({ id: fileId, name: a.name });
      }
      setFiles((f) => ({ ...f, [c.custom_id]: [...(f[c.custom_id] ?? []), ...added] }));
    } catch {
      setError(t`The file could not be uploaded. It may be too large.`);
    } finally {
      setUploading((n) => n - 1);
    }
  }

  async function submit() {
    if (preview || sending || uploading) return;
    const fileIds = Object.fromEntries(Object.entries(files).map(([k, list]) => [k, list.map((f) => f.id)]));
    const problem = modalProblem(fields, values, fileIds);
    if (problem) {
      setError(problemText(problem));
      setBad(fields.find((f) => f.label === problem.label)?.component.custom_id);
      return;
    }
    setSending(true);
    try {
      await send(modalAnswers(fields, values, fileIds));
      onClose();
    } catch (err) {
      setSending(false);
      setError(failText(err));
    }
  }

  const fieldView = (item: Extract<ModalItem, { kind: "field" }>) => {
    const c = item.component;
    const value = values[c.custom_id];
    const invalid = bad === c.custom_id;
    switch (c.type) {
      case "TextInput":
        return (
          <TextField
            label={modalFieldRequired(c) ? `${item.label} *` : item.label}
            accessibilityLabel={item.label}
            helper={item.description}
            value={typeof value === "string" ? value : ""}
            onChangeText={(text) => set(c.custom_id, text)}
            placeholder={c.placeholder ?? undefined}
            maxLength={c.max_length ?? MODAL_TEXT_MAX}
            multiline={c.style === "Paragraph"}
            numberOfLines={c.style === "Paragraph" ? 5 : undefined}
            style={c.style === "Paragraph" ? { minHeight: 112, textAlignVertical: "top" } : undefined}
            error={invalid ? error : undefined}
            testID={`modal-field-${c.custom_id}`}
          />
        );
      case "Checkbox":
        return (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
            <View style={{ flex: 1 }}>
              <FieldLabel label={item.label} description={item.description} />
            </View>
            <Toggle label={item.label} value={!!value} onChange={(v) => set(c.custom_id, v)} testID={`modal-field-${c.custom_id}`} />
          </View>
        );
      case "RadioGroup":
      case "CheckboxGroup": {
        const multi = c.type === "CheckboxGroup";
        const list = multi ? (Array.isArray(value) ? value : []) : [];
        const max = multi ? (c.max_values ?? c.options.length) : 1;
        return (
          <View style={{ gap: 8 }}>
            <FieldLabel label={item.label} description={item.description} required={modalFieldRequired(c)} />
            <View accessibilityRole={multi ? undefined : "radiogroup"} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {c.options.map((o) => (
                <Chip
                  key={o.value}
                  radio={!multi}
                  label={o.label}
                  selected={multi ? list.includes(o.value) : value === o.value}
                  onPress={() => set(c.custom_id, multi ? toggleValue(list, o.value, max) : o.value)}
                  testID={`modal-option-${c.custom_id}-${o.value}`}
                />
              ))}
            </View>
          </View>
        );
      }
      case "FileUpload": {
        const list = files[c.custom_id] ?? [];
        return (
          <View style={{ gap: 8 }}>
            <FieldLabel label={item.label} description={item.description} required={modalFieldRequired(c)} />
            {list.map((f) => (
              <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <AText autoDir variant="label" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
                  {f.name}
                </AText>
                <Button
                  size="sm"
                  variant="ghost"
                  label={t`Remove`}
                  accessibilityLabel={t`Remove ${f.name}`}
                  onPress={() => setFiles((all) => ({ ...all, [c.custom_id]: (all[c.custom_id] ?? []).filter((x) => x.id !== f.id) }))}
                />
              </View>
            ))}
            {/* full: no more files to choose (web) */}
            {list.length < (c.max_values ?? 1) ? (
              <Button variant="tonal" icon="file" label={uploading ? t`Uploading…` : t`Choose a file`} disabled={!!uploading} onPress={() => void addFiles(c)} />
            ) : null}
          </View>
        );
      }
      default:
        if (!isSelect(c)) return null;
        return (
          <View style={{ gap: 8 }}>
            <FieldLabel label={item.label} description={item.description} required={modalFieldRequired(c)} />
            <PickField
              label={item.label}
              options={menuOptions(client, c, serverId)}
              values={Array.isArray(value) ? value : []}
              min={c.min_values ?? 1}
              max={Math.max(1, c.max_values ?? 1)}
              placeholder={c.placeholder ?? undefined}
              onChange={(next) => set(c.custom_id, next)}
              invalid={invalid}
              testID={`modal-field-${c.custom_id}`}
            />
          </View>
        );
    }
  };

  return (
    <SheetModal visible onClose={onClose} dismissible={false} grabber handleOnly testID={testID} detents={[0.92]}>
      <View style={{ flex: 1 }}>
        <AText autoDir variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header" style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
          {modal.title}
        </AText>
        {/* keyboard props per platform; the focused field scrolls into view above the keyboard */}
        <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 16 }}>
          {intro}
          {items.map((item, i) =>
            item.kind === "text" ? (
              <MessageContent key={`t${i}`} content={item.content} serverId={serverId} />
            ) : (
              <View key={item.component.custom_id}>{fieldView(item)}</View>
            ),
          )}
          <InlineError message={bad ? undefined : error} />
        </KeyboardScrollView>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.divider }}>
          {preview ? (
            <Button label={t`Close preview`} onPress={onClose} testID="interaction-modal-close" />
          ) : (
            <>
              <Button variant="ghost" label={t`Cancel`} onPress={onClose} testID="interaction-modal-cancel" />
              <Button label={uploading ? t`Uploading…` : (submitLabel ?? t`Submit`)} status={sending ? "submitting" : "ready"} disabled={!!uploading} onPress={() => void submit()} testID="interaction-modal-submit" />
            </>
          )}
        </View>
      </View>
    </SheetModal>
  );
}

import { useLingui } from "@lingui/react/macro";
import { plural } from "@lingui/core/macro";
import type { Channel, Server } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { showError } from "@/ui/kit/toast";
import { RowGroup } from "@/ui/app/parts";
import { Sheet } from "@/ui/kit/Sheet";
import { Button } from "@/ui/kit";
import { channelIcon } from "@/ui/app/ServerPanel";
import { TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { describeError } from "@/auth/errorText";
import { Icon, type IconName } from "@/ui/Icon";

import { ConfirmDialog, ControlRow, SettingsPage, SettingsSection, Toggle } from "../parts";
import { ChannelOrderList } from "./ChannelOrder";
import { EmptyCard, RowTool as Tool } from "./controls";
import { PickerSheet, SelectPill } from "@/ui/kit/Select";
import { RadioDot } from "@/ui/kit/Checkbox";
import { editServer } from "@/ui/server/serverEdit";
import { radius } from "@/theme/tokens";

const SLOWMODE = [0, 5, 10, 30, 60, 300, 600, 1800, 3600, 7200, 21600];
/** room sizes offered; the current one is added when it is not here */
const ROOM = [0, 2, 3, 4, 5, 8, 10, 15, 20, 25, 50, 75, 99];

function duration(seconds: number, locale: string) {
  const unit = seconds >= 3600 ? "hour" : seconds >= 60 ? "minute" : "second";
  const value = unit === "hour" ? seconds / 3600 : unit === "minute" ? seconds / 60 : seconds;
  return new Intl.NumberFormat(locale === "zh-Hans" ? "zh-CN" : locale, { style: "unit", unit, unitDisplay: "long" }).format(value);
}

/** Options in a bottom sheet (web: select); it lives in ./controls with the other shared controls */
export { PickerSheet };

function ChannelRow({ channel, first, canManage }: { channel: Channel; first: boolean; canManage: boolean }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const f = useFields(channel, (c) => ({
    name: c.name,
    voice: c.isVoice,
    slowmode: (c as unknown as { slowmode?: number }).slowmode ?? 0,
    max: c.voice?.maxUsers ?? 0,
    description: (c.description ?? "").split("\n")[0],
    mature: c.mature,
    icon: channelIcon(c),
  }));
  const [picker, setPicker] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!f) return null;
  const channelName = f.name;
  const summary = (f.voice ? t`Nobody in the room` : f.description || t`Text channel`) + (f.mature ? ` · ${t`Age-restricted`}` : "");
  const choice = f.voice
    ? f.max === 0
      ? t`No limit`
      : t`${plural(f.max, { one: "# person", other: "# people" })}`
    : f.slowmode === 0
      ? t`Slow mode off`
      : t`Slow mode: ${duration(f.slowmode, i18n.locale)}`;
  return (
    <View style={{ paddingVertical: 8, paddingStart: 16, paddingEnd: 4, gap: 4 }}>
      {/* the divider inset 16 like every box of rows */}
      {!first ? <View pointerEvents="none" style={{ position: "absolute", top: 0, start: 16, end: 16, height: 1, backgroundColor: palette.borderSubtle }} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name={f.icon} size="lg" color={palette.iconNeutral} />
        <View style={{ flex: 1 }}>
          <AText autoDir variant="bodyLarge" weight="medium" color={palette.fg} numberOfLines={1}>
            {f.name}
          </AText>
          <AText variant="small" color={palette.muted} numberOfLines={1}>
            {summary}
          </AText>
        </View>
        {canManage ? (
          <>
            <Tool icon="gear-six" testID={`channel-settings-${channel.id}`} label={t`Channel settings`} onPress={() => router.push({ pathname: "/channel-settings/[id]", params: { id: channel.id } })} />
            <Tool icon="trash" label={t`Delete channel`} danger onPress={() => setDeleting(true)} />
          </>
        ) : null}
      </View>
      {canManage ? (
        <View style={{ paddingStart: 32 }}>
          <SelectPill label={f.voice ? t`Room size of ${channelName}` : t`Slow mode in ${channelName}`} value={choice} onPress={() => setPicker(true)} />
        </View>
      ) : null}
      {f.voice ? (
        <PickerSheet
          visible={picker}
          title={t`Room size of ${channelName}`}
          value={f.max}
          onClose={() => setPicker(false)}
          // 0 takes the limit away (null would mean "no change")
          onPick={(v) => void channel.edit({ voice: { max_users: v } } as never).catch(showError)}
          options={(ROOM.includes(f.max) ? ROOM : [...ROOM, f.max].sort((a, b) => a - b)).map((n) => ({
            value: n,
            label: n === 0 ? t`No limit` : t`${plural(n, { one: "# person", other: "# people" })}`,
          }))}
        />
      ) : (
        <PickerSheet
          visible={picker}
          title={t`Slow mode in ${channelName}`}
          value={f.slowmode}
          onClose={() => setPicker(false)}
          onPick={(v) => void channel.edit({ slowmode: v } as never).catch(showError)}
          options={SLOWMODE.map((n) => ({ value: n, label: n === 0 ? t`Slow mode off` : t`Slow mode: ${duration(n, i18n.locale)}` }))}
        />
      )}
      <ConfirmDialog
        visible={deleting}
        title={t`Delete ${channelName}?`}
        text={t`Once it's deleted, there's no going back.`}
        confirm={t`Delete`}
        onClose={() => setDeleting(false)}
        onConfirm={() => channel.delete()}
      />
    </View>
  );
}

type CreateKind = "Text" | "Voice" | "Stage" | "Announcement" | "Forum";

/** Channels (web: server settings › Channels): applies at once */
export function ChannelsPage({ server }: { server: Server }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const canManage = server.havePermission("ManageChannel");
  const layout = useSolid(
    useCallback(
      () =>
        JSON.stringify(
          server.orderedChannels.map((cat) => ({ id: cat.id, title: cat.title, channels: cat.channels.filter(Boolean).map((c) => c.id) })),
        ),
      [server],
    ),
  );
  const categories = useMemo(() => JSON.parse(layout) as { id: string; title: string; channels: string[] }[], [layout]);
  const stats = useFields(server, (s) => ({
    text: s.channels.filter((c) => !c.isVoice).length,
    voice: s.channels.filter((c) => c.isVoice).length,
    categories: (s.categories ?? []).length,
  }));

  const [creating, setCreating] = useState<{ category?: string } | null>(null);
  const [kind, setKind] = useState<CreateKind>("Text");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [newCategory, setNewCategory] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string>();
  const [reordering, setReordering] = useState(false);

  const create = async () => {
    if (!name.trim()) return setError(t`Please fill in this field.`);
    setBusy(true);
    setError(undefined);
    try {
      await server.createChannel({
        type: kind === "Voice" || kind === "Stage" ? "Voice" : kind === "Forum" ? "Forum" : "Text",
        name: name.trim(),
        description: description.trim() || undefined,
        announcement: kind === "Announcement" || undefined,
        voice: kind === "Stage" ? ({ stage: true } as never) : undefined,
        category: creating?.category && creating.category !== "default" ? creating.category : undefined,
        private: isPrivate || undefined,
      } as never);
      setCreating(null);
      setName("");
      setDescription("");
      setPrivate(false);
      setKind("Text");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const addCategory = async () => {
    if (!categoryName.trim()) return;
    setBusy(true);
    setCategoryError(undefined);
    try {
      const id = `${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const title = categoryName.trim();
      // built when its turn comes: an edit still on its way (a switch on Overview) is not undone
      await editServer(server, (s) => ({ categories: [...(s.categories ?? []).map((c) => ({ id: c.id, title: c.title, channels: c.channels })), { id, title, channels: [] }] }));
      setNewCategory(false);
      setCategoryName("");
    } catch (err) {
      setCategoryError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const kinds: { value: CreateKind; title: string; text: string; icon: IconName }[] = [
    { value: "Text", title: t`Text`, text: t`Messages, images, GIFs and links`, icon: "hash" },
    { value: "Voice", title: t`Voice`, text: t`Talk, video and screen sharing`, icon: "speaker-high" },
    { value: "Stage", title: t`Stage`, text: t`Speakers talk, everyone else listens and can ask to speak.`, icon: "waveform" },
    { value: "Announcement", title: t`Announcement`, text: t`News and updates. Only moderators post, everyone reads.`, icon: "megaphone" },
    { value: "Forum", title: t`Forum`, text: t`Posts with a title and tags; each post has its own conversation.`, icon: "note-pencil" },
  ];

  return (
    <SettingsPage title={t`Channels`} description={t`The channels and their categories.`} testID="server-channels">
      {/* no "Text channels" title over counts that include voice rooms (web 26.4.0) */}
      <SettingsSection
        title=""
        description={t`Every channel by category. Change slow mode and room size here; the gear opens all settings of a channel.`}
      >
        {canManage ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
            <Button testID="new-category" label={t`New category`} icon="folder-plus" variant="tonal" onPress={() => setNewCategory(true)} />
            <Button testID="new-channel" label={t`New channel`} icon="plus" onPress={() => setCreating({})} />
            {reordering ? null : <Button testID="reorder-channels" label={t`Reorder`} icon="arrows-down-up" variant="tonal" onPress={() => setReordering(true)} />}
          </View>
        ) : null}
        {stats ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[
              [t`Text channels`, stats.text],
              [t`Voice rooms`, stats.voice],
              [t`Categories`, stats.categories],
            ].map(([label, value]) => (
              <View key={String(label)} style={{ flexBasis: "40%", flexGrow: 1, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.box, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.cardBorder, gap: 4 }}>
                <AText variant="titleTight" weight="bold" color={palette.header}>
                  {String(value)}
                </AText>
                <AText variant="small" color={palette.muted}>
                  {String(label)}
                </AText>
              </View>
            ))}
          </View>
        ) : null}
      </SettingsSection>

      {reordering && canManage ? (
        <SettingsSection title={t`Order`}>
          <ChannelOrderList server={server} onDone={() => setReordering(false)} />
        </SettingsSection>
      ) : null}

      {reordering ? null : categories.map((cat) => {
        // channels without a category: at the top, with no title (web ChannelsSettings 26.4.0)
        if (cat.id === "default" && cat.channels.length === 0) return null;
        const title = cat.id === "default" ? "" : cat.title;
        return (
          <SettingsSection
            key={cat.id}
            title={title}
            aside={
              // channels without a category have no heading: a lone "+" floated on an empty line ("New channel" is above)
              canManage && cat.id !== "default" ? (
                <View style={{ flexDirection: "row" }}>
                  <Tool icon="plus" label={t`Add a channel here`} onPress={() => setCreating({ category: cat.id })} />
                  {cat.id !== "default" ? (
                    <Tool
                      icon="gear-six"
                      testID={`category-settings-${cat.id}`}
                      label={t`Category settings`}
                      onPress={() => router.push({ pathname: "/category-settings/[id]/[category]", params: { id: server.id, category: cat.id } })}
                    />
                  ) : null}
                  {cat.id !== "default" ? <Tool icon="trash" label={t`Delete category`} danger onPress={() => setDeletingCategory(cat.id)} /> : null}
                </View>
              ) : undefined
            }
          >
            {cat.channels.length === 0 ? (
              <EmptyCard icon="folder" title={t`No channels yet`} text={t`Use + to add the first one to this category.`} />
            ) : (
              <RowGroup>
                {cat.channels.map((id, i) => {
                  const channel = server.channels.find((c) => c.id === id);
                  return channel ? (
                    <ChannelRow
                      key={id}
                      channel={channel}
                      first={i === 0}
                      canManage={canManage}
                    />
                  ) : null;
                })}
              </RowGroup>
            )}
          </SettingsSection>
        );
      })}

      <Sheet visible={!!creating} onClose={() => setCreating(null)} testID="create-channel">
        <AText variant="subheading" weight="bold" color={palette.header}>
          {t`Create channel`}
        </AText>
        <AText variant="body" color={palette.fg2}>
          {t`Channels are where your community talks.`}
        </AText>
        <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
          {t`Type`}
        </AText>
        <RowGroup>
          {kinds.map((k, i) => (
            <Pressable key={k.value} testID={`channel-kind-${k.value}`} accessibilityRole="radio" accessibilityState={{ checked: kind === k.value }} aria-checked={kind === k.value} onPress={() => setKind(k.value)} style={({ pressed }) => ({ backgroundColor: pressed ? palette.navSelected : "transparent" })}>
              <ControlRow
                first={i === 0}
                icon={k.icon}
                title={k.title}
                description={k.text}
                control={<RadioDot on={kind === k.value} />}
              />
            </Pressable>
          ))}
        </RowGroup>
        <TextField label={t`Channel name`} value={name} onChangeText={setName} maxLength={32} error={error} testID="channel-name" />
        <TextField label={t`Description (optional)`} placeholder={t`What this channel is for`} value={description} onChangeText={setDescription} maxLength={1024} />
        <RowGroup>
          <ControlRow first title={t`Private channel`} description={t`Only you and the roles or members you add can see it.`} control={<Toggle label={t`Private channel`} value={isPrivate} onChange={setPrivate} />} />
        </RowGroup>
        <Button testID="channel-create" label={t`Create channel`} status={busy ? "submitting" : "ready"} onPress={() => void create()} fill />
      </Sheet>

      <Sheet visible={newCategory} onClose={() => setNewCategory(false)}>
        <AText variant="subheading" weight="bold" color={palette.header}>
          {t`Create a new category`}
        </AText>
        <TextField
          label={t`Name`}
          value={categoryName}
          onChangeText={(v) => {
            setCategoryName(v);
            setCategoryError(undefined);
          }}
          maxLength={32}
          error={categoryError}
          testID="category-name"
        />
        <Button testID="category-create" label={t`Create`} status={busy ? "submitting" : "ready"} disabled={!categoryName.trim()} onPress={() => void addCategory()} fill />
      </Sheet>

      <ConfirmDialog
        visible={!!deletingCategory}
        title={t`Delete category`}
        text={t`Its channels stay, and the same people keep seeing them. Once the category is deleted, there's no going back.`}
        confirm={t`Delete`}
        onClose={() => setDeletingCategory(null)}
        onConfirm={async () => {
          await editServer(server, (s) => ({ categories: (s.categories ?? []).filter((c) => c.id !== deletingCategory).map((c) => ({ id: c.id, title: c.title, channels: c.channels })) }));
        }}
      />
    </SettingsPage>
  );
}

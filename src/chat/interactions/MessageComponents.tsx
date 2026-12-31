import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { memo, type ReactNode, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { AText, Card, haptics, Icon, NoteBox, PressScale } from "@/ui/kit";

import { MessageContent } from "../MessageContent";
import { STRIPE, StartStripe } from "../rich/parts";
import { openLink, openViewer } from "../overlays";
import type { MessageBlockProps } from "../slots";
import { EmojiMark, useEmojiLabel } from "./EmojiMark";
import { useInteractionErrorText } from "./errorText";
import { cardBlocks, isSquareButton, knownBlocks, listSummary, type Restriction, restrictionAllows, safeColour, safeUrl } from "./logic";
import { isSelect, menuOptions, type SelectComponent, SelectSheet } from "./SelectSheet";
import { pressComponent, useInteractionState } from "./store";
import type { ButtonStyle, Component, ComponentBlock, MediaItem } from "./types";
import { radius } from "@/theme/tokens";
import { applyButtonForm } from "@/ui/applications/logic";
import { openApplyForm } from "@/ui/applications/store";

type Context = { channelId: string; messageId: string; serverId?: string; files: { id: string; url?: string; name?: string }[] };

/** Where a media item points: its own web link, or one of the message's files */
function mediaUrl(item: MediaItem, files: Context["files"]): string | undefined {
  if (item.url && safeUrl(item.url)) return item.url;
  if (item.attachment) return files.find((f) => f.id === item.attachment)?.url;
  return undefined;
}

/**
 * Blocks of a bot's message under its text (web: MessageComponents): rows
 * of buttons and menus, text, sections, image galleries, files, separators
 * and cards. On a phone the buttons are 44 px and wrap; a menu opens as a
 * sheet. Using one sends one interaction and shows progress until the bot
 * answers; a failure shows under it in plain words.
 *
 * Registered as a message block (slots.tsx), so MessageRow draws it.
 */
export const MessageComponentsBlock = memo(function MessageComponentsBlock({ message, serverId }: MessageBlockProps) {
  const data = useFields(message, (m) => ({
    blocks: JSON.stringify((m as unknown as { components?: unknown[] }).components ?? []),
    channelId: m.channelId,
    files: (m.attachments ?? []).map((a) => ({ id: a.id, url: a.createFileURL?.() ?? a.originalUrl, name: a.filename })),
  }));
  if (!data || data.blocks === "[]") return null;
  const blocks = knownBlocks(JSON.parse(data.blocks) as unknown[]);
  if (!blocks.length) return null;
  return <Blocks blocks={blocks} context={{ channelId: data.channelId, messageId: message.id, serverId, files: data.files }} />;
});

/** The same blocks for a private answer (it has no files of its own) */
export function ComponentBlocks({ blocks, channelId, messageId, serverId }: { blocks: unknown[] | undefined; channelId: string; messageId: string; serverId?: string }) {
  const list = knownBlocks(blocks);
  if (!list.length) return null;
  return <Blocks blocks={list} context={{ channelId, messageId, serverId, files: [] }} />;
}

function Blocks({ blocks, context }: { blocks: ComponentBlock[]; context: Context }) {
  return (
    // at most 520 px wide, as on the web (an iPad's wide chat)
    <View testID="message-components" style={{ gap: 8, marginTop: 4, maxWidth: 520 }}>
      {blocks.map((block, i) => (
        <BlockView key={i} block={block} context={context} />
      ))}
    </View>
  );
}

/** A bot's spoiler (web Veil): hidden behind a "Spoiler" cover until tapped */
function Veil({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [shown, setShown] = useState(false);
  const veiled = !!hidden && !shown;
  return (
    <View style={{ minWidth: 0 }}>
      <View
        pointerEvents={veiled ? "none" : "auto"}
        accessibilityElementsHidden={veiled}
        importantForAccessibility={veiled ? "no-hide-descendants" : "auto"}
        style={{ opacity: veiled ? 0 : 1 }}
      >
        {children}
      </View>
      {veiled ? (
        <Pressable
          testID="component-spoiler"
          accessibilityRole="button"
          accessibilityLabel={t`Spoiler`}
          onPress={() => setShown(true)}
          style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, minHeight: 44, borderRadius: radius.md, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}
        >
          <View style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: radius.full, justifyContent: "center", backgroundColor: palette.overlayShadeStrong }}>
            <AText variant="small" weight="bold" color={palette.onOverlay}>
              {t`Spoiler`}
            </AText>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

function BlockView({ block, context }: { block: ComponentBlock; context: Context }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  switch (block.type) {
    case "ActionRow": {
      // a row of emoji-only squares is a game board: the same layout in every language (web Row)
      const board = block.components.some((c) => c.type === "Button" && isSquareButton(c.label));
      return (
        <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 8 }, board ? { direction: "ltr", alignSelf: "flex-start" } : null]}>
          {block.components.map((c, i) => (
            <ComponentView key={(c as { custom_id?: string }).custom_id ?? i} component={c} context={context} />
          ))}
        </View>
      );
    }
    case "Text":
      return <MessageContent content={block.content} serverId={context.serverId} />;
    case "Section": {
      const thumb = block.thumbnail ? mediaUrl(block.thumbnail, context.files) : undefined;
      // the text, then its button at the end of the line, then the picture (web SectionRow)
      return (
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            {block.text.map((p, i) => (
              <MessageContent key={i} content={p} serverId={context.serverId} />
            ))}
          </View>
          {block.button ? (
            <View style={{ flexShrink: 0, marginTop: 2 }}>
              <ComponentView component={block.button} context={context} />
            </View>
          ) : null}
          {thumb ? (
            <Image source={{ uri: thumb }} style={{ width: 72, height: 72, borderRadius: radius.row }} contentFit="cover" blurRadius={block.thumbnail?.spoiler ? 28 : 0} accessibilityLabel={block.thumbnail?.description ?? t`Image`} />
          ) : null}
        </View>
      );
    }
    case "Gallery": {
      const items = block.items.map((item) => ({ item, url: mediaUrl(item, context.files) }));
      const viewer = items.flatMap(({ url }, i) => (url ? [{ id: `${context.messageId}-g${i}`, url, kind: "image" as const }] : []));
      return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, maxWidth: 360 }}>
          {items.map(({ item, url }, i) =>
            url ? (
              <Pressable
                key={i}
                accessibilityRole="imagebutton"
                accessibilityLabel={item.description ?? t`Image`}
                onPress={() => openViewer(viewer, viewer.findIndex((v) => v.url === url))}
                style={{ width: items.length === 1 ? 280 : 136, height: items.length === 1 ? 200 : 136, borderRadius: radius.row, overflow: "hidden", backgroundColor: palette.field }}
              >
                <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" blurRadius={item.spoiler ? 28 : 0} />
                {item.spoiler ? (
                  <View style={{ position: "absolute", bottom: 6, start: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full, backgroundColor: palette.overlayShadeStrong }}>
                    <AText variant="micro" weight="bold" color={palette.onOverlay}>
                      {t`Spoiler`}
                    </AText>
                  </View>
                ) : null}
              </Pressable>
            ) : (
              <View key={i} style={{ width: 136, height: 136, borderRadius: radius.row, backgroundColor: palette.field, alignItems: "center", justifyContent: "center", padding: 8 }}>
                <AText variant="caption" color={palette.muted} style={{ alignSelf: "stretch", textAlign: "center" }}>
                  {t`Image not available`}
                </AText>
              </View>
            ),
          )}
        </View>
      );
    }
    case "File": {
      const file = context.files.find((f) => f.id === block.attachment);
      if (!file?.url) return null;
      return (
        <View style={{ alignSelf: "flex-start", maxWidth: "100%" }}>
          <Veil hidden={block.spoiler}>
            <Pressable
              accessibilityRole="link"
              onPress={() => openLink(file.url!)}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: palette.field, maxWidth: "100%" }}
            >
              <Icon name="file" size="lg" color={palette.iconNeutral} />
              <AText autoDir variant="labelTight" weight="medium" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                {file.name ?? ""}
              </AText>
            </Pressable>
          </Veil>
        </View>
      );
    }
    case "Separator":
      return <View style={{ marginVertical: block.spacing === "Large" ? 8 : 2, height: block.divider === false ? 0 : 1, backgroundColor: palette.divider }} />;
    case "Container": {
      const accent = safeColour(block.accent ?? undefined);
      return (
        <Card padding={12} style={accent ? { overflow: "hidden", paddingStart: STRIPE + 12 } : undefined}>
          {accent ? <StartStripe colour={accent} /> : null}
          <Veil hidden={block.spoiler}>
            <View style={{ gap: 8 }}>
              {/* a card in a card is not drawn (web) */}
              {cardBlocks(block.components).map((inner, i) => (
                <BlockView key={i} block={inner} context={context} />
              ))}
            </View>
          </Veil>
        </Card>
      );
    }
    default:
      return null;
  }
}

/** Colours of a bot's button by style (web: ActionButton tones) */
function tone(palette: ReturnType<typeof useTheme>["palette"], style: Exclude<ButtonStyle, "Link">) {
  switch (style) {
    case "Primary":
      return { bg: palette.accent, fg: palette.onAccent };
    case "Success":
      return { bg: palette.online, fg: palette.onSuccess };
    case "Danger":
      return { bg: palette.dangerFill, fg: palette.onDanger };
    default:
      return { bg: palette.tonal, fg: palette.fg };
  }
}

/**
 * A bot button's size on a phone (web buttonBase `_phone`): 44 px tall, at
 * least 60 wide. An emoji alone is up to 60 wide but shares its row with the
 * others (at least 44), so a row of five fits one line on a phone instead of
 * leaving the last one alone below; a game board still lines up
 */
const buttonBox = (square: boolean) =>
  ({
    minHeight: 44,
    minWidth: square ? 44 : 60,
    ...(square ? { flexGrow: 1, flexBasis: 0, maxWidth: 60 } : { maxWidth: "100%" }),
    paddingHorizontal: square ? 0 : 12,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  }) as const;

/** The emoji and words of a button: 14 px medium, an emoji beside words at 1.375× (web) */
function ButtonFace({ emoji, label, color, square }: { emoji?: string; label?: string; color: string; square: boolean }) {
  return (
    <>
      {emoji ? <EmojiMark emoji={emoji} size={square ? 20 : 19} /> : null}
      {label ? (
        <AText variant="labelTight" weight="medium" color={color} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </AText>
      ) : null}
    </>
  );
}

function ComponentView({ component, context }: { component: Component; context: Context }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const errorText = useInteractionErrorText();
  const customId = (component as { custom_id?: string }).custom_id;
  const key = customId ? `${context.messageId}:${customId}` : "";
  const busy = useInteractionState((s) => (key ? !!s.busy[key] : false));
  const failure = useInteractionState((s) => (key ? s.componentErrors[key] : undefined));
  const roles = useFields(context.serverId ? client.serverMembers.getByKey({ server: context.serverId, user: client.user?.id ?? "" }) : undefined, (m) => m.roles ?? []);
  const allowed = restrictionAllows((component as { restrict?: Restriction }).restrict, client.user?.id, roles ?? []);
  const [open, setOpen] = useState(false);
  const emojiLabel = useEmojiLabel(component.type === "Button" ? component.emoji : undefined);
  // what a menu last sent: it stays shown until the bot changes the menu (web `committed`)
  const shape = isSelect(component) ? JSON.stringify(component) : "";
  const [committed, setCommitted] = useState<{ shape: string; values: string[] }>();

  const use = (values?: string[]) => {
    if (!customId) return;
    haptics.light();
    // a server's application panel (proposal 0011): the app opens the form itself, nothing goes to a bot
    const applyForm = applyButtonForm(customId);
    const applyServer = applyForm ? context.serverId || client.channels.get(context.channelId)?.serverId : undefined;
    if (applyForm && applyServer) {
      openApplyForm(applyServer, applyForm);
      return;
    }
    pressComponent(client, context.channelId, context.messageId, customId, values).catch(() => {
      // the failure shows under this component (componentErrors)
    });
  };

  let control = null;
  if (component.type === "Button") {
    // an application panel's default "Apply" in the reader's language (proposal 0011)
    const given = component.label?.trim();
    const label = given === "Apply" && applyButtonForm(customId) ? t({ message: "Apply", context: "applications" }) : given;
    const square = isSquareButton(label);
    const name = label || emojiLabel;
    if (component.style === "Link") {
      const url = component.url ? safeUrl(component.url) : undefined;
      control = (
        <PressScale
          accessibilityRole="link"
          accessibilityLabel={name}
          disabled={!url || component.disabled}
          onPress={() => url && openLink(url)}
          style={{ ...buttonBox(false), gap: 6, backgroundColor: palette.tonal, opacity: component.disabled ? 0.5 : 1 }}
        >
          <ButtonFace emoji={component.emoji} label={label} color={palette.fg} square={false} />
          <Icon name="arrow-square-out" size="md" color={palette.iconMuted} />
        </PressScale>
      );
    } else {
      const c = tone(palette, component.style);
      const off = component.disabled || busy || !allowed;
      control = (
        <PressScale
          testID={customId ? `component-${customId}` : undefined}
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityState={{ disabled: off, busy }}
          accessibilityHint={allowed ? undefined : t`Only some people can use this.`}
          disabled={off}
          onPress={() => use()}
          style={{ ...buttonBox(square), backgroundColor: c.bg, opacity: component.disabled || !allowed ? 0.5 : 1 }}
        >
          {/* waiting for the bot: the spinner covers the label and the width stays (web) */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, flexShrink: 1, opacity: busy ? 0 : 1 }}>
            <ButtonFace emoji={component.emoji} label={label} color={c.fg} square={square} />
          </View>
          {busy ? (
            <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator size="small" color={c.fg} />
            </View>
          ) : null}
        </PressScale>
      );
    }
  } else if (isSelect(component)) {
    const select = component as SelectComponent;
    const options = menuOptions(client, select, context.serverId);
    const max = Math.max(1, select.max_values ?? 1);
    const min = select.min_values ?? 1;
    const defaults = select.type === "StringSelect" ? select.options.filter((o) => o.default).map((o) => o.value) : (select.default_values ?? []);
    const current = committed && committed.shape === shape ? committed.values : defaults;
    const picked = options.filter((o) => current.includes(o.value));
    const summary = listSummary(
      picked.map((o) => o.label),
      i18n.locale,
    );
    const placeholder = select.placeholder ?? t`Make a selection`;
    const off = select.disabled || busy || !allowed;
    control = (
      // in a message the field stays compact: at most 400 px (web SelectRoot)
      <View style={{ flexBasis: "100%", maxWidth: 400 }}>
        <Pressable
          testID={`component-select-${select.custom_id}`}
          accessibilityRole="button"
          accessibilityLabel={placeholder}
          accessibilityValue={picked.length ? { text: summary } : undefined}
          accessibilityHint={allowed ? undefined : t`Only some people can use this.`}
          accessibilityState={{ disabled: off, busy, expanded: open }}
          disabled={off}
          onPress={() => setOpen(true)}
          style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.fieldBorder, backgroundColor: palette.field, flexDirection: "row", alignItems: "center", gap: 8, opacity: select.disabled || !allowed ? 0.5 : 1 }}
        >
          {picked.length === 1 && picked[0].emoji ? <EmojiMark emoji={picked[0].emoji} /> : null}
          <AText autoDir variant="bodyTight" color={picked.length ? palette.fg : palette.muted} numberOfLines={1} style={{ flex: 1 }}>
            {picked.length ? summary : placeholder}
          </AText>
          {busy ? <ActivityIndicator size="small" color={palette.muted} /> : <Icon name="caret-down" size="md" color={palette.iconMuted} />}
        </Pressable>
        <SelectSheet
          visible={open}
          title={placeholder}
          options={options}
          selected={current}
          min={min}
          max={max}
          onClose={() => setOpen(false)}
          onSubmit={(values) => {
            setOpen(false);
            if (values.length < min || values.length > max) return;
            setCommitted({ shape, values });
            use(values);
          }}
          testID="component-select-sheet"
        />
      </View>
    );
  }
  if (!control) return null;
  return (
    <>
      {control}
      {failure ? (
        <View style={{ flexBasis: "100%" }}>
          <NoteBox tone="danger" inline>
            {errorText(failure)}
          </NoteBox>
        </View>
      ) : null}
    </>
  );
}

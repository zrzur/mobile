import { useLingui } from "@lingui/react/macro";
import { useHardwareBack } from "@/ui/kit/hardwareBack";
import type { Channel } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Fragment, type ReactNode, useState } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";
import { useSideMenuSlot } from "@/ui/app/sideMenuSlot";
import { useWide } from "@/ui/app/useWide";

import { ConfirmDialog, SettingsPage } from "../parts";
import { ListCategory, ListHead, ListRow, ListScreen, ScreenLoading } from "../server/controls";
import { WebhooksPanel } from "../server/Webhooks";
import { SettingsShellProvider, leaveSettings, useSettingsShell } from "../shell";
import { ChannelOverview } from "./ChannelOverview";
import { ChannelPermissions } from "./ChannelPermissions";
import { ForumTags } from "./ForumTags";
import { GroupPermissions } from "./GroupPermissions";
import { useChannelData } from "./data";
import { radius } from "@/theme/tokens";

type Page = "overview" | "tags" | "permissions" | "webhooks";

/**
 * Channel settings (web: ChannelSettings.tsx): a card, then Overview,
 * Permissions, Webhooks and Delete channel. Sub-pages live in local state,
 * like the role editor.
 */
export function ChannelSettings({ channel }: { channel: Channel }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const data = useChannelData(channel);
  const wide = useWide();
  const { value: shell, guard } = useSettingsShell();
  const [page, setPage] = useState<Page | null>(null);
  const [deleting, setDeleting] = useState(false);
  // wide: the list sits in the side panel and a page is always open beside it (Overview first)
  const shown: Page | null = wide ? (page ?? "overview") : page;
  const open = (next: Page) => (wide ? next !== shown && guard(() => setPage(next)) : setPage(next));
  // a phone: the system Back closes the open page, like the arrow at its top (it left the whole settings)
  useHardwareBack(!wide && !!page, () => setPage(null));

  const isGroup = data?.type === "Group";
  const showPermissions = !!data && data.type !== "SavedMessages" && data.managePermissions;
  // webhooks belong to server channels: a group never offers them
  const showWebhooks = !!data && !isGroup && !data.voice && data.manageWebhooks;
  const showDelete = !!data && !isGroup && data.manageChannel;
  const icon = isGroup ? "users-three" : data?.voice ? "speaker-high" : "hash";
  const lit = (id: Page) => (wide ? shown === id : undefined);

  const list = data ? (
    <ListScreen testID="channel-settings" menu={wide}>
      {/* web ChannelSettings on a phone: Back, the channel card, then the page list */}
      <ListHead
        backTestID="settings-back"
        onBack={leaveSettings}
        leading={
          <View style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.md }}>
            {data.icon ? <Image source={{ uri: data.icon }} style={{ width: 36, height: 36 }} /> : <Icon name={icon} size="lg" color={palette.fg2} />}
          </View>
        }
        name={data.name}
        sub={isGroup ? t`Group` : data.voice ? t`Voice channel settings` : t`Channel settings`}
      />

      <ListCategory title={t`General`}>
        <ListRow first testID="channel-settings-overview" icon="info" title={t`Overview`} selected={lit("overview")} onPress={() => open("overview")} />
        {data.forum && data.manageChannel ? <ListRow testID="channel-settings-tags" icon="bookmark-simple" title={t`Tags`} selected={lit("tags")} onPress={() => open("tags")} /> : null}
      </ListCategory>

      {showPermissions ? (
        <ListCategory title={t`User management`}>
          <ListRow first testID="channel-settings-permissions" icon="shield-check" title={t`Permissions`} selected={lit("permissions")} onPress={() => open("permissions")} />
        </ListCategory>
      ) : null}

      {showWebhooks ? (
        <ListCategory title={t`Integrations`}>
          <ListRow first testID="channel-settings-webhooks" icon="webhooks-logo" title={t`Webhooks`} selected={lit("webhooks")} onPress={() => open("webhooks")} />
        </ListCategory>
      ) : null}

      {showDelete ? (
        <ListCategory>
          <ListRow first danger testID="channel-settings-delete" icon="trash" title={t`Delete channel`} onPress={() => setDeleting(true)} />
        </ListCategory>
      ) : null}
    </ListScreen>
  ) : null;
  useSideMenuSlot(wide ? list : null, { cover: true });

  if (!data) return <ScreenLoading />;

  const channelName = data.name;
  const dialog = (
    <ConfirmDialog
      visible={deleting}
      title={t`Delete ${channelName}?`}
      text={t`Once it's deleted, there's no going back.`}
      confirm={t`Delete`}
      onClose={() => setDeleting(false)}
      onConfirm={async () => {
        const serverId = channel.serverId;
        await channel.delete();
        if (serverId) router.replace({ pathname: "/server/[id]", params: { id: serverId } });
        else router.replace("/home");
      }}
    >
      <View testID="channel-delete-subject" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.lg, backgroundColor: palette.field }}>
        <Icon name={icon} size="lg" color={palette.iconNeutral} />
        <View style={{ flex: 1 }}>
          <AText autoDir variant="bodyTight" weight="bold" color={palette.fg} numberOfLines={1}>
            {data.name}
          </AText>
          <AText variant="small" color={palette.muted}>
            {t`The channel and all of its messages`}
          </AText>
        </View>
      </View>
    </ConfirmDialog>
  );

  // a page: on a phone its Back returns to the list; in two panes the list is beside it
  const back = wide ? shell.rootBack : () => setPage(null);
  let content: ReactNode = null;
  if (shown === "overview") content = <ChannelOverview channel={channel} data={data} onBack={back} />;
  else if (shown === "tags") content = <ForumTags channel={channel} onBack={back} backLabel={data.name} />;
  else if (shown === "permissions")
    content = data.type === "Group" ? <GroupPermissions channel={channel} data={data} onBack={back} /> : <ChannelPermissions channel={channel} data={data} onBack={back} />;
  else if (shown === "webhooks" && channel.server)
    content = (
      <SettingsPage title={t`Webhooks`} backLabel={data.name} onBack={back} testID="channel-webhooks">
        <WebhooksPanel server={channel.server} channel={channel} />
      </SettingsPage>
    );

  if (wide)
    return (
      <SettingsShellProvider value={shell}>
        <Fragment key={shown ?? ""}>{content}</Fragment>
        {dialog}
      </SettingsShellProvider>
    );
  if (content) return content;
  return (
    <>
      {list}
      {dialog}
    </>
  );
}

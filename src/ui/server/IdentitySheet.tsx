import { useLingui } from "@lingui/react/macro";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { Sheet } from "@/ui/kit/Sheet";
import { AuthButton, TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { MemberLinkedRoles } from "./LinkedRoles";

type Picked = { uri: string; name: string; type: string };

/**
 * Your name, pronouns and picture on one server (web: ServerIdentity
 * modal). Server only; empty fields use your main profile.
 *
 * With `userId` (someone else): a moderator's view, as on the web. Their
 * nickname (Manage nicknames) and taking their server picture away (Remove
 * avatars); pronouns and linked roles stay theirs. Only for a member below
 * you (the menu checks).
 */
export function IdentitySheet({ serverId, userId, onClose }: { serverId: string; userId?: string; onClose: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const server = useServer(serverId);
  const other = !!userId && userId !== client.user?.id;
  const member = useSolid(
    useCallback(() => (other && userId ? client.serverMembers.getByKey({ server: serverId, user: userId }) : client.servers.get(serverId)?.member), [client, other, serverId, userId]),
  );
  const perms = useFields(server, (s) => ({
    name: s.name,
    canNick: s.havePermission(other ? "ManageNicknames" : "ChangeNickname"),
    canAvatar: s.havePermission(other ? "RemoveAvatars" : "ChangeAvatar"),
  }));
  const fields = useFields(member, (m) => ({
    nickname: m.nickname ?? "",
    pronouns: (m as unknown as { pronouns?: string }).pronouns ?? "",
    avatar: m.avatar ? m.animatedAvatarURL : undefined,
    mainAvatar: m.user?.avatarURL,
    displayName: m.user?.displayName ?? m.user?.username ?? "",
    mainPronouns: (m.user as unknown as { pronouns?: string } | undefined)?.pronouns,
  }));
  const me = perms && fields ? { ...perms, ...fields } : undefined;
  const [nickname, setNickname] = useState<string>();
  const [pronouns, setPronouns] = useState<string>();
  const [avatar, setAvatar] = useState<Picked | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  if (!server || !me) return null;
  const nick = nickname ?? me.nickname;
  const pro = pronouns ?? me.pronouns;
  const shownAvatar = avatar === null ? undefined : (avatar?.uri ?? me.avatar);
  const dirty = nickname !== undefined || pronouns !== undefined || avatar !== undefined;
  const serverName = me.name;

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    const a = result.assets?.[0];
    if (result.canceled || !a) return;
    setAvatar({ uri: a.uri, name: a.fileName ?? "avatar.jpg", type: a.mimeType ?? "image/jpeg" });
  };

  const save = async () => {
    if (saving || !member) return;
    setError(undefined);
    setSaving(true);
    try {
      const remove: string[] = [];
      const changes: Record<string, unknown> = { remove };
      if (nickname !== undefined) {
        if (nickname.trim()) changes.nickname = nickname.trim();
        else remove.push("Nickname");
      }
      if (avatar === null) remove.push("Avatar");
      else if (avatar) changes.avatar = await client.uploadFile("avatars", avatar as unknown as File);
      if (pronouns !== undefined) {
        if (pronouns.trim()) changes.pronouns = pronouns.trim();
        else remove.push("Pronouns");
      }
      await member.edit(changes as never);
      onClose();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} testID="server-identity">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="identification-card" size="xl" color={palette.accentText} />
        <AText variant="subheading" weight="bold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
          {other ? t`Edit ${me.displayName}'s identity` : t`Change identity on ${serverName}`}
        </AText>
      </View>
      <AText variant="body" color={palette.fg2}>
        {other ? t`Only on ${serverName}. An empty nickname shows their own name.` : t`Server only. Empty fields use your main profile.`}
      </AText>
      {me.canAvatar ? (
        <View style={{ alignItems: "center", gap: 8 }}>
          {other ? (
            // a moderator can take a server picture away, not choose one
            <Avatar url={shownAvatar ?? me.mainAvatar} name={me.displayName} size={112} />
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={t`Change server avatar`} onPress={() => void pick()} style={{ opacity: shownAvatar ? 1 : 0.6 }}>
              <Avatar url={shownAvatar ?? me.mainAvatar} name={me.displayName} size={112} />
            </Pressable>
          )}
          <AText variant="small" color={palette.fg2}>
            {shownAvatar ? t`Server avatar` : other ? t`Their main avatar` : t`Using your main avatar`}
          </AText>
          {shownAvatar ? (
            <Pressable accessibilityRole="button" onPress={() => setAvatar(null)} style={{ minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="trash" size="md" color={palette.fg2} />
              <AText variant="label" weight="semibold" color={palette.fg2}>
                {t`Remove`}
              </AText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {me.canNick ? <TextField testID="identity-nickname" label={t`Nickname`} value={nick} onChangeText={setNickname} maxLength={32} placeholder={me.displayName} autoComplete="off" /> : null}
      {other ? null : <TextField testID="identity-pronouns" label={t`Pronouns`} value={pro} onChangeText={setPronouns} maxLength={24} placeholder={me.mainPronouns ?? t`e.g. they/them`} autoComplete="off" />}
      {!other && server.member ? <MemberLinkedRoles server={server} memberRoles={[...(server.member.roles ?? [])]} /> : null}
      {error ? (
        <AText variant="small" color={palette.danger} accessibilityRole="alert">
          {error}
        </AText>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: "center" }}>
          <AText variant="bodyTight" weight="semibold" color={palette.fg2}>
            {t`Cancel`}
          </AText>
        </Pressable>
        <AuthButton status={saving ? "submitting" : "ready"} disabled={!dirty} onPress={() => void save()} testID="identity-save">
          {t`Save`}
        </AuthButton>
      </View>
    </Sheet>
  );
}

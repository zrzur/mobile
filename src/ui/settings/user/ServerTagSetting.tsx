import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { Avatar } from "@/ui/Avatar";
import { haptics } from "@/ui/kit/haptics";
import { ListRow } from "@/ui/kit/ListRow";
import { AText } from "@/ui/kit/Text";
import { ServerTag } from "@/ui/tags/ServerTag";
import { setServerTagOf, useServerTag, type WornServerTag } from "@/ui/tags/serverTags";

import { InlineError, SettingsSection } from "../parts";

/** One tag you can wear (`GET /users/@me/server_tags`) */
type WearableServerTag = WornServerTag & { server_name: string; server_icon?: { _id: string; tag?: string } | string | null };

type RawApi = { get(path: string): Promise<unknown>; patch(path: string, body: object): Promise<unknown> };

/** A server file's URL on the media server (web serverFileUrl) */
function serverFileUrl(mediaUrl: string | undefined, file: WearableServerTag["server_icon"]) {
  const id = !file ? undefined : typeof file === "string" ? file : file._id;
  if (!id || !mediaUrl) return undefined;
  const kind = typeof file === "object" && file?.tag ? file.tag : "icons";
  return `${mediaUrl}/${kind}/${encodeURIComponent(id)}`;
}

/**
 * Server tag (Zrzur 26.5, web ServerTagSetting): which of your servers'
 * tags stands after your name in chats, member lists and your profile, one
 * at a time, with a preview. Tapping a row wears it at once; tapping the
 * worn one again (or its x) takes it off.
 */
export function ServerTagSetting() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = client.user?.id;
  const worn = useServerTag(me);
  const [tags, setTags] = useState<WearableServerTag[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const media = client.configuration?.features?.autumn?.url;

  useEffect(() => {
    let live = true;
    (client.api as unknown as RawApi)
      .get("/users/@me/server_tags")
      .then((list) => live && setTags(Array.isArray(list) ? (list as WearableServerTag[]) : []))
      .catch(() => live && setTags([]));
    return () => {
      live = false;
    };
  }, [client]);

  /** Wear this tag (or, null, none): at once on screen, back if refused */
  const wear = async (tag: WearableServerTag | null) => {
    if (!me || saving) return;
    const before = worn ?? null;
    if ((tag?.server ?? null) === (before?.server ?? null)) return;
    setSaving(true);
    setError(undefined);
    haptics.selection();
    setServerTagOf(me, tag ? { server: tag.server, tag: tag.tag, badge: tag.badge, colour: tag.colour } : null);
    try {
      await (client.api as unknown as RawApi).patch("/users/@me", tag ? { server_tag: tag.server } : { remove: ["ServerTag"] });
    } catch (err) {
      setServerTagOf(me, before);
      setError(describeError(err));
      haptics.error();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSection title={t`Server tag`} description={t`The tag of one of your servers after your name, in chats, member lists and your profile.`}>
      <RowGroup>
        <ListRow
          first
          icon="eye"
          title={t`Preview`}
          below={
            <View testID="server-tag-preview" style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
              <AText autoDir variant="label" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                {client.user?.displayName ?? ""}
              </AText>
              <ServerTag look={worn ?? null} />
            </View>
          }
        />
        {tags === null ? null : tags.length ? (
          tags.map((tag) => {
            const on = worn?.server === tag.server;
            return (
              <ListRow
                key={tag.server}
                testID={`server-tag-row-${tag.server}`}
                disabled={saving}
                onPress={() => void wear(on ? null : tag)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: saving }}
                leading={<Avatar url={serverFileUrl(media, tag.server_icon)} name={tag.server_name} size={28} square />}
                title={tag.server_name}
                titleEnd={<ServerTag look={tag} />}
                description={on ? t`Beside your name everywhere.` : t`Not beside your name.`}
                end={
                  on ? (
                    <Pressable
                      testID="server-tag-remove"
                      accessibilityRole="button"
                      accessibilityLabel={t`Stop wearing the tag of ${tag.server_name}`}
                      disabled={saving}
                      hitSlop={8}
                      onPress={() => void wear(null)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                    >
                      <View style={{ width: 20, height: 20, margin: 2, borderRadius: radius.full, borderWidth: 2, borderColor: palette.accent, alignItems: "center", justifyContent: "center" }}>
                        <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.accent }} />
                      </View>
                    </Pressable>
                  ) : (
                    <View style={{ width: 20, height: 20, margin: 2, borderRadius: radius.full, borderWidth: 2, borderColor: palette.muted }} />
                  )
                }
              />
            );
          })
        ) : (
          <ListRow
            testID="server-tag-none"
            icon="identification-badge"
            title={t`No server tags yet`}
            description={t`When a server you are in turns on its tag, you can wear it here.`}
          />
        )}
      </RowGroup>
      {error ? <InlineError message={error} /> : null}
    </SettingsSection>
  );
}

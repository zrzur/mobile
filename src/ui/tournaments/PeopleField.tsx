import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useServer } from "@/client/hooks";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { MemberPickerSheet } from "@/ui/settings/channel/MemberPickerSheet";

/** A person's name as the server shows it */
export function usePersonName() {
  const client = useClient();
  return (id: string, serverId?: string) => {
    const member = serverId ? client.serverMembers.getByKey({ server: serverId, user: id }) : undefined;
    const user = client.users.get(id);
    return member?.nickname ?? user?.displayName ?? user?.username ?? "…";
  };
}

/** Load the people a page names who are not known here yet */
export function useLoadUsers(ids: string[]) {
  const client = useClient();
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    for (const id of key.split(",")) if (!client.users.get(id)) void client.users.fetch(id).catch(() => undefined);
  }, [client, key]);
}

/**
 * People chosen from the server (referees, commentators): each a chip with
 * a remove mark, then "Add" while there is room (`max`).
 */
export function PeopleField({ serverId, value, onChange, max, addLabel, pickTitle, disabled, testID }: { serverId: string; value: string[]; onChange: (ids: string[]) => void; max: number; addLabel: string; pickTitle: string; disabled?: boolean; testID: string }) {
  const { t } = useLingui();
  const client = useClient();
  const server = useServer(serverId);
  const nameOf = usePersonName();
  const [open, setOpen] = useState(false);
  useLoadUsers(value);
  return (
    <View testID={testID} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      {value.map((id) => (
        <Chip
          key={id}
          testID={`${testID}-${id}`}
          label={nameOf(id, serverId)}
          accessibilityLabel={t`Remove ${nameOf(id, serverId)}`}
          end={<Avatar url={client.users.get(id)?.avatarURL} name={nameOf(id, serverId)} size={16} />}
          icon="x"
          disabled={disabled}
          onPress={() => onChange(value.filter((v) => v !== id))}
        />
      ))}
      {value.length < max && server ? <Button size="sm" variant="tonal" icon="plus" label={addLabel} disabled={disabled} testID={`${testID}-add`} onPress={() => setOpen(true)} /> : null}
      {server ? (
        <MemberPickerSheet
          server={server}
          visible={open}
          title={pickTitle}
          exclude={value}
          onPick={(member) => {
            onChange([...value, member.id.user]);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
          testID={`${testID}-picker`}
        />
      ) : null}
    </View>
  );
}

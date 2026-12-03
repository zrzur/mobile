import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";

import { SheetHeader } from "@/ui/kit";
import { GroupRow, RowGroup } from "@/ui/app/parts";
import { Sheet } from "@/ui/kit/Sheet";

import { call, callStore } from "../call";
import { deafenLabel } from "../logic";
import { canShareScreen } from "../native";
import { useStoreFields } from "../store";

/**
 * A DM or group call's More (web: DmCallRoom PhoneControls MoreButton):
 * hearing, screen share (where this device can share) and voice settings.
 * A server call has no More: its bar holds share and the soundboard, its
 * top row hearing (web phoneCall.css).
 *
 * @param onAway leaving the call screen for another page (voice settings)
 */
export function CallMoreSheet({ visible, live, onClose, onAway }: { visible: boolean; live: boolean; onClose: () => void; onAway: (go: () => void) => void }) {
  const { t } = useLingui();
  const s = useStoreFields(callStore, ["status", "deafen", "canListen", "serverDeafened", "screenshare", "canVideo"] as const);
  const connected = s.status === "connected";
  const deaf = deafenLabel({ serverDeafened: s.serverDeafened, canListen: s.canListen, deafened: s.deafen });
  const then = (fn: () => void) => () => {
    onClose();
    // the next step once this sheet has slid away
    setTimeout(fn, 280);
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="call-more-sheet">
      <SheetHeader title={t`More`} />
      <RowGroup>
        <GroupRow
          first
          testID="call-more-deafen"
          icon={s.deafen ? "headphones-slash" : "headphones"}
          label={deaf === "serverDeafened" ? t`Server deafened` : deaf === "missing" ? t`Missing permission` : deaf === "undeafen" ? t`Undeafen` : t`Deafen`}
          selected={s.deafen}
          onPress={!s.canListen && !s.deafen ? undefined : () => void call.toggleDeafen()}
        />
        {canShareScreen() && live ? (
          <GroupRow
            testID="call-more-screenshare"
            icon="monitor-arrow-up"
            label={!s.canVideo && !s.screenshare ? t`Screen share unavailable` : s.screenshare ? t`Stop sharing` : t`Share screen`}
            selected={s.screenshare}
            onPress={!connected || (!s.canVideo && !s.screenshare) ? undefined : then(() => void call.toggleScreenshare())}
          />
        ) : null}
        <GroupRow
          testID="call-more-settings"
          icon="sliders-horizontal"
          label={t`Voice settings`}
          chevron
          onPress={then(() => onAway(() => router.push({ pathname: "/user-settings/[section]", params: { section: "voice" } })))}
        />
      </RowGroup>
    </Sheet>
  );
}

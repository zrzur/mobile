import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { Button } from "@/ui/kit/Button";
import { AText } from "@/ui/kit/Text";
import { BadgeMark } from "@/ui/profile/parts";

import { SettingsSection } from "../parts";
import { ApplicationsSection } from "./ApplicationsSection";
import { ProgramChecklist } from "./ProgramChecklist";
import { ProgramSheet } from "./ProgramSheet";
import { type BadgeApplication, CLOSED_STATUSES, type ProgramEligibility, applicationsOpen, programsApi, showsVerifiedServer } from "./programsApi";

/**
 * Server settings › Verified Server (web VerifiedServerApplication, on the
 * Discovery page; here under Overview › Discovery): to the owner only, while
 * the server takes badge applications. What the mark takes, the checklist
 * the server measured for this server, applying with the domain check (a
 * DNS TXT record or a file on the website), and where the application
 * stands: continue, withdraw, appeal. Otherwise it shows nothing.
 */
export function VerifiedServerSection({ server }: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const selfId = useSelfId();
  const owner = useFields(server, (v) => v.ownerId) === selfId;
  if (!showsVerifiedServer(owner, applicationsOpen(client))) return null;
  return (
    <SettingsSection title={t`Verified Server`} description={t`The Zrzur team's check that this is the official server of a real game, company, creator or project.`}>
      <VerifiedServer serverId={server.id} />
    </SettingsSection>
  );
}

function VerifiedServer({ serverId }: { serverId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [eligibility, setEligibility] = useState<ProgramEligibility>();
  // undefined: loading
  const [applications, setApplications] = useState<BadgeApplication[]>();
  const [sheet, setSheet] = useState<{ application?: BadgeApplication }>();
  const [tick, setTick] = useState(0);
  const changed = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    programsApi
      .eligibility(client, "verified_server", serverId)
      .then((result) => live && setEligibility(result))
      .catch(() => undefined);
    programsApi
      .mine(client)
      .then((list) => list.filter((entry) => entry.program === "verified_server" && entry.target_id === serverId))
      .catch(() => [] as BadgeApplication[])
      .then((list) => live && setApplications(list));
    return () => {
      live = false;
    };
  }, [client, serverId, tick]);

  const current = applications?.find((entry) => !CLOSED_STATUSES.has(entry.status));

  return (
    <View style={{ gap: 16 }} testID="verified-server-section">
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <BadgeMark id="server_verified" size={32} />
        <AText variant="smallLoose" color={palette.fg2} style={{ flex: 1 }}>
          {t`By application, reviewed by the Zrzur team: at least 10,000 genuine human members, 180 days, and proven ownership of the official website (DNS or website check).`}
        </AText>
      </View>

      {eligibility ? (
        <View style={{ gap: 8 }}>
          <AText variant="label" weight="semibold" color={palette.header} accessibilityRole="header">
            {t`What the server measured`}
          </AText>
          <ProgramChecklist program="verified_server" eligibility={eligibility} />
        </View>
      ) : null}

      {applications && !current ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Button label={t`Check and apply`} variant="tonal" size="sm" onPress={() => setSheet({})} testID="apply-verified_server" />
        </View>
      ) : null}

      {applications?.length ? <ApplicationsSection applications={applications} onContinue={(application) => setSheet({ application })} onChanged={changed} /> : null}

      {sheet ? (
        <ProgramSheet
          program="verified_server"
          target={serverId}
          application={sheet.application}
          onClose={() => {
            setSheet(undefined);
            changed();
          }}
        />
      ) : null}
    </View>
  );
}

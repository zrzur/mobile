import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/kit/Button";
import { ListRow } from "@/ui/kit/ListRow";
import { AText } from "@/ui/kit/Text";

import { useTeamLabels } from "./labels";
import { fileUrl } from "./logic";
import { TeamTag, openTeam } from "./TeamTag";
import type { Team } from "./types";

/** A team's logo: its picture, or its initials, in a rounded square */
export function TeamLogo({ team, size = 40 }: { team: Team; size?: number }) {
  const client = useClient();
  const media = client.configuration?.features?.autumn?.url;
  return <Avatar url={fileUrl(media, team.logo, "icons")} name={team.name} size={size} square />;
}

/** One team in a list: logo, name with its tag, what it plays and where */
export function TeamRow({ team, first, end, description, onPress, testID }: { team: Team; first?: boolean; end?: ReactNode; description?: string; onPress?: () => void; testID?: string }) {
  const labels = useTeamLabels();
  const parts = description ?? [team.games.slice(0, 3).join(", "), team.region ? labels.region(team.region) : ""].filter(Boolean).join(" · ");
  return (
    <ListRow
      size="lg"
      first={first}
      leading={<TeamLogo team={team} />}
      title={team.name}
      autoDir
      titleLines={1}
      titleEnd={<TeamTag team={{ id: team._id, tag: team.tag, colour: team.tag_colour ?? undefined }} inert />}
      description={parts || undefined}
      end={end}
      onPress={onPress ?? (() => openTeam(team._id))}
      testID={testID ?? `team-row-${team._id}`}
    />
  );
}

/** A titled block of a team page */
export function Block({ title, aside, children, testID }: { title?: string; aside?: ReactNode; children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ gap: 12 }}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </AText>
          {aside}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A number and what it counts, as Discover's tiles */
export function Tile({ value, label, testID }: { value: string; label: string; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 120, padding: 12, borderRadius: radius.md, backgroundColor: palette.field, gap: 2 }}>
      <AText testID={testID} variant="title" weight="bold" color={palette.header}>
        {value}
      </AText>
      <AText variant="small" color={palette.fg2} numberOfLines={2}>
        {label}
      </AText>
    </View>
  );
}

/**
 * What the captain's Feather adds, as a small text button that opens
 * Feather in your settings (the web app's Feather hint)
 */
export function FeatherHint({ label, testID }: { label: string; testID?: string }) {
  return (
    <View style={{ alignItems: "flex-start" }}>
      <Button size="sm" variant="text" label={label} testID={testID} onPress={() => router.push({ pathname: "/user-settings/[section]", params: { section: "plus" } })} />
    </View>
  );
}

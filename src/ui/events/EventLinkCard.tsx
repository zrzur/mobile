import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { memo, useEffect, useState } from "react";
import { View } from "react-native";

import type { OwnLink } from "@/chat/rich/ownLink";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { Button, Card } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";

import { DateMark } from "./EventCard";
import { eventWhen, placeChannel } from "./eventFormat";
import { fetchEvent, fetchEventLink, useServerEvent } from "./eventsStore";
import type { ServerEvent } from "./types";

type EventLink = Extract<OwnLink, { kind: "event" }>;

/** What the card shows, from the event or from its share link */
type Shown = {
  title: string;
  starts_at: string;
  ends_at?: string | null;
  status: ServerEvent["status"];
  serverName?: string;
  place?: string;
  /** The event's page in this app, when it is known */
  server?: string;
  event?: string;
};

/**
 * Card for an event link sent alone in a message (web EventLinkCard): the
 * day, the title, when and where, and View event, in place of the
 * website's preview. A link to an event you can't see says so, never
 * anything about the event.
 */
export const EventLinkCard = memo(function EventLinkCard({ link }: { link: EventLink }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  // an event this session keeps shows its changes at once
  const kept = useServerEvent(link.id);
  const [loaded, setLoaded] = useState<Shown>();
  const [missing, setMissing] = useState(false);

  const fromEvent = (event: ServerEvent): Shown => {
    const channel = placeChannel(event.place);
    return {
      title: event.title,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      status: event.status,
      serverName: client.servers.get(event.server)?.name,
      place: event.place.type === "External" ? event.place.location : channel ? client.channels.get(channel)?.name : undefined,
      server: event.server,
      event: event._id,
    };
  };

  useEffect(() => {
    if (kept) return;
    let live = true;
    const load: Promise<Shown> =
      link.server && link.id
        ? fetchEvent(client, link.server, link.id).then(fromEvent)
        : fetchEventLink(client, link.share ?? "").then((preview) => ({
            title: preview.title,
            starts_at: preview.starts_at,
            ends_at: preview.ends_at,
            status: preview.status,
            serverName: preview.server_name,
            server: preview.server ?? undefined,
            event: preview.event ?? undefined,
          }));
    load.then(
      (shown) => live && setLoaded(shown),
      () => live && setMissing(true),
    );
    return () => {
      live = false;
    };
    // fromEvent reads the stores at the time of the answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, link.server, link.id, link.share, kept]);

  const shown = kept ? fromEvent(kept) : loaded;
  const open = () => {
    if (shown?.server && shown.event) router.push({ pathname: "/event/[id]", params: { id: shown.event, server: shown.server } });
    else router.push(link.path as never);
  };

  if (!shown) {
    return (
      <Card testID="event-link-card" padding={12} style={{ maxWidth: 420, marginVertical: 4 }}>
        <AText variant="small" color={palette.muted}>
          {missing ? t`This event is not there any more, or you can't see where it takes place.` : t`Loading…`}
        </AText>
      </Card>
    );
  }

  const over = shown.status === "Completed" || shown.status === "Cancelled";
  const where = [shown.serverName, shown.place].filter(Boolean).join(" · ");
  return (
    <Card testID="event-link-card" padding={12} style={{ maxWidth: 420, marginVertical: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <DateMark startsAt={shown.starts_at} quiet={over} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AText autoDir variant="body" weight="semibold" color={palette.fg} numberOfLines={2}>
            {shown.title}
          </AText>
          <AText variant="small" color={shown.status === "Active" ? palette.accentText : palette.muted}>
            {shown.status === "Active"
              ? t`Happening now`
              : shown.status === "Cancelled"
                ? t`This event was called off.`
                : shown.status === "Completed"
                  ? t`Ended`
                  : eventWhen(shown, i18n.locale)}
          </AText>
          {where ? (
            <AText autoDir variant="small" color={palette.muted} numberOfLines={1}>
              {where}
            </AText>
          ) : null}
        </View>
      </View>
      <Button
        testID="event-link-view"
        size="sm"
        variant={shown.status === "Active" ? "primary" : "tonal"}
        label={t`View event`}
        onPress={open}
      />
    </Card>
  );
});

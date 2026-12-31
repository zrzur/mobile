import { useLingui } from "@lingui/react/macro";
import { File as SdkFile } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { memo, useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import type { OwnLink } from "@/chat/rich/ownLink";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { iconSize, radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { Button, Card, Icon, NoteBox } from "@/ui/kit";
import { AText } from "@/ui/kit/Text";

import { usePlace } from "./EventCard";
import { eventTimes, eventWhen } from "./eventFormat";
import { fetchEvent, fetchEventLink, setAnswer, useRsvp, useServerEvent, withdrawAnswer } from "./eventsStore";
import type { ServerEvent } from "./types";

type EventLink = Extract<OwnLink, { kind: "event" }>;

/** What the card shows, from the event or from its share link */
type Shown = {
  title: string;
  starts_at: string;
  ends_at?: string | null;
  status: ServerEvent["status"];
  serverName?: string;
  serverIcon?: string;
  place?: ServerEvent["place"];
  cover?: string;
  description?: string | null;
  interested?: number;
  /** The event's page in this app, when it is known */
  server?: string;
  event?: string;
};

/** Where it takes place, with the place's icon */
function PlaceLine({ place }: { place: ServerEvent["place"] }) {
  const { palette } = useTheme();
  const { icon, name } = usePlace({ place });
  if (!name) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon name={icon} size={iconSize.xs} color={palette.muted} />
      <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
        {name}
      </AText>
    </View>
  );
}

/**
 * Card for an event link sent alone in a message (web EventLinkCard):
 * picture, when, how many are interested, name, words, server and place, and
 * Interested, which answers in place. It stands for the website's preview. A link to an event you can't see says so, never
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
  /** What was just pressed, until the server has said it */
  const [pressed, setPressed] = useState<boolean>();
  const [error, setError] = useState<string>();

  const fromEvent = (event: ServerEvent): Shown => {
    const server = client.servers.get(event.server);
    return {
      title: event.title,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      status: event.status,
      serverName: server?.name,
      serverIcon: server?.iconURL,
      place: event.place,
      cover: event.cover ? new SdkFile(client, event.cover as never).createFileURL() : undefined,
      description: event.description,
      interested: event.interested_count,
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
  const mine = useRsvp(shown?.event);
  const open = () => {
    if (shown?.server && shown.event) router.push({ pathname: "/event/[id]", params: { id: shown.event, server: shown.server } });
    else router.push(link.path as never);
  };

  if (!shown) {
    return (
      <Card testID="event-link-card" padding={12} style={{ maxWidth: 432, marginVertical: 4 }}>
        <AText variant="small" color={palette.muted}>
          {missing ? t`This event is not there any more, or you can't see where it takes place.` : t`Loading…`}
        </AText>
      </Card>
    );
  }

  const over = shown.status === "Completed" || shown.status === "Cancelled";
  const interested = pressed ?? (mine?.answer === "Going" || mine?.answer === "Maybe");
  const toggle = async () => {
    if (!shown.server || !shown.event || pressed !== undefined) return;
    const next = !interested;
    setPressed(next);
    setError(undefined);
    try {
      if (next) await setAnswer(client, shown.server, shown.event, "Maybe");
      else await withdrawAnswer(client, shown.server, shown.event);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setPressed(undefined);
    }
  };
  const when = () => {
    const at = new Date(shown.starts_at);
    const time = eventTimes({ starts_at: shown.starts_at }, i18n.locale);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (at.toDateString() === new Date().toDateString()) return t`Today, ${time}`;
    if (at.toDateString() === tomorrow.toDateString()) return t`Tomorrow, ${time}`;
    return eventWhen(shown, i18n.locale);
  };
  return (
    <Card testID="event-link-card" padding={0} gap={0} style={{ width: "100%", maxWidth: 432, marginVertical: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={shown.title} onPress={open}>
        {shown.cover ? <Image source={{ uri: shown.cover }} style={{ width: "100%", height: 164 }} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <View style={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="calendar" size={iconSize.menu} color={over ? palette.muted : palette.accentText} />
            <AText variant="label" weight="semibold" color={over ? palette.muted : shown.status === "Active" ? palette.onlineText : palette.fg} style={{ flex: 1 }}>
              {shown.status === "Active"
                ? t`Happening now`
                : shown.status === "Cancelled"
                  ? t`This event was called off.`
                  : shown.status === "Completed"
                    ? t`Ended`
                    : when()}
            </AText>
            {shown.interested ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 20, paddingHorizontal: 8, borderRadius: radius.sm, backgroundColor: palette.tonal }}>
                <Icon name="users" size={iconSize.xs} color={palette.fg2} />
                <AText variant="caption" weight="semibold" color={palette.fg}>
                  {new Intl.NumberFormat(i18n.locale, { numberingSystem: "latn" }).format(shown.interested)}
                </AText>
              </View>
            ) : null}
          </View>
          <View style={{ gap: 6 }}>
            <AText autoDir variant="bodyLarge" weight="semibold" color={palette.fg} numberOfLines={3}>
              {shown.title}
            </AText>
            {shown.description ? (
              <AText autoDir variant="label" color={palette.fg2} numberOfLines={3}>
                {shown.description.trim()}
              </AText>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar url={shown.serverIcon} name={shown.serverName ?? ""} size={40} square />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AText autoDir variant="label" weight="semibold" color={palette.fg} numberOfLines={1}>
                {shown.serverName ?? ""}
              </AText>
              {shown.place ? <PlaceLine place={shown.place} /> : null}
            </View>
            {shown.event && shown.status === "Scheduled" ? (
              <Button
                testID="event-link-interested"
                size="sm"
                icon="bell"
                variant={interested ? "primary" : "tonal"}
                label={interested && mine?.answer === "Going" ? t({ message: "Going", context: "event answer" }) : t`Interested`}
                onPress={() => void toggle()}
              />
            ) : (
              <Button testID="event-link-view" size="sm" variant={shown.status === "Active" ? "primary" : "tonal"} label={t`View event`} onPress={open} />
            )}
          </View>
          {error ? <NoteBox>{error}</NoteBox> : null}
        </View>
      </Pressable>
    </Card>
  );
});

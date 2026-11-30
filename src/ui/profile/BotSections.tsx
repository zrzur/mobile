import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { User } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { Avatar } from "@/ui/Avatar";
import { Icon, type IconName } from "@/ui/Icon";
import { autoDirStyle } from "@/ui/kit/bidi";
import { openExternal } from "@/ui/kit/openLink";
import { AText } from "@/ui/kit/Text";

import { botCommands, botStanding, creatorShown, safeLink, SHOWN_COMMANDS } from "./botAbout";
import { Section, useInk } from "./parts";
import { openProfile } from "./store";

type PublicBot = Awaited<ReturnType<ReturnType<typeof useClient>["bots"]["fetchPublic"]>>;
type Commands = Awaited<ReturnType<ReturnType<typeof useClient>["bots"]["fetchPublicCommands"]>>;

// kept for the app session: opening the same bot again sends no request
const bots = new Map<string, Promise<PublicBot | undefined>>();
const commandLists = new Map<string, Promise<Commands | undefined>>();

export function usePublicBot(id: string | undefined): { bot?: PublicBot; loading: boolean } {
  const client = useClient();
  const [state, setState] = useState<{ id?: string; bot?: PublicBot; loading: boolean }>({ id, loading: !!id });
  useEffect(() => {
    if (!id) return;
    let live = true;
    let request = bots.get(id);
    if (!request) {
      request = client.bots.fetchPublic(id).catch(() => undefined);
      bots.set(id, request);
    }
    void request.then((bot) => live && setState({ id, bot, loading: false }));
    return () => {
      live = false;
    };
  }, [client, id]);
  if (!id) return { loading: false };
  return state.id === id ? state : { loading: true };
}

function useCommands(id: string): Commands | undefined {
  const client = useClient();
  const [state, setState] = useState<{ id: string; list?: Commands }>({ id });
  useEffect(() => {
    let live = true;
    let request = commandLists.get(id);
    if (!request) {
      request = client.bots.fetchPublicCommands(id).catch(() => undefined);
      commandLists.set(id, request);
    }
    void request.then((list) => live && setState({ id, list }));
    return () => {
      live = false;
    };
  }, [client, id]);
  return state.id === id ? state.list : undefined;
}

function Fact({ icon, children }: { icon: IconName; children: string }) {
  const ink = useInk();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 }}>
      <Icon name={icon} size="md" color={ink.muted} />
      <AText variant="smallLoose" color={ink.ink2} style={{ flexShrink: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/** A bot's slash commands (web ProfileCommands): after the person's sections, before Roles */
export function BotCommands({ user, first }: { user: User; first: boolean }) {
  const { t, i18n } = useLingui();
  const ink = useInk();
  const commands = botCommands(useCommands(user.id) as never, user.id, i18n.locale);
  if (!commands.length) return null;
  return (
    <Section first={first} title={t`Commands`}>
      <View style={{ gap: 6 }}>
        {commands.slice(0, SHOWN_COMMANDS).map((c) => (
          <View key={c.id} style={{ gap: 2 }}>
            <AText variant="label" weight="semibold" color={ink.ink} style={{ writingDirection: "ltr", textAlign: "left" }}>
              {`/${c.name}`}
            </AText>
            {c.description ? (
              <AText autoDir variant="small" color={ink.ink2}>
                {c.description}
              </AText>
            ) : null}
          </View>
        ))}
      </View>
      {commands.length > SHOWN_COMMANDS ? (
        <AText variant="small" color={ink.muted}>
          {t`and ${commands.length - SHOWN_COMMANDS} more — type / in a channel to see them all`}
        </AText>
      ) : null}
    </Section>
  );
}

/**
 * What a bot is and who made it (web ProfileBotAbout + ProfileOwner), near
 * the end of the profile: the warning when Zrzur has not verified it (the
 * mark beside the name covers verified and official bots), how many servers
 * it is in, its privacy policy and terms. About is left out when it has
 * nothing to say.
 */
export function BotAbout({ user, first }: { user: User; first: boolean }) {
  const { t } = useLingui();
  const ink = useInk();
  const client = useClient();
  const { bot, loading } = usePublicBot(user.id);
  const ownerId = (user.bot as { owner?: string } | undefined)?.owner;
  const creator = creatorShown(bot, ownerId, client.user?.id);
  // the space it will take while loading, so the parts below do not jump
  if (loading) return <View style={{ minHeight: 96 }} accessibilityElementsHidden />;
  const sections: React.ReactNode[] = [];
  if (bot) {
    const unverified = botStanding(user.officialBot, bot.verified) === "unverified";
    const privacy = safeLink(bot.privacyPolicyUrl);
    const terms = safeLink(bot.termsOfServiceUrl);
    if (unverified || bot.serverCount !== undefined || privacy || terms)
      sections.push(
        <Section key="about" first={first && sections.length === 0} title={t`About this bot`}>
          {unverified || bot.serverCount !== undefined ? (
            <View testID="bot-about" style={{ gap: 4 }}>
              {unverified ? <Fact icon="info">{t`Not verified by Zrzur`}</Fact> : null}
              {bot.serverCount !== undefined ? (
                <Fact icon="users-three">{plural(bot.serverCount, { 0: "Not in any servers yet", one: "In # server", other: "In # servers" })}</Fact>
              ) : null}
            </View>
          ) : null}
          {privacy || terms ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16 }}>
              {privacy ? (
                <Pressable accessibilityRole="link" onPress={() => void openExternal(privacy)} hitSlop={{ top: 12, bottom: 12 }} style={{ minHeight: 20, justifyContent: "center" }}>
                  <AText variant="smallLoose" color={ink.link}>
                    {t`Privacy policy`}
                  </AText>
                </Pressable>
              ) : null}
              {terms ? (
                <Pressable accessibilityRole="link" onPress={() => void openExternal(terms)} hitSlop={{ top: 12, bottom: 12 }} style={{ minHeight: 20, justifyContent: "center" }}>
                  <AText variant="smallLoose" color={ink.link}>
                    {t`Terms of service`}
                  </AText>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </Section>,
      );
  }
  if (creator) {
    const self = creator.kind === "self" ? client.user : undefined;
    const name = self ? self.displayName : creator.kind === "name" ? creator.name : "";
    sections.push(
      <Section key="creator" first={first && sections.length === 0} title={t`Created by`}>
        <Pressable
          testID="bot-creator"
          accessibilityRole={self ? "button" : "text"}
          disabled={!self}
          onPress={self ? () => openProfile(self.id) : undefined}
          style={{ alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <Avatar url={self?.animatedAvatarURL} name={name} size={24} />
          <AText variant="label" weight="semibold" color={ink.ink} style={autoDirStyle(name)}>
            {name}
          </AText>
        </Pressable>
      </Section>,
    );
  }
  return sections.length ? <View style={{ gap: 12 }}>{sections}</View> : null;
}

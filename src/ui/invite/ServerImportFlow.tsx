import { Trans, useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AuthButton, BackButton, ErrorBox } from "@/ui/auth/parts";
import { AText, Icon, KeyboardFooter, ScreenHeader, TextField, useLeaveGuard } from "@/ui/kit";
import { type IconName } from "@/ui/Icon";
import { KeyboardScrollView } from "@/ui/kit/keyboard";
import { copyToClipboard } from "@/ui/kit/share";

import {
  type ImportFailure,
  type ImportPreview,
  buildServer,
  codeIn,
  importFailure,
  openingChannelId,
  previewRows,
  readPreview,
  TEMPLATE_ADDRESS,
} from "./serverImport";
import { NAME_LIMIT } from "./serverTemplates";

type Stage = "link" | "preview" | "done";
type ChannelRow = Extract<ReturnType<typeof previewRows>[number], { kind: "channel" }>;

/** A line of the page: an icon, words, and something at the end */
function Line({ icon, iconColor, title, text, end, first }: { icon: IconName; iconColor?: string; title: string; text?: string; end?: React.ReactNode; first?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: palette.borderSoft }}>
      <Icon name={icon} size="lg" color={iconColor ?? palette.iconMuted} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AText autoDir variant="body" weight="medium" color={palette.fg}>
          {title}
        </AText>
        {text ? (
          <AText variant="small" color={palette.muted}>
            {text}
          </AText>
        ) : null}
      </View>
      {end}
    </View>
  );
}

function Box({ title, children }: { title?: string; children: React.ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <AText variant="smallLoose" weight="semibold" color={palette.muted} accessibilityRole="header">
          {title}
        </AText>
      ) : null}
      <View style={{ borderRadius: radius.lg, backgroundColor: palette.field, overflow: "hidden" }}>{children}</View>
    </View>
  );
}

function Tag({ children, warn }: { children: string; warn?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full, backgroundColor: palette.tonal }}>
      <AText variant="caption" weight="semibold" color={warn ? palette.warningText : palette.fg2}>
        {children}
      </AText>
    </View>
  );
}

/**
 * "Copy a server setup" (web modal/lib/ServerImportFlow): a Discord server
 * template link (or its text) is read by Zrzur, the page shows what will be
 * built and what stays behind, and the server is built from it. Messages and
 * members never come over; nothing changes in Discord.
 */
export function ServerImportFlow() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState<Stage>("link");
  const [link, setLink] = useState("");
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ImportFailure>();
  const [preview, setPreview] = useState<ImportPreview>();
  const [name, setName] = useState("");
  const [built, setBuilt] = useState<{ serverId: string; channelId?: string }>();
  const [copied, setCopied] = useState(false);

  useLeaveGuard(!busy && stage !== "done" && (!!link.trim() || !!text.trim()));

  const failureText = (f: ImportFailure) => {
    switch (f) {
      case "invite_link":
        return t`This is an invite link, not a template link. Follow the three steps above to make a template link.`;
      case "not_a_link":
      case "not_a_template":
        return t`This is not a server template link.`;
      case "empty":
        return t`This template has no channels or roles to copy.`;
      case "too_large":
        return t`This template is too large to read.`;
      case "nothing_given":
        return t`Paste your template link first.`;
      case "not_found":
        return t`This template link does not work any more. Generate a new one in Discord and paste it again.`;
      case "unavailable":
        return t`Zrzur can't read the link from Discord right now. Paste the template text instead.`;
      case "not_empty":
        return t`This server already has channels or roles. Copy the setup into a new server.`;
      case "limited":
        return t`Too many tries. Wait a little and try again.`;
      default:
        return t`Something went wrong. Try again.`;
    }
  };

  async function read() {
    if (busy) return;
    const input = pasting && text.trim() ? text : link;
    if (!input.trim()) return setFailure("nothing_given");
    setBusy(true);
    setFailure(undefined);
    try {
      const answer = await readPreview(client, input);
      setPreview(answer);
      setName(answer.name.slice(0, NAME_LIMIT));
      setStage("preview");
    } catch (error) {
      const why = importFailure(error);
      if (why === "unavailable") setPasting(true);
      setFailure(why);
    } finally {
      setBusy(false);
    }
  }

  async function build() {
    if (busy || !preview || !name.trim()) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const made = await buildServer(client, { name: name.trim(), structure: preview.structure });
      const answer = made as unknown as { server?: { _id: string }; channels?: { _id: string }[] };
      const serverId = answer.server?._id;
      if (!serverId) throw new Error("no server");
      setBuilt({ serverId, channelId: openingChannelId(preview.structure, answer.channels ?? []) });
      setStage("done");
    } catch (error) {
      setFailure(importFailure(error));
    } finally {
      setBusy(false);
    }
  }

  const open = () => {
    if (!built) return;
    router.replace({ pathname: "/server/[id]", params: { id: built.serverId } });
    if (built.channelId) router.push({ pathname: "/channel/[id]", params: { id: built.channelId } });
  };

  const address = codeIn(link) ? TEMPLATE_ADDRESS + codeIn(link) : undefined;
  const report = preview?.report;
  const groups: { title?: string; rows: ChannelRow[] }[] = [];
  if (preview)
    for (const row of previewRows(preview.structure)) {
      if (row.kind === "category") groups.push({ title: row.title, rows: [] });
      else {
        if (!groups.length) groups.push({ rows: [] });
        groups[groups.length - 1].rows.push(row);
      }
    }
  const held = new Set(report?.held_back ?? []);
  const listed = (items: string[]) => items.join(", ");

  const title = stage === "link" ? t`Copy your server's channels and roles from Discord` : stage === "preview" ? t`This is what will be built` : t`Your server is ready`;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back={busy ? undefined : stage === "preview" ? () => setStage("link") : stage === "link" ? true : undefined} modal={stage !== "preview"}>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
          {t`Copy a server setup`}
        </AText>
      </ScreenHeader>
      <KeyboardScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}>
        <View style={{ gap: 6 }}>
          <AText variant="subheading" weight="bold" color={palette.header}>
            {title}
          </AText>
          {stage === "link" ? (
            <AText variant="body" color={palette.fg2}>
              {t`Zrzur builds them from a server template that you make in Discord. Zrzur never asks for your Discord password.`}
            </AText>
          ) : stage === "preview" ? (
            <AText variant="body" color={palette.fg2}>
              {t`Nothing exists yet. Check it, then build.`}
            </AText>
          ) : null}
        </View>

        {stage === "link" ? (
          <>
            <View style={{ gap: 8 }}>
              {[
                <Trans key="1">
                  In Discord, open <AText weight="bold" color={palette.fg}>Server Settings</AText>, then <AText weight="bold" color={palette.fg}>Server Templates</AText>.
                </Trans>,
                <Trans key="2">
                  Give the template a name and press <AText weight="bold" color={palette.fg}>Generate Template</AText>.
                </Trans>,
                <Trans key="3">Copy the link and paste it here.</Trans>,
              ].map((line, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                  <View style={{ width: 24, height: 24, borderRadius: radius.full, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
                    <AText variant="caption" weight="bold" color={palette.fg}>
                      {String(i + 1)}
                    </AText>
                  </View>
                  <AText variant="body" color={palette.fg} style={{ flex: 1 }}>
                    {line}
                  </AText>
                </View>
              ))}
            </View>
            <TextField
              testID="import-link"
              label={t`Template link`}
              placeholder="https://discord.new/…"
              value={link}
              onChangeText={setLink}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              returnKeyType="go"
              onSubmitEditing={() => void read()}
            />
            {pasting ? (
              <View style={{ gap: 8 }}>
                <AText variant="body" color={palette.fg2}>
                  {address
                    ? t`Open this address in your browser, copy all the text on that page and paste it here.`
                    : t`Open the template's address in your browser, copy all the text on that page and paste it here.`}
                </AText>
                {address ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t`Address of the template text`}
                    onPress={() =>
                      void copyToClipboard(address).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      })
                    }
                    style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: palette.field }}
                  >
                    <AText variant="small" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
                      {address}
                    </AText>
                    <AText variant="small" weight="semibold" color={palette.accentText}>
                      {copied ? t`Copied` : t`Copy`}
                    </AText>
                  </Pressable>
                ) : null}
                <TextField testID="import-text" label={t`Template text`} value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} editable={!busy} style={{ minHeight: 120 }} />
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setPasting(true)} hitSlop={8} style={{ alignSelf: "flex-start" }}>
                <AText variant="body" weight="semibold" color={palette.accentText}>
                  {t`No link? Paste the template text instead`}
                </AText>
              </Pressable>
            )}
            {failure ? <ErrorBox message={failureText(failure)} /> : null}
            <Box>
              <Line first icon="check-circle" title={t`Comes over`} text={t`Categories, text and voice channels, topics, order, roles and colours. Permissions as closely as Zrzur can match them.`} />
              <Line icon="minus-circle" title={t`Stays behind`} text={t`Messages, members, bots, emoji, files and pins. Forum, announcement and stage channels are not in a template.`} />
            </Box>
            <AText variant="small" color={palette.muted}>
              {t`Zrzur keeps only what becomes your server. Nothing changes in Discord. Zrzur is not affiliated with Discord.`}
            </AText>
          </>
        ) : stage === "preview" && preview && report ? (
          <>
            <TextField testID="import-name" label={t`Server name`} value={name} onChangeText={setName} maxLength={NAME_LIMIT} editable={!busy} />
            <Box>
              {(
                [
                  ["folder", t`Categories`, report.categories],
                  ["hash", t`Channels`, report.channels],
                  ["users", t`Roles`, report.roles],
                ] as [IconName, string, number][]
              ).map(([icon, label, value], i) => (
                <Line key={label} first={i === 0} icon={icon} title={label} end={<AText variant="bodyLarge" weight="bold" color={palette.fg}>{String(value)}</AText>} />
              ))}
            </Box>
            {groups
              .filter((g) => g.rows.length)
              .map((g, gi) => (
                <Box key={`${g.title ?? ""}-${gi}`} title={g.title}>
                  {g.rows.map((row, i) => (
                    <Line
                      key={row.key}
                      first={i === 0}
                      icon={row.type === "Voice" ? "speaker-high" : row.type === "Forum" ? "chats-circle" : row.announcement ? "megaphone" : "hash"}
                      title={row.name}
                      end={
                        row.mature || row.private || row.readOnly ? (
                          <View style={{ flexDirection: "row", gap: 4 }}>
                            {row.mature ? <Tag>18+</Tag> : null}
                            {row.private ? <Tag>{t`Private`}</Tag> : null}
                            {row.readOnly ? <Tag>{t`Read-only`}</Tag> : null}
                          </View>
                        ) : undefined
                      }
                    />
                  ))}
                </Box>
              ))}
            {preview.structure.roles.length ? (
              <Box title={t`Roles, highest first`}>
                {preview.structure.roles.map((role, i) => (
                  <View key={role.key} style={{ minHeight: 44, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: palette.borderSoft }}>
                    <View style={{ width: 12, height: 12, borderRadius: radius.full, backgroundColor: role.colour ?? palette.muted }} />
                    <AText autoDir variant="body" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
                      {role.name}
                    </AText>
                    {held.has(role.name) ? <Tag warn>{t`Control held back`}</Tag> : null}
                  </View>
                ))}
              </Box>
            ) : null}
            <Box title={t`Will not come over`}>
              {[
                report.held_back.length ? { warn: true, text: t`Control of the server (managing the server, its roles and permissions) is not copied. You switch it on yourself in Roles for: ${listed(report.held_back)}` } : null,
                report.skipped_channels.length ? { warn: true, text: t`Channels of a kind Zrzur can't build: ${listed(report.skipped_channels)}` } : null,
                report.over_limit_channels + report.over_limit_roles
                  ? { warn: true, text: t`Beyond what one server holds here and left out: ${report.over_limit_channels} channels, ${report.over_limit_roles} roles` }
                  : null,
                report.shortened.length ? { warn: true, text: t`Names longer than ${NAME_LIMIT} characters were shortened: ${report.shortened.length}` } : null,
                report.unmatched_permissions.length ? { warn: false, text: t`Kinds of permission Zrzur has no match for: ${report.unmatched_permissions.length}` } : null,
                report.member_overrides ? { warn: false, text: t`Permissions set for single members: ${report.member_overrides}` } : null,
                report.mature_channels ? { warn: false, text: t`Age-restricted channels stay age-restricted and follow Zrzur's age rules: ${report.mature_channels}` } : null,
                { warn: false, text: t`Messages, members, bots, emoji, files and pins. Forum, announcement and stage channels are not in a template.` },
              ]
                .filter((x): x is { warn: boolean; text: string } => !!x)
                .map((x, i) => (
                  <Line key={i} first={i === 0} icon={x.warn ? "warning-circle" : "minus-circle"} iconColor={x.warn ? palette.warningText : undefined} title={x.text} />
                ))}
            </Box>
            <AText variant="small" color={palette.muted}>
              {t`Only copy a server you run or have permission to copy.`}
            </AText>
            {failure ? <ErrorBox message={failureText(failure)} /> : null}
          </>
        ) : stage === "done" && report ? (
          <AText variant="body" color={palette.fg2}>
            {t`${report.categories} categories, ${report.channels} channels and ${report.roles} roles are in place.`}
          </AText>
        ) : null}
      </KeyboardScrollView>
      <KeyboardFooter style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingHorizontal: 16, paddingBottom: insets.bottom ? 0 : 12, borderTopWidth: 1, borderTopColor: palette.borderSubtle, backgroundColor: palette.frame }}>
        {stage === "preview" && !busy ? <BackButton onPress={() => setStage("link")} /> : null}
        {stage === "link" ? (
          <AuthButton testID="import-read" status={busy ? "submitting" : "ready"} onPress={() => void read()}>
            {busy ? t`Reading…` : t`Read the template`}
          </AuthButton>
        ) : stage === "preview" ? (
          <AuthButton testID="import-build" status={busy ? "submitting" : "ready"} disabled={!name.trim()} onPress={() => void build()}>
            {busy ? t`Building…` : t`Build the server`}
          </AuthButton>
        ) : (
          <AuthButton testID="import-open" status="ready" onPress={open}>
            {t`Open the server`}
          </AuthButton>
        )}
      </KeyboardFooter>
    </View>
  );
}

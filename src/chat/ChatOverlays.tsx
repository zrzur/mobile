import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { Card, NoteBox } from "@/ui/kit";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";

import { ConfirmDialog } from "@/ui/settings/parts";
import { Toast } from "@/ui/settings/user/profile-parts";
import { AttachmentViewer } from "@/ui/viewer/AttachmentViewer";
import { openExternal } from "@/ui/kit/openLink";

import { canTrust, insecure, isOpenable, lookalike, needsConsent, parseUrl, scrutiny } from "./links";
import { Checkbox } from "@/ui/kit/Checkbox";
import { closeOverlay, trust, useOverlay, useOverlayHost, useToastText } from "./overlays";

/** A tick row inside a dialog: the kit Checkbox, compact */
export function Tick({ checked, onChange, children, testID }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; testID?: string }) {
  return (
    <Checkbox compact checked={checked} onChange={onChange} testID={testID}>
      {children}
    </Checkbox>
  );
}

/** "External links can be dangerous!" (web: modals/LinkWarning) */
function LinkWarning({ href, display }: { href: string; display?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [ok, setOk] = useState(false);
  const url = parseUrl(href);
  if (!url) return null;
  const level = scrutiny(url, display);
  const consent = needsConsent(url, display);
  const offerTrust = canTrust(url, display);
  const warn = (text: React.ReactNode) => (
    <NoteBox tone="danger" inline>
      {text}
    </NoteBox>
  );
  return (
    <ConfirmDialog
      visible
      danger={false}
      title={t`External links can be dangerous!`}
      confirm={t`Continue`}
      cancel={t`Close`}
      disabled={!isOpenable(url) || (consent && !ok)}
      onClose={closeOverlay}
      onConfirm={async () => {
        if (ok && offerTrust) trust(url);
        await openExternal(url.toString());
      }}
    >
      <Card testID="link-warning" padding={12} gap={4} style={{ paddingHorizontal: 16, borderWidth: 1, borderColor: palette.borderSubtle }}>
        <AText variant="bodyTight" weight="semibold" color={palette.fg}>
          {url.hostname}
        </AText>
        <AText variant="small" color={palette.muted} numberOfLines={4}>
          {url.toString()}
        </AText>
      </Card>
      {insecure(url)
        ? warn(t`This site doesn't use a secure connection (no HTTPS). Others on your network could see or change what you send.`)
        : null}
      {lookalike(url) ? warn(t`This address uses special characters that can imitate another site's name. Check it carefully before you continue.`) : null}
      {level === 1 ? (
        <AText variant="label" color={palette.fg2}>
          {t`You clicked on "${display ?? ""}"`}
        </AText>
      ) : null}
      {level === 2 ? (
        <View style={{ gap: 4 }}>
          {warn(
            <Trans>
              <AText variant="label" weight="bold" color={palette.danger}>
                Be careful!
              </AText>{" "}
              This is not the same as the link that was displayed:
            </Trans>,
          )}
          <AText variant="small" color={palette.danger} numberOfLines={3}>
            {display ?? ""}
          </AText>
        </View>
      ) : null}
      {consent ? (
        <Tick checked={ok} onChange={setOk} testID="link-warning-consent">
          <AText variant="label" color={palette.fg}>
            {t`I understand the consequences`}
          </AText>
        </Tick>
      ) : offerTrust ? (
        <Tick checked={ok} onChange={setOk} testID="link-warning-trust">
          <AText variant="label" color={palette.fg}>
            {t`Don't ask me again for `}
            <AText variant="label" color={palette.link}>
              {url.origin}
            </AText>
          </AText>
        </Tick>
      ) : null}
    </ConfirmDialog>
  );
}

/**
 * Draws the chat's full-screen layer (link warning or attachment viewer).
 * Mount once per screen that shows messages.
 */
export function ChatOverlays() {
  useOverlayHost();
  const overlay = useOverlay();
  if (!overlay) return null;
  if (overlay.kind === "link") return <LinkWarning key={overlay.url} href={overlay.url} display={overlay.display} />;
  return <AttachmentViewer items={overlay.items} index={overlay.index} onClose={closeOverlay} />;
}

/** The chat's short note (web snackbar), see showToast */
export function ChatToast({ bottomInset = 0 }: { bottomInset?: number } = {}) {
  const text = useToastText();
  return <Toast text={text} testID="chat-toast" bottomInset={bottomInset} />;
}

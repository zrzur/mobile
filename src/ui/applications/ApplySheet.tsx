import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { describeFormError } from "@/auth/errorText";
import { ModalFormSheet } from "@/chat/interactions/InteractionModal";
import { MessageContent } from "@/chat/MessageContent";
import { showToast } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { Icon } from "@/ui/Icon";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { apply } from "./api";
import { orList, useRoleNames } from "./parts";
import type { ApplicationForm } from "./types";

/**
 * Filling in an application form (proposal 0011, "Flow" 1–2): the form's
 * description and rules above its questions, in the same sheet bots' forms
 * use, so every question kind (short and long text, one or several
 * choices, a check box) is drawn and checked the same way. Sent answers go
 * to the server's reviewers only. `preview`: the form editor shows the
 * form as people will see it, with nothing to send.
 */
export function ApplySheet({ form, onClose, preview }: { form: ApplicationForm; onClose: () => void; preview?: boolean }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const roleNames = useRoleNames(form.server);
  const req = form.requirements ?? {};
  const rules = [
    req.min_account_age_days ? t`Accounts at least ${plural(req.min_account_age_days, { one: "# day old", other: "# days old" })}` : "",
    req.min_member_days ? t`Members for at least ${plural(req.min_member_days, { one: "# day", other: "# days" })}` : "",
    req.roles_any?.length ? t`With one of the roles: ${orList(roleNames(req.roles_any), i18n.locale)}` : "",
    form.cooldown_days ? t`After a refusal, you can apply again after ${plural(form.cooldown_days, { one: "# day", other: "# days" })}` : "",
  ].filter(Boolean);
  const intro = (
    <View style={{ gap: 12 }} testID="apply-intro">
      {preview ? <NoteBox tone="info" icon="eye">{t`A preview: this is how people see the form when they apply. Nothing is sent.`}</NoteBox> : null}
      {form.description ? <MessageContent content={form.description} serverId={form.server} /> : null}
      {rules.length ? (
        <View style={{ gap: 4 }}>
          {rules.map((rule) => (
            <View key={rule} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
              <Icon name="check" size="sm" color={palette.muted} />
              <AText variant="small" color={palette.fg2} style={{ flex: 1 }}>
                {rule}
              </AText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Icon name="lock-simple" size="sm" color={palette.muted} />
        <AText variant="small" color={palette.muted} style={{ flex: 1 }}>
          {t`Only the server's reviewers see your answers.`}
        </AText>
      </View>
    </View>
  );
  return (
    <ModalFormSheet
      modal={{ ...form.form, title: form.title }}
      serverId={form.server}
      intro={intro}
      submitLabel={t`Send application`}
      preview={preview}
      testID={preview ? "apply-preview" : "apply-sheet"}
      onClose={onClose}
      send={async (fields) => {
        await apply(client, form.server, form._id, fields);
        showToast(t`Application sent. You'll hear back here.`);
      }}
      failText={(err) => describeFormError(err)}
    />
  );
}

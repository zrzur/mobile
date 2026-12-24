import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId, useServer } from "@/client/hooks";
import { ConfirmDialog } from "@/ui/settings/parts";

import { fetchForms, fetchMine } from "./api";
import { ApplySheet } from "./ApplySheet";
import { blockers, ulidTime } from "./logic";
import { useBlockerText } from "./parts";
import { closeApplyForm, getForm, useApplyIntent, useForm, useMyApplications } from "./store";

/**
 * The form a panel message's Apply button opened (`za:apply:<form>`), over
 * whichever page shows it (proposal 0011, "Flow" 1). The forms and your own
 * applications are fetched first, so a closed form, one you already wait
 * on, or a rule you do not meet is said before you fill anything in.
 * Mounted once, in the app layout.
 */
export function ApplyHost() {
  const intent = useApplyIntent();
  if (!intent) return null;
  return <ApplyIntent key={`${intent.server}:${intent.form}`} server={intent.server} formId={intent.form} />;
}

function ApplyIntent({ server: serverId, formId }: { server: string; formId: string }) {
  const { t } = useLingui();
  const client = useClient();
  const me = useSelfId();
  const form = useForm(formId);
  const mine = useMyApplications();
  const blockerText = useBlockerText(serverId);
  const server = useServer(serverId);
  const self = useFields(server, (s) => ({ joinedAt: s.member?.joinedAt?.getTime(), roles: s.member?.roles ?? [] }));
  const [state, setState] = useState<"loading" | "ready" | "gone" | { error: string }>("loading");
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    Promise.all([fetchForms(client, serverId), fetchMine(client)]).then(
      () => live && setState(getForm(formId) ? "ready" : "gone"),
      (err) => live && setState({ error: describeError(err) }),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, formId]);

  if (state === "loading") return null;
  const note = (text: string) => <ConfirmDialog visible cancel={false} danger={false} title={t`Apply`} text={text} confirm={t`OK`} onConfirm={closeApplyForm} onClose={closeApplyForm} />;
  if (typeof state === "object") return note(state.error);
  if (state === "gone" || !form) return note(t`This form is closed or no longer there.`);
  const why = blockers(form, { accountCreated: me ? ulidTime(me) : undefined, joinedAt: self?.joinedAt, roles: self?.roles ?? [] }, mine, now);
  if (why.length) return note(why.map(blockerText).join("\n"));
  return <ApplySheet form={form} onClose={closeApplyForm} />;
}

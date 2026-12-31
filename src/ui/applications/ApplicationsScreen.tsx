import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useSelfId, useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { Card } from "@/ui/kit/Layout";
import { Pill } from "@/ui/kit/Pill";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { PickerSheet } from "@/ui/kit/Select";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelNote } from "@/ui/server/LevelLock";
import { useNow } from "@/ui/events/useNow";
import { usePerks } from "@/ui/server/perks";
import { ConfirmDialog } from "@/ui/settings/parts";

import { fetchForms, fetchMine, fetchReview, postPanel } from "./api";
import { ApplySheet } from "./ApplySheet";
import { useApplicationsAvailable, useApplicationsOn, useReviews } from "./hooks";
import { appLimit, BOUNDS, blockers, limitHinted, openForms, questionCount, ulidTime } from "./logic";
import { ApplicationRow, useBlockerText } from "./parts";
import { useFormsLoaded, useMineLoaded, useMyApplications, usePendingCount, useReviewList, useReviewLoaded, useServerForms } from "./store";
import type { ApplicationForm, ApplicationStatus } from "./types";

type Tab = "apply" | "review" | "forms";
const PAGE = 50;

/**
 * A server's applications (proposal 0011, "Where it shows"): the open forms
 * to apply with and your own applications, the review list for reviewers
 * (with the pending count), and the forms for those who manage them.
 * `form` opens that form's sheet at once (the panel message's Apply, links).
 */
export function ApplicationsScreen({ serverId, formId, initialTab }: { serverId: string; formId?: string; initialTab?: Tab }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const available = useApplicationsAvailable();
  const on = useApplicationsOn(serverId);
  const access = useReviews(serverId);
  const pending = usePendingCount(access.reviewer ? serverId : undefined);
  const loaded = useFormsLoaded(serverId);
  const [tab, setTab] = useState<Tab>(initialTab ?? "apply");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [applying, setApplying] = useState<string | undefined>(formId);

  useEffect(() => {
    if (!on) return;
    let live = true;
    Promise.all([fetchForms(client, serverId), fetchMine(client)]).then(
      () => live && setError(undefined),
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, on, attempt]);
  const pull = usePullRefresh(async () => {
    await Promise.all([fetchForms(client, serverId), fetchMine(client)]);
    setError(undefined);
    if (access.reviewer) await fetchReview(client, serverId, { status: "Pending", limit: PAGE });
  });

  const forms = useServerForms(serverId);
  const applyingForm = applying ? forms.find((f) => f._id === applying) : undefined;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "apply", label: t({ message: "Apply", context: "applications" }) },
    ...(access.reviewer ? [{ id: "review" as Tab, label: t({ message: "Review", context: "applications" }), count: pending }] : []),
    ...(access.manager ? [{ id: "forms" as Tab, label: t({ message: "Forms", context: "applications" }) }] : []),
  ];

  const body = () => {
    if (!on) {
      return (
        <Card testID="applications-off" gap={8}>
          <AText variant="bodyLoose" color={palette.fg}>
            {available ? t`Applications are off in this server.` : t`Applications are not available on this Zrzur server.`}
          </AText>
        </Card>
      );
    }
    if (error && !loaded)
      return (
        <View style={{ gap: 12, alignItems: "flex-start" }}>
          <NoteBox tone="danger" title={t`Couldn't load the applications.`}>{error}</NoteBox>
          <Button size="sm" variant="tonal" label={t`Try again`} testID="applications-retry" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      );
    if (!loaded) return <SkeletonRows count={4} />;
    return (
      <View style={{ gap: 24 }}>
        {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
        {tab === "apply" ? <ApplyTab serverId={serverId} onApply={setApplying} /> : null}
        {tab === "review" && access.reviewer ? <ReviewTab serverId={serverId} reviews={access.manager ? undefined : access.reviews} /> : null}
        {tab === "forms" && access.manager ? <FormsTab serverId={serverId} /> : null}
      </View>
    );
  };

  return (
    <SafeAreaView testID="applications-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="clipboard-check" size="lg" color={palette.fg2} />
        <AText variant="subheadingTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {t`Applications`}
        </AText>
      </ScreenHeader>
      {on && tabs.length > 1 ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 4 }}>
            {tabs.map((x) => (
              <Chip
                key={x.id}
                testID={`applications-tab-${x.id}`}
                label={x.label}
                selected={tab === x.id}
                radio
                end={x.count ? <AText variant="caption" weight="bold" color={palette.fg2}>{String(x.count)}</AText> : undefined}
                onPress={() => setTab(x.id)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96 }} refreshControl={on ? pull.control : undefined} onScroll={pull.onScroll} scrollEventThrottle={16}>
        {body()}
      </ScrollView>
      {applyingForm ? <ApplySheet form={applyingForm} onClose={() => setApplying(undefined)} /> : null}
    </SafeAreaView>
  );
}

// ----- Apply: the open forms, and your own applications here -------------------

function ApplyTab({ serverId, onApply }: { serverId: string; onApply: (form: string) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const me = useSelfId();
  const server = useServer(serverId);
  const forms = openForms(useServerForms(serverId));
  const mine = useMyApplications().filter((a) => a.server === serverId);
  const mineLoaded = useMineLoaded();
  const blockerText = useBlockerText(serverId);
  const self = useFields(server, (s) => {
    const member = me ? s.member : undefined;
    return { joinedAt: member?.joinedAt?.getTime(), roles: member?.roles ?? [] };
  }, [me]);
  const accountCreated = me ? ulidTime(me) : undefined;
  const now = useNow(60_000);

  return (
    <View style={{ gap: 24 }}>
      {forms.length ? (
        <View style={{ gap: 12 }}>
          {forms.map((form) => {
            const why = blockers(form, { accountCreated, joinedAt: self?.joinedAt, roles: self?.roles ?? [] }, mineLoaded ? mine : [], now);
            return (
              <Card key={form._id} testID={`apply-form-${form._id}`} gap={8}>
                <AText autoDir variant="bodyLarge" weight="semibold" color={palette.fg}>
                  {form.title}
                </AText>
                {form.description ? (
                  <AText autoDir variant="small" color={palette.fg2} numberOfLines={4}>
                    {form.description}
                  </AText>
                ) : null}
                {why.map((b) => (
                  <NoteBox key={b.kind} tone="info" inline>
                    {blockerText(b)}
                  </NoteBox>
                ))}
                <View style={{ alignItems: "flex-start" }}>
                  <Button size="md" label={t`Apply`} disabled={why.length > 0} onPress={() => onApply(form._id)} testID={`apply-${form._id}`} />
                </View>
              </Card>
            );
          })}
        </View>
      ) : (
        <EmptyState icon="clipboard-check" title={t`No forms are open`} text={t`When this server opens a form, you can apply here.`} />
      )}
      {mine.length ? (
        <View style={{ gap: 8 }}>
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Your applications`}
          </AText>
          <RowGroup>
            {mine.map((a, i) => (
              <ApplicationRow key={a._id} application={a} first={i === 0} showUser={false} onPress={() => openApplication(serverId, a._id)} />
            ))}
          </RowGroup>
        </View>
      ) : null}
    </View>
  );
}

export const openApplication = (serverId: string, id: string) => router.push({ pathname: "/application/[id]", params: { id, server: serverId } });

// ----- Review: the list with filters and paging ------------------------------------

type StatusFilter = ApplicationStatus | "all";

function ReviewTab({ serverId, reviews }: { serverId: string; reviews?: string[] }) {
  const { t } = useLingui();
  const client = useClient();
  const allForms = useServerForms(serverId);
  const forms = reviews ? allForms.filter((f) => reviews.includes(f._id)) : allForms;
  const [status, setStatus] = useState<StatusFilter>("Pending");
  const [form, setForm] = useState<string | undefined>();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(true);
  const filter = { form, status: status === "all" ? undefined : status };
  const list = useReviewList(serverId, filter);
  const loaded = useReviewLoaded(serverId);

  // the first page whenever the filters change
  useEffect(() => {
    let live = true;
    fetchReview(client, serverId, { ...filter, limit: PAGE }).then(
      (got) => {
        if (!live) return;
        setMore(got.length >= PAGE);
        setError(undefined);
      },
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filter` is made of status and form
  }, [client, serverId, status, form]);
  /** The next page, after the oldest shown */
  const next = async (after: string) => {
    setBusy(true);
    try {
      const got = await fetchReview(client, serverId, { ...filter, after, limit: PAGE });
      setMore(got.length >= PAGE);
      setError(undefined);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const statuses: { id: StatusFilter; label: string }[] = [
    { id: "Pending", label: t({ message: "Pending", context: "application status" }) },
    { id: "Accepted", label: t({ message: "Accepted", context: "application status" }) },
    { id: "Refused", label: t({ message: "Refused", context: "application status" }) },
    { id: "all", label: t({ message: "All", context: "applications" }) },
  ];
  const formName = form ? (forms.find((f) => f._id === form)?.title ?? "…") : t`All forms`;

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {statuses.map((s) => (
          <Chip key={s.id} label={s.label} selected={status === s.id} radio onPress={() => setStatus(s.id)} testID={`review-status-${s.id}`} />
        ))}
        {forms.length > 1 ? <Chip icon="funnel" label={formName} selected={!!form} onPress={() => setPicking(true)} testID="review-form" /> : null}
      </View>
      {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
      {!loaded && !error ? (
        <SkeletonRows count={4} />
      ) : list.length ? (
        <RowGroup>
          {list.map((a, i) => (
            <ApplicationRow key={a._id} application={a} first={i === 0} showUser onPress={() => openApplication(serverId, a._id)} />
          ))}
        </RowGroup>
      ) : (
        <EmptyState icon="tray" title={status === "Pending" ? t`Nothing to review` : t`No applications here`} text={status === "Pending" ? t`New applications show up here as people apply.` : undefined} />
      )}
      {more && list.length >= PAGE ? (
        <View style={{ alignItems: "center" }}>
          <Button size="sm" variant="tonal" label={t`Show more`} status={busy ? "submitting" : "ready"} onPress={() => void next(list[list.length - 1]._id)} testID="review-more" />
        </View>
      ) : null}
      <PickerSheet
        visible={picking}
        title={t`Which form`}
        value={form ?? ""}
        options={[{ value: "", label: t`All forms` }, ...forms.map((f) => ({ value: f._id, label: f.title }))]}
        onPick={(v) => setForm(v || undefined)}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

// ----- Forms: for those who manage them ---------------------------------------------

function FormsTab({ serverId }: { serverId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const perks = usePerks(serverId);
  const forms = useServerForms(serverId);
  const server = useServer(serverId);
  const listed = useFields(server, (s) => s.channels.filter((c) => c.type === "TextChannel").map((c) => ({ id: c.id, name: c.name ?? "" })));
  const channels = useMemo(() => listed ?? [], [listed]);
  const [panelFor, setPanelFor] = useState<ApplicationForm>();
  /** the channel is chosen: the button's words, then post */
  const [posting, setPosting] = useState<{ form: ApplicationForm; channel: string }>();
  const [label, setLabel] = useState("");
  const max = appLimit(perks, "application_forms");
  const full = forms.length >= max;
  const create = () => router.push({ pathname: "/application-form/[serverId]", params: { serverId } });
  const channelName = useMemo(() => Object.fromEntries(channels.map((c) => [c.id, c.name])), [channels]);

  return (
    <View style={{ gap: 16 }}>
      {forms.map((form, index) => (
        <Card key={form._id} testID={`manage-form-${form._id}`} gap={8}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AText autoDir variant="bodyLarge" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
              {form.title}
            </AText>
            <Pill label={form.open ? t({ message: "Open", context: "application form" }) : t({ message: "Closed", context: "application form" })} tone={form.open ? "success" : "neutral"} />
          </View>
          <AText variant="small" color={palette.muted}>
            {[t`${plural(questionCount(form.form), { one: "# question", other: "# questions" })}`, form.panel ? t`Panel in #${channelName[form.panel.channel] ?? "…"}` : t`No panel posted`].join(" · ")}
          </AText>
          {index >= max ? <LevelNote text={t`Past this server's limit: kept, but people cannot apply with it until the server is Level 3 again.`} /> : null}
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Button size="sm" variant="tonal" icon="pencil-simple" label={t`Edit`} onPress={() => router.push({ pathname: "/application-form/[serverId]", params: { serverId, id: form._id } })} testID={`form-edit-${form._id}`} />
            <Button size="sm" variant="tonal" icon="megaphone" label={form.panel ? t`Post the panel again` : t`Post a panel`} onPress={() => setPanelFor(form)} testID={`form-panel-${form._id}`} />
          </View>
        </Card>
      ))}
      {!forms.length ? <EmptyState icon="clipboard-check" title={t`No forms yet`} text={t`Make a form for staff, a team or verification. Members apply with it, and your reviewers decide.`} /> : null}
      {full && limitHinted(perks, "application_forms") ? (
        <LevelNote testID="forms-level" text={t`This server can have ${max} forms. Level 3 servers can have more.`} />
      ) : null}
      <View style={{ alignItems: "flex-start" }}>
        <Button size="md" icon="plus" label={t`New form`} disabled={full} onPress={create} testID="forms-create" />
      </View>
      <PickerSheet
        visible={!!panelFor}
        title={t`Post the panel in`}
        value={panelFor?.panel?.channel ?? ""}
        options={channels.map((c) => ({ value: c.id, label: `#${c.name}` }))}
        onPick={(channel) => {
          const form = panelFor;
          if (!form || !channel) return;
          setLabel("");
          setPosting({ form, channel });
        }}
        onClose={() => setPanelFor(undefined)}
      />
      <ConfirmDialog
        visible={!!posting}
        danger={false}
        title={posting ? t`Post the panel in #${channelName[posting.channel] ?? "…"}` : ""}
        text={t`Members tap its button to fill in “${posting?.form.title ?? ""}”. A panel posted before is removed.`}
        confirm={t`Post panel`}
        onClose={() => setPosting(undefined)}
        onConfirm={async () => {
          if (!posting) return;
          await postPanel(client, serverId, posting.form._id, posting.channel, label.trim() || undefined);
        }}
      >
        <TextField
          label={t`Button label (optional)`}
          value={label}
          onChangeText={setLabel}
          placeholder={t({ message: "Apply", context: "applications" })}
          maxLength={BOUNDS.panelLabel}
          testID="panel-label"
        />
      </ConfirmDialog>
    </View>
  );
}

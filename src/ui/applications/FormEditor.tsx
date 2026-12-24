import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError, describeFormError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { IconButton } from "@/ui/kit/IconButton";
import { KeyboardScrollView } from "@/ui/kit/keyboard";
import { Card } from "@/ui/kit/Layout";
import { Loading, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelNote } from "@/ui/server/LevelLock";
import { usePerks } from "@/ui/server/perks";
import { ConfirmDialog, ControlRow, Toggle } from "@/ui/settings/parts";

import { createForm, deleteForm, editForm, fetchForms } from "./api";
import { ApplySheet } from "./ApplySheet";
import { appLimit, blankQuestion, fieldCount, BOUNDS, draftProblem, formBody, formDraft, type FormDraft, limitHinted, moveItem, previewForm, type QuestionDraft, type QuestionKind, sameDraft } from "./logic";
import { useDraftProblemText, useKindLabel } from "./parts";
import { useForm } from "./store";
import type { ApplicationForm } from "./types";

const KINDS: QuestionKind[] = ["short", "paragraph", "one", "many", "confirm"];

/**
 * Make or change an application form (proposal 0011, "A form"): the title
 * and description, the questions (short and long answers, one or several
 * choices, a check box; moved up and down), the roles given on accept, who
 * reviews, who may apply and how often. The questions are stored in the
 * form model bots and ticket forms use. Limits follow the server's level.
 */
export function FormEditor({ serverId, formId }: { serverId: string; formId?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const form = useForm(formId);
  const [loadError, setLoadError] = useState<string>();
  // editing a form not loaded yet (a link): fetch the forms, then start from it
  useEffect(() => {
    if (!formId || form) return;
    let live = true;
    fetchForms(client, serverId).catch((err) => live && setLoadError(describeError(err)));
    return () => {
      live = false;
    };
  }, [client, serverId, formId, form]);
  if (formId && !form) {
    return (
      <SafeAreaView testID="application-form-editor" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        <ScreenHeader back>
          <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
            {t`Edit form`}
          </AText>
        </ScreenHeader>
        <View style={{ padding: 16 }}>{loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : <Loading />}</View>
      </SafeAreaView>
    );
  }
  return <EditorBody serverId={serverId} form={form} />;
}

function EditorBody({ serverId, form }: { serverId: string; form?: ApplicationForm }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const perks = usePerks(serverId);
  const formId = form?._id;
  const server = useServer(serverId);
  const roles = useFields(server, (s) => s.orderedRoles.map((r) => ({ id: r.id, name: r.name }))) ?? [];
  const problemText = useDraftProblemText();
  const kindLabel = useKindLabel();
  const [draft, setDraft] = useState<FormDraft>(() => formDraft(form));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const maxQuestions = appLimit(perks, "application_questions");
  const maxRoles = appLimit(perks, "application_roles");
  const dirty = !sameDraft(draft, formDraft(form));
  const asked = fieldCount(draft.questions);
  const set = (change: Partial<FormDraft>) => {
    setDraft((d) => ({ ...d, ...change }));
    setError(undefined);
  };
  const setQuestion = (id: string, change: Partial<QuestionDraft>) => set({ questions: draft.questions.map((q) => (q.id === id ? { ...q, ...change } : q)) });
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  async function save() {
    const problem = draftProblem(draft, { questions: maxQuestions, roles: maxRoles });
    if (problem) {
      setError(problemText(problem));
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      if (formId) await editForm(client, serverId, formId, formBody(draft));
      else await createForm(client, serverId, formBody(draft));
      router.back();
    } catch (err) {
      setError(describeFormError(err));
    } finally {
      setSaving(false);
    }
  }

  const roleChips = (chosen: string[], onToggle: (id: string) => void, prefix: string, cap?: number) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {roles.map((role) => (
        <Chip
          key={role.id}
          label={role.name}
          selected={chosen.includes(role.id)}
          disabled={cap !== undefined && !chosen.includes(role.id) && chosen.length >= cap}
          onPress={() => onToggle(role.id)}
          testID={`${prefix}-${role.id}`}
        />
      ))}
    </View>
  );

  const numberField = (label: string, field: "min_account_age_days" | "min_member_days" | "cooldown_days" | "max_pending", helper?: string) => (
    <TextField label={label} helper={helper} value={draft[field]} onChangeText={(v) => set({ [field]: v } as Partial<FormDraft>)} keyboardType="number-pad" maxLength={7} testID={`form-${field}`} />
  );

  return (
    <SafeAreaView testID="application-form-editor" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {formId ? t`Edit form` : t`New form`}
        </AText>
        <Button size="sm" label={t`Save`} disabled={!dirty} status={saving ? "submitting" : "ready"} onPress={() => void save()} testID="form-save" />
      </ScreenHeader>
      <KeyboardScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }}>
        {error ? <NoteBox tone="danger" testID="form-error">{error}</NoteBox> : null}

        <View style={{ gap: 16 }}>
          <TextField label={t`Title`} placeholder={t`Staff application`} value={draft.title} onChangeText={(title) => set({ title })} maxLength={BOUNDS.title} testID="form-title" />
          <TextField
            label={t`Description`}
            helper={t`What the form is for and its rules. Shown above the questions.`}
            value={draft.description}
            onChangeText={(description) => set({ description })}
            maxLength={BOUNDS.description}
            multiline
            style={{ minHeight: 96, textAlignVertical: "top" }}
            testID="form-description"
          />
          <RowGroup>
            <ControlRow
              first
              title={t({ message: "Open", context: "application form" })}
              description={t`People can apply with this form now.`}
              control={<Toggle label={t({ message: "Open", context: "application form" })} value={draft.open} onChange={(open) => set({ open })} testID="form-open" />}
            />
          </RowGroup>
        </View>

        <View style={{ gap: 12 }}>
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Questions (${asked} of ${maxQuestions})`}
          </AText>
          {draft.questions.map((q, index) => (
            <Card key={q.id} gap={12} testID={`question-${index}`}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <AText variant="small" weight="semibold" color={palette.fg2} style={{ flex: 1 }}>
                  {t`Question ${index + 1}`}
                </AText>
                <IconButton icon="caret-up" label={t`Move up`} disabled={index === 0} onPress={() => set({ questions: moveItem(draft.questions, index, -1) })} testID={`question-${index}-up`} />
                <IconButton icon="caret-down" label={t`Move down`} disabled={index === draft.questions.length - 1} onPress={() => set({ questions: moveItem(draft.questions, index, 1) })} testID={`question-${index}-down`} />
                <IconButton icon="trash" danger label={t`Remove question`} onPress={() => set({ questions: draft.questions.filter((x) => x.id !== q.id) })} testID={`question-${index}-remove`} />
              </View>
              {q.kind === "kept" ? (
                <View style={{ gap: 4 }} testID={`question-${index}-kept`}>
                  {q.label ? (
                    <AText autoDir variant="body" color={palette.fg} numberOfLines={3}>
                      {q.label}
                    </AText>
                  ) : null}
                  <AText variant="small" color={palette.muted}>
                    {q.block?.type === "Text" ? t`A line of text. Change it on the web; it stays as it is when you save here.` : t`This kind of question is changed on the web. It stays as it is when you save here.`}
                  </AText>
                </View>
              ) : (
                <>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
                  {KINDS.map((kind) => (
                    <Chip
                      key={kind}
                      radio
                      label={kindLabel(kind)}
                      selected={q.kind === kind}
                      onPress={() => setQuestion(q.id, { kind, options: kind === "one" || kind === "many" ? (q.options.length >= 2 ? q.options : ["", ""]) : [], required: kind === "confirm" ? false : q.required })}
                      testID={`question-${index}-kind-${kind}`}
                    />
                  ))}
                </View>
                <TextField label={t`Question`} value={q.label} onChangeText={(label) => setQuestion(q.id, { label })} maxLength={BOUNDS.label} testID={`question-${index}-label`} />
                <TextField label={t`Hint (optional)`} value={q.hint} onChangeText={(hint) => setQuestion(q.id, { hint })} maxLength={BOUNDS.hint} testID={`question-${index}-hint`} />
                {q.kind === "one" || q.kind === "many" ? (
                  <View style={{ gap: 8 }}>
                    {q.options.map((option, i) => (
                      <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <View style={{ flex: 1 }}>
                          <TextField
                            label={t`Choice ${i + 1}`}
                            hideLabel
                            placeholder={t`Choice ${i + 1}`}
                            value={option}
                            onChangeText={(text) => setQuestion(q.id, { options: q.options.map((o, j) => (j === i ? text : o)) })}
                            maxLength={BOUNDS.option}
                            testID={`question-${index}-option-${i}`}
                          />
                        </View>
                        <IconButton icon="x" label={t`Remove choice`} disabled={q.options.length <= BOUNDS.options.min} onPress={() => setQuestion(q.id, { options: q.options.filter((_, j) => j !== i) })} />
                      </View>
                    ))}
                    {q.options.length < BOUNDS.options.max ? (
                      <View style={{ alignItems: "flex-start" }}>
                        <Button size="sm" variant="text" icon="plus" label={t`Add a choice`} onPress={() => setQuestion(q.id, { options: [...q.options, ""] })} testID={`question-${index}-add-option`} />
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {q.kind !== "confirm" ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <AText variant="label" color={palette.fg} style={{ flex: 1 }}>
                      {t`Must be answered`}
                    </AText>
                    <Toggle label={t`Must be answered`} value={q.required} onChange={(required) => setQuestion(q.id, { required })} testID={`question-${index}-required`} />
                  </View>
                ) : null}
                </>
              )}
            </Card>
          ))}
          {asked >= maxQuestions && limitHinted(perks, "application_questions") ? (
            <LevelNote testID="questions-level" text={t`Forms on this server ask up to ${maxQuestions} questions. Level 3 servers ask more.`} />
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {asked < maxQuestions ? (
              <Button size="md" variant="tonal" icon="plus" label={t`Add a question`} onPress={() => set({ questions: [...draft.questions, blankQuestion("short")] })} testID="question-add" />
            ) : null}
            <Button size="md" variant="outline" icon="eye" label={t`Preview`} disabled={!draft.questions.length} onPress={() => setPreviewing(true)} testID="form-preview" />
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Roles given on accept (${draft.roles_on_accept.length} of ${maxRoles})`}
          </AText>
          {roles.length ? roleChips(draft.roles_on_accept, (id) => set({ roles_on_accept: toggle(draft.roles_on_accept, id) }), "form-accept-role", maxRoles) : <NoteBox tone="info">{t`This server has no roles yet.`}</NoteBox>}
          {draft.roles_on_accept.length >= maxRoles && limitHinted(perks, "application_roles") ? (
            <LevelNote testID="roles-level" text={t`This server gives up to ${maxRoles} roles on accept. Level 3 servers give more.`} />
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Reviewers`}
          </AText>
          <AText variant="small" color={palette.muted}>
            {t`Roles that review this form. None: the server's reviewer roles. People with Manage server always review.`}
          </AText>
          {roleChips(draft.reviewer_roles, (id) => set({ reviewer_roles: toggle(draft.reviewer_roles, id) }), "form-reviewer-role", BOUNDS.reviewerRoles)}
        </View>

        <View style={{ gap: 16 }}>
          <AText variant="label" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Who may apply`}
          </AText>
          {numberField(t`Account age (days)`, "min_account_age_days")}
          {numberField(t`Member for (days)`, "min_member_days")}
          <View style={{ gap: 8 }}>
            <AText variant="small" color={palette.muted}>
              {t`Only people with one of these roles. None: anyone.`}
            </AText>
            {roleChips(draft.roles_any, (id) => set({ roles_any: toggle(draft.roles_any, id) }), "form-any-role", BOUNDS.reviewerRoles)}
          </View>
          {numberField(t`Wait after a refusal (days)`, "cooldown_days", t`From 0 to 90. 0: they can apply again at once.`)}
          {numberField(t`Waiting applications at most`, "max_pending", t`When this many wait for a decision, the form takes no more.`)}
        </View>

        {formId ? (
          <View style={{ alignItems: "flex-start" }}>
            <Button variant="outline" danger icon="trash" label={t`Delete form`} onPress={() => setDeleting(true)} testID="form-delete" />
          </View>
        ) : null}
      </KeyboardScrollView>
      {previewing ? <ApplySheet preview form={previewForm(serverId, draft, form)} onClose={() => setPreviewing(false)} /> : null}
      <ConfirmDialog
        visible={deleting}
        title={t`Delete this form?`}
        text={t`Its applications are deleted with it. This can't be undone.`}
        confirm={t`Delete form`}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          if (!formId) return;
          await deleteForm(client, serverId, formId);
          setDeleting(false);
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, type TextInputInstance, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { TextField } from "@/ui/auth/parts";
import { AText, Button, inputDirStyle, ParagraphText, ReorderList, Select, Sheet } from "@/ui/kit";
import { Toggle } from "@/ui/settings/parts";
import { Icon } from "@/ui/Icon";
import { FormScope, keyboardScrollProps, useRevealInScroll } from "@/ui/kit/keyboard";

import { BOX_RADIUS, RADIUS_SM, RText, RichSheet, SheetButton } from "./parts";
import {
  ANSWERS_MAX,
  ANSWER_MAX,
  type DraftAnswer,
  POLL_DURATIONS,
  QUESTION_MAX,
  draftProblem,
  moveItem,
  removeAnswer,
  toDataPoll,
} from "./poll";
import { PollEmoji } from "./PollEmoji";
import { radius } from "@/theme/tokens";

/** A few emoji to give an answer, picked inline (one sheet at a time) */
const QUICK_EMOJI = ["👍", "👎", "❤️", "😂", "😮", "😢", "🔥", "🎉", "✅", "❌", "⭐", "💡", "🍕", "☕", "🎮", "🎵", "⚽", "🏆", "🐱", "🐶", "🌙", "☀️", "🌈", "🤔"];

const newRow = (): DraftAnswer => ({ key: randomUUID(), text: "" });


/**
 * Write a poll (web CreatePoll): a question, two to ten answers (each with
 * an optional emoji, movable), how long it stays open, whether several
 * answers may be picked, and a preview. Sends itself; one key per sheet so
 * a double press or a retry sends once.
 */
export function PollCreateSheet({
  channel,
  visible,
  onClose,
  onPosted,
}: {
  channel: Channel;
  visible: boolean;
  onClose: () => void;
  /** after the poll was sent */
  onPosted?: () => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState<DraftAnswer[]>(() => [newRow(), newRow()]);
  const [duration, setDuration] = useState<number>(24);
  const [multiple, setMultiple] = useState(false);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [tried, setTried] = useState(false);
  // the answer whose emoji is being chosen (in a sheet from the bottom)
  const [emojiFor, setEmojiFor] = useState<string>();
  const [focusKey, setFocusKey] = useState<string>();
  const key = useRef(randomUUID());
  // the focused field scrolls into view above the keyboard; Return on the question goes to answer 1
  const { scroll, onScroll, reveal } = useRevealInScroll();
  const answerFields = useRef(new Map<string, { current: TextInputInstance | null }>());
  const answerField = (rowKey: string) => {
    let field = answerFields.current.get(rowKey);
    if (!field) {
      field = { current: null };
      answerFields.current.set(rowKey, field);
    }
    return field;
  };

  const problem = draftProblem(question, answers);
  const dirty = !!question || answers.some((a) => a.text);

  const durationLabel = (hours: number) => {
    switch (hours) {
      case 1:
        return t`1 hour`;
      case 4:
        return t`4 hours`;
      case 8:
        return t`8 hours`;
      case 24:
        return t`24 hours`;
      case 72:
        return t`3 days`;
      case 168:
        return t`1 week`;
      default:
        return t`2 weeks`;
    }
  };

  const problemText =
    problem === "question"
      ? t`Write a question.`
      : problem === "answers"
        ? t`Add at least two answers.`
        : problem === "answer"
          ? t`An answer can be at most ${ANSWER_MAX} characters.`
          : undefined;

  const update = (rowKey: string, change: Partial<DraftAnswer>) => setAnswers((list) => list.map((a) => (a.key === rowKey ? { ...a, ...change } : a)));

  const addAnswer = () => {
    if (answers.length >= ANSWERS_MAX) return;
    const row = newRow();
    setAnswers((list) => [...list, row]);
    setFocusKey(row.key);
  };

  const close = () => {
    if (sending) return;
    onClose();
  };

  const send = async () => {
    setTried(true);
    if (problem || sending) return;
    setSending(true);
    setError(undefined);
    try {
      await channel.sendMessage({ poll: toDataPoll(question, answers, duration, multiple) }, key.current);
      onPosted?.();
      onClose();
      setQuestion("");
      setAnswers([newRow(), newRow()]);
      setTried(false);
      key.current = randomUUID();
    } catch (err) {
      setError(describeError(err));
      key.current = randomUUID();
    } finally {
      setSending(false);
    }
  };

  const filled = answers.filter((a) => a.text.trim());
  const banner = error ?? (tried ? problemText : undefined);

  return (
    <RichSheet visible={visible} onClose={close} dismissable={!dirty && !sending} testID="create-poll">
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={32} {...keyboardScrollProps} contentContainerStyle={{ paddingHorizontal: 16, gap: 16, paddingBottom: 4 }}>
        <FormScope reveal={reveal}>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="list-checks" size="xl" color={palette.accentText} />
            <RText variant="subheading" weight="bold" color={palette.header}>
              {t`Create poll`}
            </RText>
          </View>
          <RText variant="label" color={palette.fg2}>
            {t`Ask a question and let people vote. Results update live.`}
          </RText>
        </View>

        <View>
          <TextField
            testID="poll-question"
            label={t`Question`}
            placeholder={t`What do you want to ask?`}
            maxLength={QUESTION_MAX}
            value={question}
            onChangeText={setQuestion}
            autoFocus
            multiline
            // the question wraps, but Return moves on to the first answer
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => {
              const first = answers[0];
              if (first) answerField(first.key).current?.focus();
            }}
          />
          <RText variant="caption" color={palette.muted} style={{ alignSelf: "flex-end", marginTop: 4 }}>
            {`${[...question].length}/${QUESTION_MAX}`}
          </RText>
        </View>

        <View accessibilityRole="none" accessibilityLabel={t`Answers`} style={{ gap: 8 }}>
          <RText variant="smallLoose" weight="semibold" color={palette.fg2}>
            {t`Answers`}
          </RText>
          {/* hold the grip and drag an answer up or down (owner 2026-12-02: by touch, not a menu) */}
          <ReorderList
            testID="poll-answers"
            items={answers}
            keyOf={(answer) => answer.key}
            rowHeight={44}
            onMove={(from, to) => setAnswers((l) => moveItem(l, from, to))}
            handleLabel={(index) => t`Move answer ${index + 1}`}
            renderItem={(answer, index, handle) => (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 44 }}>
                {handle}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t`Emoji for answer ${index + 1}`}
                  onPress={() => setEmojiFor(answer.key)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: RADIUS_SM,
                    borderWidth: 1,
                    borderColor: palette.borderSubtle,
                    backgroundColor: palette.field,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {answer.emoji ? <PollEmoji emoji={answer.emoji} /> : <Icon name="smiley" size="lg" color={palette.fg2} />}
                </Pressable>
                <TextInput
                  ref={(input) => {
                    answerField(answer.key).current = input;
                    if (input && focusKey === answer.key) {
                      input.focus();
                      setFocusKey(undefined);
                    }
                  }}
                  value={answer.text}
                  maxLength={ANSWER_MAX}
                  placeholder={t`Answer ${index + 1}`}
                  accessibilityLabel={t`Answer ${index + 1}`}
                  placeholderTextColor={palette.muted}
                  selectionColor={palette.accent}
                  onChangeText={(text) => update(answer.key, { text })}
                  onFocus={() => reveal(answerField(answer.key))}
                  keyboardAppearance={palette.dark ? "dark" : "light"}
                  // Next goes to the answer below (the last one adds a row); Done once no row can be added
                  returnKeyType={index < answers.length - 1 || answers.length < ANSWERS_MAX ? "next" : "done"}
                  submitBehavior={index < answers.length - 1 || answers.length < ANSWERS_MAX ? "submit" : "blurAndSubmit"}
                  onSubmitEditing={() => {
                    const below = answers[index + 1];
                    if (below) answerField(below.key).current?.focus();
                    else addAnswer();
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: 44,
                    paddingHorizontal: 12,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: palette.fieldBorder,
                    backgroundColor: palette.field,
                    color: palette.fg,
                    fontSize: 16,
                    fontFamily: fontFamily(i18n.locale),
                    ...inputDirStyle(answer.text),
                  }}
                />
                <Pressable
                  testID={`poll-answer-remove-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={t`Remove answer ${index + 1}`}
                  onPress={() => setAnswers((l) => removeAnswer(l, index))}
                  style={({ pressed }) => ({
                    width: 36,
                    height: 44,
                    borderRadius: RADIUS_SM,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: pressed ? palette.navSelected : "transparent",
                  })}
                >
                  <Icon name="x" size="lg" color={palette.iconMuted} />
                </Pressable>
              </View>
            )}
          />
          {answers.length < ANSWERS_MAX ? (
            <View style={{ alignSelf: "flex-start" }}>
              <Button testID="poll-add-answer" variant="tonal" icon="plus" label={t`Add answer`} onPress={addAnswer} />
            </View>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <RText variant="smallLoose" weight="semibold" color={palette.fg2}>
            {t`Open for`}
          </RText>
          <Select
            testID="poll-duration"
            label={t`Open for`}
            value={duration}
            options={POLL_DURATIONS.map((hours) => ({ value: hours, label: durationLabel(hours) }))}
            onChange={setDuration}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <RText variant="label" color={palette.fg}>
              {t`Allow more than one answer`}
            </RText>
            <RText variant="caption" color={palette.muted}>
              {t`People can pick several answers.`}
            </RText>
          </View>
          <Toggle value={multiple} onChange={setMultiple} label={t`Allow more than one answer`} testID="poll-multiple" />
        </View>

        <View testID="poll-preview" accessibilityLabel={t`Preview`} style={{ gap: 8, padding: 12, borderRadius: BOX_RADIUS, backgroundColor: palette.field }}>
          <RText variant="caption" weight="semibold" color={palette.muted}>
            {t`Preview`}
          </RText>
          <ParagraphText variant="body" weight="semibold" color={palette.fg}>
            {question.trim() || t`Your question`}
          </ParagraphText>
          <RText variant="caption" color={palette.muted}>
            {multiple ? t`Choose one or more answers` : t`Choose one answer`}
          </RText>
          {filled.map((answer) => (
            <View
              key={answer.key}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
                paddingVertical: 12,
                paddingHorizontal: 12,
                borderRadius: RADIUS_SM,
                borderWidth: 1,
                borderColor: palette.borderSubtle,
                backgroundColor: palette.frame,
              }}
            >
              <View style={{ width: 16, height: 16, borderRadius: multiple ? 4 : 8, borderWidth: 2, borderColor: palette.borderStrong }} />
              {answer.emoji ? <PollEmoji emoji={answer.emoji} /> : null}
              <AText autoDir variant="label" color={palette.fg} style={{ flex: 1 }}>
                {answer.text}
              </AText>
            </View>
          ))}
          <RText variant="caption" color={palette.muted}>
            {t`Open for ${durationLabel(duration)}`}
          </RText>
        </View>
        </FormScope>
      </ScrollView>

      {/* a line over the buttons: words scrolled under them read as cut off without it */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
        {banner ? (
          <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: BOX_RADIUS, backgroundColor: palette.field }}>
            <Icon name="warning-circle" size="md" color={palette.danger} />
            <RText variant="label" color={palette.fg} style={{ flex: 1 }}>
              {banner}
            </RText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SheetButton label={t`Cancel`} onPress={close} disabled={sending} />
          <SheetButton testID="poll-post" label={t`Post poll`} primary onPress={() => void send()} disabled={sending} />
        </View>
      </View>
      {/* an answer's emoji: a sheet from the bottom, like every other choice in the app */}
      <Sheet visible={!!emojiFor} onClose={() => setEmojiFor(undefined)} testID="poll-emoji-sheet">
        <RText variant="subheading" weight="bold" color={palette.header} accessibilityRole="header">
          {t`Emoji for the answer`}
        </RText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {QUICK_EMOJI.map((emoji) => {
            const answer = answers.find((a) => a.key === emojiFor);
            const on = answer?.emoji === emoji;
            return (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={emoji}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (emojiFor) update(emojiFor, { emoji: on ? undefined : emoji });
                  setEmojiFor(undefined);
                }}
                style={({ pressed }) => ({
                  width: 52,
                  height: 52,
                  borderRadius: RADIUS_SM,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: on || pressed ? palette.navSelected : "transparent",
                })}
              >
                <Text style={{ fontSize: 28, lineHeight: 34 }}>{emoji}</Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </RichSheet>
  );
}

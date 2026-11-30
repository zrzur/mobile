import type { IconName } from "@/ui/Icon";

/** Filter rules (web: settings/server/automod.ts) */
export type TriggerType = "Keywords" | "MentionSpam" | "LinkSpam" | "RepeatedMessages";
export type Trigger =
  | { type: "Keywords"; words: string[]; allow?: string[] }
  | { type: "MentionSpam"; max: number }
  | { type: "LinkSpam"; new_member_minutes?: number | null; allowed_domains?: string[] }
  | { type: "RepeatedMessages"; channels: number; seconds: number }
  | PresetTrigger;
export type Rule = {
  id: string;
  name: string;
  enabled?: boolean;
  trigger: Trigger;
  actions: { block?: boolean; alert_channel?: string | null; timeout_minutes?: number | null };
  exempt_roles?: string[];
  exempt_channels?: string[];
};

export const MAX_RULES = 10;
export const PRESET_ID = "preset-arabic-insults";
export const PRESET_WORDS = ["يا كلب", "يا حمار", "عاهرة"];
/** A word list kept by Zrzur Shield ("Commonly flagged words", web 2026-11-28) */
export type ShieldPreset = "InsultsAndSlurs" | "SexualContent" | "SevereProfanity";
export const SHIELD_PRESETS: ShieldPreset[] = ["InsultsAndSlurs", "SexualContent", "SevereProfanity"];
export const SHIELD_PRESET_ICON: Record<ShieldPreset, IconName> = { InsultsAndSlurs: "warning-octagon", SexualContent: "eye-slash", SevereProfanity: "chat-circle" };
export type PresetTrigger = { type: "Preset"; presets: ShieldPreset[]; allow?: string[] };
/** Fixed id of the one rule that holds the chosen presets */
export const SHIELD_RULE_ID = "preset-shield";
/** Longest allow list of the preset rule, and longest word on it */
export const SHIELD_ALLOW_MAX = 100;
export const SHIELD_WORD_MAX = 60;

/** The preset trigger of a rule, when it has one */
export function presetTrigger(rule: Rule): PresetTrigger | undefined {
  return rule.trigger.type === "Preset" ? rule.trigger : undefined;
}

/** The rule that holds the presets, if the server has one */
export function findPresetRule(rules: Rule[]) {
  return rules.find((rule) => presetTrigger(rule));
}

/**
 * The rules after a preset is switched on or off (web togglePreset): the
 * presets live in one rule, which counts as one of the server's rules and
 * goes when the last preset is switched off. A new rule blocks.
 */
export function togglePreset(rules: Rule[], preset: ShieldPreset, name: string): Rule[] {
  const current = findPresetRule(rules);
  const chosen = new Set(current ? presetTrigger(current)!.presets : []);
  if (chosen.has(preset)) chosen.delete(preset);
  else chosen.add(preset);
  const presets = SHIELD_PRESETS.filter((entry) => chosen.has(entry));
  if (!presets.length) return rules.filter((rule) => rule !== current);
  const trigger: PresetTrigger = { type: "Preset", presets, allow: current ? (presetTrigger(current)!.allow ?? []) : [] };
  const rule: Rule = { ...(current ?? { ...newRule(rules), id: SHIELD_RULE_ID }), name: current?.name || name, trigger };
  return current ? rules.map((entry) => (entry === current ? rule : entry)) : [...rules, rule];
}

/** The preset rule with a new allow list, cut to what the server takes */
export function withPresetAllow(rule: Rule, allow: string[]): Rule {
  const trigger = presetTrigger(rule)!;
  const words = [...new Set(allow)].filter((word) => word.length <= SHIELD_WORD_MAX).slice(0, SHIELD_ALLOW_MAX);
  return { ...rule, trigger: { ...trigger, allow: words } };
}

export const TRIGGER_ICON: Record<TriggerType, IconName> = { Keywords: "text-aa", MentionSpam: "at", LinkSpam: "link", RepeatedMessages: "copy" };

export const DEFAULTS: Record<TriggerType, Trigger> = {
  Keywords: { type: "Keywords", words: [], allow: [] },
  MentionSpam: { type: "MentionSpam", max: 5 },
  LinkSpam: { type: "LinkSpam", new_member_minutes: 10, allowed_domains: [] },
  RepeatedMessages: { type: "RepeatedMessages", channels: 3, seconds: 30 },
};

/** Split a typed list on new lines, commas and Arabic commas (web: automod.ts) */
export function parseList(text: string) {
  return text
    .split(/[\n,،]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function newRule(rules: Rule[]): Rule {
  let n = rules.length + 1;
  while (rules.some((r) => r.id === `rule${n}`)) n++;
  return { id: `rule${n}`, name: "", enabled: true, trigger: DEFAULTS.Keywords, actions: { block: true }, exempt_roles: [], exempt_channels: [] };
}

export function upsertRule(rules: Rule[], rule: Rule) {
  return rules.some((r) => r.id === rule.id) ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule];
}

export type Problem = "name" | "words" | "numbers" | "link" | "action" | null;

/** The first thing that keeps a rule from being saved */
export function problemOf(rule: Rule): Problem {
  if (!rule.name.trim()) return "name";
  const tr = rule.trigger;
  if (tr.type === "Keywords" && tr.words.length === 0) return "words";
  if (tr.type === "MentionSpam" && !(tr.max >= 1 && tr.max <= 50)) return "numbers";
  if (tr.type === "RepeatedMessages" && !(tr.channels >= 2 && tr.channels <= 20 && tr.seconds >= 1 && tr.seconds <= 3600)) return "numbers";
  if (tr.type === "LinkSpam" && !tr.new_member_minutes && !(tr.allowed_domains ?? []).length) return "link";
  if (!rule.actions.block && !rule.actions.alert_channel && !rule.actions.timeout_minutes) return "action";
  return null;
}

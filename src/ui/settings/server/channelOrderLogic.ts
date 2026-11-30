/**
 * The order of a server's channels and categories (web
 * navigation/channels/ordering.ts), and the flat list the reorder sheet
 * drags in: each category as a header row followed by its channels.
 */

export type OrderedCategory = { id: string; title: string; channelIds: string[] };
export type StoredCategory = { id: string; title: string; channels: string[] };

/** The categories in order, with "default" (channels in no category) first */
export function orderedCategories(categories: StoredCategory[] | undefined, knownChannelIds: string[]): OrderedCategory[] {
  const known = new Set(knownChannelIds);
  const uncategorised = new Set(knownChannelIds);
  const ordered = (categories ?? [])
    .map((category) => {
      for (const id of category.channels) uncategorised.delete(id);
      return { id: category.id, title: category.title, channelIds: category.channels.filter((id) => known.has(id)) };
    })
    .filter((category) => category.id !== "default" || category.channelIds.length);
  const rest = [...uncategorised];
  const fallback = ordered.find((category) => category.id === "default");
  if (fallback) fallback.channelIds = [...fallback.channelIds, ...rest];
  else ordered.unshift({ id: "default", title: "Default", channelIds: rest });
  // "default" leads, as the list shows it
  return [...ordered.filter((c) => c.id === "default"), ...ordered.filter((c) => c.id !== "default")];
}

/**
 * Categories as the server stores them. "default" is stored only when the
 * server has it already or its channels were reordered, so a reorder never
 * adds a made-up "Default" category.
 */
export function categoriesToSave(ordered: OrderedCategory[], storedIds: string[], touchedDefault: boolean): StoredCategory[] {
  return ordered
    .filter((category) => category.id !== "default" || storedIds.includes("default") || touchedDefault)
    .map(({ id, title, channelIds }) => ({ id, title, channels: channelIds }));
}

export type FlatRow = { kind: "category"; id: string } | { kind: "channel"; id: string };

/** Header, its channels, next header… */
export function flatten(ordered: OrderedCategory[]): FlatRow[] {
  return ordered.flatMap((category) => [{ kind: "category" as const, id: category.id }, ...category.channelIds.map((id) => ({ kind: "channel" as const, id }))]);
}

/** Where a channel dragged from `from` may land: never above the first header */
export function clampTarget(to: number, length: number): number {
  return Math.min(length - 1, Math.max(1, to));
}

/**
 * The channel at `from` moved to `to` in the flat list: each channel
 * belongs to the header above it. Titles come from `ordered`.
 */
export function moveInFlat(ordered: OrderedCategory[], from: number, to: number): OrderedCategory[] {
  const flat = flatten(ordered);
  const row = flat[from];
  if (!row || row.kind !== "channel") return ordered;
  const target = clampTarget(to, flat.length);
  if (target === from) return ordered;
  const next = [...flat];
  next.splice(from, 1);
  next.splice(target, 0, row);
  const titles = new Map(ordered.map((category) => [category.id, category.title]));
  const result: OrderedCategory[] = [];
  for (const item of next) {
    if (item.kind === "category") result.push({ id: item.id, title: titles.get(item.id) ?? "", channelIds: [] });
    else result.at(-1)?.channelIds.push(item.id);
  }
  return result;
}

/** One category a step up (-1) or down (+1); "default" stays first */
export function stepCategory(ordered: OrderedCategory[], id: string, step: -1 | 1): OrderedCategory[] {
  const index = ordered.findIndex((category) => category.id === id);
  const target = index + step;
  if (index < 0 || id === "default" || target < 0 || target >= ordered.length || ordered[target].id === "default") return ordered;
  const next = [...ordered];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Whether two orders are the same */
export function sameOrder(a: OrderedCategory[], b: OrderedCategory[]): boolean {
  return a.length === b.length && a.every((category, i) => category.id === b[i].id && category.channelIds.join() === b[i].channelIds.join());
}

/**
 * Whether the channels with no category were reordered or one joined them
 * (only taking one out of them leaves "default" unstored, as on the web)
 */
export function defaultTouched(before: OrderedCategory[], after: OrderedCategory[]): boolean {
  const a = before.find((c) => c.id === "default")?.channelIds ?? [];
  const b = after.find((c) => c.id === "default")?.channelIds ?? [];
  return b.join() !== a.filter((id) => b.includes(id)).join();
}

/**
 * Channels this account can't see stay in the category they were in (at
 * its end): the list only moved the ones it showed.
 */
export function keepHidden(saved: StoredCategory[], stored: StoredCategory[] | undefined, knownChannelIds: string[]): StoredCategory[] {
  const known = new Set(knownChannelIds);
  const hidden = new Map((stored ?? []).map((category) => [category.id, category.channels.filter((id) => !known.has(id))]));
  return saved.map((category) => {
    const extra = hidden.get(category.id) ?? [];
    return extra.length ? { ...category, channels: [...category.channels, ...extra] } : category;
  });
}

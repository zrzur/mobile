import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import {
  type CommunityItem,
  type CommunityListKind,
  communityApi,
} from "@/ui/designs/api";
import { Decorated } from "@/ui/designs/parts";
import {
  NAMEPLATE_RATIO,
  communityStillUrl,
  effectStillUrl,
  isCommunityRef,
} from "@/ui/designs/style";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { useCdn } from "@/ui/invite/media";

import { SmallButton } from "../parts";
import { LookPickerSheet } from "./profile-look";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

/**
 * The designs people published, to wear one from the profile page (web
 * LookShelf): Zrzur no longer ships its own decorations, nameplates or
 * effects, every one is a creator's (`c:<id>`). The most popular few are
 * offered here; the Designs page has the rest.
 */

/** How many the picker offers (web shows 7 under the row; a phone sheet has room for a few more) */
export const SHELF_SIZE = 24;

type Shelf = { state: "loading" | "ready" | "error"; items: CommunityItem[] };

const shelves = new Map<
  CommunityListKind,
  { at: number; items: CommunityItem[] }
>();
/** No new request for five minutes (web staleTime) */
const FRESH_MS = 5 * 60_000;

export function useLookShelf(kind: CommunityListKind): Shelf {
  const client = useClient();
  const [shelf, setShelf] = useState<Shelf>(() => {
    const kept = shelves.get(kind);
    return kept
      ? { state: "ready", items: kept.items }
      : { state: "loading", items: [] };
  });
  useEffect(() => {
    const kept = shelves.get(kind);
    if (kept && Date.now() - kept.at < FRESH_MS) return;
    let live = true;
    communityApi
      .list(client, kind, { sort: "popular", offset: 0, limit: SHELF_SIZE })
      .then((page) => {
        shelves.set(kind, { at: Date.now(), items: page.items });
        if (live) setShelf({ state: "ready", items: page.items });
      })
      .catch(() => {
        if (live)
          setShelf((s) => (s.items.length ? s : { state: "error", items: [] }));
      });
    return () => {
      live = false;
    };
  }, [client, kind]);
  return shelf;
}

const names = new Map<string, string>();

/** The name of a design worn (`c:<id>`), once it is known */
export function useDesignName(
  ref: string | undefined,
  known?: CommunityItem[],
): string | undefined {
  const client = useClient();
  const id = isCommunityRef(ref) ? ref!.slice(2) : undefined;
  const fromList = id
    ? known?.find((item) => item._id === id)?.name
    : undefined;
  const [name, setName] = useState<string | undefined>(
    id ? names.get(id) : undefined,
  );
  useEffect(() => {
    if (!id || names.has(id) || fromList) return;
    let live = true;
    communityApi
      .details(client, id)
      .then((details) => {
        names.set(id, details.item.name);
        if (live) setName(details.item.name);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, id, fromList]);
  return fromList ?? (id ? (names.get(id) ?? name) : undefined);
}

/** A decoration drawn round the wearer's avatar: a creator's still frame */
export function ShelfAvatar({
  url,
  name,
  size,
  file,
}: {
  url?: string;
  name?: string;
  size: number;
  file?: string;
}) {
  const cdn = useCdn();
  return (
    <Decorated size={size} still={communityStillUrl(cdn, file)}>
      <Avatar url={url} name={name} size={size} />
    </Decorated>
  );
}

/** One design's picture in the picker */
export function ShelfArt({
  kind,
  file,
  avatarUrl,
  name,
}: {
  kind: CommunityListKind;
  file?: string;
  avatarUrl?: string;
  name?: string;
}) {
  const cdn = useCdn();
  if (kind === "decorations")
    return <ShelfAvatar url={avatarUrl} name={name} size={36} file={file} />;
  const uri =
    kind === "effects"
      ? effectStillUrl(cdn, file)
      : communityStillUrl(cdn, file);
  if (!uri) return null;
  return (
    <View style={{ width: "100%", alignItems: "center" }}>
      <Image
        source={{ uri }}
        cachePolicy="memory-disk"
        key={uri}
        recyclingKey={uri}
        contentFit={kind === "effects" ? "cover" : "contain"}
        style={
          kind === "nameplates"
            ? {
                width: "100%",
                aspectRatio: NAMEPLATE_RATIO,
                borderRadius: radius.sm,
              }
            : { width: 52, height: 52, borderRadius: radius.sm }
        }
      />
    </View>
  );
}

/** What a picker sends back: the design worn (`c:<id>`) and its image, or none */
export type ShelfPick = { ref: string | undefined; file: string | undefined };

/**
 * Pick a decoration, nameplate or effect from the popular designs (web
 * LookShelf in the Look section). The one worn now stays first even when it
 * is not among them; "See all designs" opens the gallery of this kind.
 */
export function DesignPickerSheet({
  kind,
  title,
  description,
  searchLabel,
  noneLabel,
  emptyText,
  note,
  value,
  file,
  avatarUrl,
  name,
  onApply,
  onSeeAll,
  onClose,
  testID,
}: {
  kind: CommunityListKind;
  title: string;
  description?: string;
  searchLabel: string;
  noneLabel: string;
  emptyText: string;
  note?: string;
  /** `c:<id>` worn in the look being edited */
  value: string | undefined;
  /** its image */
  file: string | undefined;
  avatarUrl?: string;
  name?: string;
  onApply: (pick: ShelfPick) => void;
  onSeeAll: () => void;
  onClose: () => void;
  testID?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const shelf = useLookShelf(kind);
  const worn = isCommunityRef(value) ? value : undefined;
  const wornName = useDesignName(worn, shelf.items);
  const files = new Map<string, string>(
    shelf.items.map((item) => [`c:${item._id}`, item.file._id]),
  );
  if (worn && file && !files.has(worn)) files.set(worn, file);
  const items = [
    ...(worn && !shelf.items.some((item) => `c:${item._id}` === worn)
      ? [{ id: worn, label: wornName ?? t`Your design` }]
      : []),
    ...shelf.items.map((item) => ({ id: `c:${item._id}`, label: item.name })),
  ];
  return (
    <LookPickerSheet
      testID={testID}
      title={title}
      description={description}
      searchLabel={searchLabel}
      noneLabel={noneLabel}
      emptyText={
        shelf.state === "error"
          ? t`Designs couldn't be loaded. Check your connection and try again.`
          : emptyText
      }
      note={note}
      items={items}
      value={worn}
      loading={shelf.state === "loading"}
      tile={(id) =>
        id ? (
          <ShelfArt
            kind={kind}
            file={files.get(id)}
            avatarUrl={avatarUrl}
            name={name}
          />
        ) : kind === "decorations" ? (
          <Avatar url={avatarUrl} name={name} size={36} />
        ) : (
          <Icon name="prohibit" size="xl" color={palette.muted} />
        )
      }
      extra={
        <View style={{ flexDirection: "row" }}>
          <SmallButton
            label={t`See all designs`}
            onPress={onSeeAll}
            testID={testID ? `${testID}-all` : undefined}
          />
        </View>
      }
      onApply={(id) =>
        onApply({ ref: id, file: id ? files.get(id) : undefined })
      }
      onClose={onClose}
    />
  );
}

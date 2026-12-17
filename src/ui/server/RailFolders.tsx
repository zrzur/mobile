import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useCallback, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { SheetHeader } from "@/ui/kit";
import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useServerIds } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { showAppDialog } from "@/ui/kit/appDialog";
import { showError } from "@/ui/kit/toast";
import { GroupRow, RowGroup } from "@/ui/app/parts";
import { Sheet } from "@/ui/kit/Sheet";
import { AuthButton, TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { MentionDot, StateBar } from "@/ui/app/railMarks";
import { Avatar } from "@/ui/Avatar";
import { alpha } from "@/ui/lobby/lobbyLogic";

import { deleteFolder, editFolder, FOLDER_COLOURS, type RailEntry, railEntries, type ServerFolder, toggleFolder } from "./syncedLogic";
import { RailDraggable, useRailA11y, useRailDrag } from "./RailDrag";
import { MODAL_GAP } from "./ulid";
import { useFolders, useRailOrder } from "./useSyncedOptions";
import { radius } from "@/theme/tokens";

const isHex = (c?: string): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c);

/**
 * The rail's servers and folders in the order synced with the web (web:
 * Ordering.orderedEntries). Use in place of `useServerIds()` in the rail.
 */
export function useRailEntries(): RailEntry[] {
  const ids = useServerIds();
  const order = useRailOrder();
  const { folders } = useFolders();
  return railEntries(ids, order, folders);
}

/** Mentions and unread of a folder's servers, as one snapshot */
function useFolderState(servers: string[]) {
  const client = useClient();
  const key = servers.join(",");
  const json = useSolid(
    useCallback(() => {
      let mentions = 0;
      let unread = false;
      const icons: { id: string; url?: string; name: string }[] = [];
      for (const id of key.split(",")) {
        const s = client.servers.get(id);
        if (!s) continue;
        if (icons.length < 4) icons.push({ id, url: s.iconURL, name: s.name });
        if (s.unread) unread = true;
        for (const c of s.channels) if (!c.muted) mentions += c.mentions?.size ?? 0;
      }
      return JSON.stringify({ mentions, unread, icons });
    }, [client, key]),
  );
  return JSON.parse(json) as { mentions: number; unread: boolean; icons: { id: string; url?: string; name: string }[] };
}

/**
 * A folder of servers in the rail, collapsible in place (web: FolderEntry):
 * closed it shows up to four server icons on the folder colour; open, the
 * folder icon on top and its servers under it on a tinted column. A press
 * opens or closes it; a long press offers Edit folder and Delete folder.
 * `renderServer` draws one server tile as the rail does.
 */
export function FolderTile({ folder, servers, selected, renderServer }: { folder: ServerFolder; servers: string[]; selected?: string; renderServer: (id: string) => ReactNode }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { save } = useFolders();
  const state = useFolderState(servers);
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState(false);
  const collapsed = folder.collapsed ?? false;
  const name = folder.name || t`Folder`;
  const colour = isHex(folder.colour) ? folder.colour : palette.accent;
  const holdsSelected = !!selected && servers.includes(selected);
  const bar = collapsed && holdsSelected ? "selected" : collapsed && state.unread ? "unread" : null;
  const drag = useRailDrag();
  const openMenu = useCallback(() => setMenu(true), []);
  const a11y = useRailA11y(folder.id, openMenu);
  const label = useCallback(() => name, [name]);

  return (
    <View testID={`rail-folder-${folder.id}`} style={{ alignItems: "center", gap: 8, paddingVertical: collapsed ? 0 : 6, borderRadius: radius.card, backgroundColor: collapsed ? "transparent" : tint(colour, 0.14) }}>
      {/* a resting finger lifts the folder to drag it; resting longer, or letting go, opens its menu */}
      <RailDraggable id={folder.id} label={label} onMenu={openMenu}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ expanded: !collapsed }}
        {...a11y}
        onPress={() => {
          if (drag && !drag.tapAllowed()) return;
          void save((list) => toggleFolder(list, folder.id)).catch(showError);
        }}
        style={{ width: 54, height: 48, alignItems: "center", justifyContent: "center" }}
      >
        <StateBar state={bar} />
        <View style={{ width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: collapsed ? tint(colour, 0.28) : "transparent" }}>
          {collapsed && state.icons.length ? <FolderPreview icons={state.icons} /> : <FolderGlyph colour={colour} />}
        </View>
        {collapsed ? <MentionDot count={state.mentions} /> : null}
      </Pressable>
      </RailDraggable>
      {!collapsed ? servers.map((id) => <View key={id}>{renderServer(id)}</View>) : null}
      <FolderMenu
        visible={menu}
        onClose={() => setMenu(false)}
        onEdit={() => {
          setMenu(false);
          setTimeout(() => setEdit(true), Platform.OS === "ios" ? MODAL_GAP : 0);
        }}
        onDelete={() => {
          setMenu(false);
          // asks first; the servers stay, only the grouping goes
          showAppDialog({
            title: t`Delete this folder?`,
            text: t`The servers in it stay in your list. Only the folder goes.`,
            confirm: t`Delete folder`,
            cancel: t`Cancel`,
            danger: true,
            onConfirm: () => void save((list) => deleteFolder(list, folder.id)).catch(showError),
          });
        }}
      />
      {edit ? <FolderEditSheet folder={folder} onClose={() => setEdit(false)} /> : null}
    </View>
  );
}

/** A closed folder's face, carried under the finger while dragging */
export function FolderGhost({ folder, servers }: { folder: ServerFolder; servers: string[] }) {
  const { palette } = useTheme();
  const state = useFolderState(servers);
  const colour = isHex(folder.colour) ? folder.colour : palette.accent;
  return (
    <View style={{ width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: tint(colour, 0.28) }}>
      {state.icons.length ? <FolderPreview icons={state.icons} /> : <FolderGlyph colour={colour} />}
    </View>
  );
}

/** A folder colour at a share over nothing (web: folderTint); the accent may come as any colour string */
const tint = (colour: string, share: number) => (isHex(colour) ? alpha(colour, share) : colour);

/**
 * A closed folder's servers: a 2 × 2 grid of 16 px icons with 3 px gaps
 * (web: 11 units of the 32-unit Avatar box, at 48 px); one or two servers
 * sit side by side on one row, centred.
 */
function FolderPreview({ icons }: { icons: { id: string; url?: string; name: string }[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, width: PREVIEW * 2 + 3, justifyContent: "center", alignContent: "center" }}>
      {icons.map((s) => (
        <Avatar key={s.id} url={s.url} name={s.name} size={PREVIEW} square />
      ))}
    </View>
  );
}
const PREVIEW = 16;

/** The open folder: a filled folder with its front flap tilted open, in the folder colour (web: FolderGlyph) */
function FolderGlyph({ colour }: { colour: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false}>
      <Path fill={colour} d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.6c.66 0 1.3.26 1.77.73L12.4 6.3h6.1A2.5 2.5 0 0 1 21 8.8V9.5H8.2a3 3 0 0 0-2.8 1.94L3 17.9z" />
      <Path fill={colour} d="M7.3 11.9A1.8 1.8 0 0 1 9 10.75h12.2a1.2 1.2 0 0 1 1.12 1.63l-2.6 6.75A2.2 2.2 0 0 1 17.67 20.5H4.3a.8.8 0 0 1-.75-1.08z" />
    </Svg>
  );
}

/** Edit folder / Delete folder (web: ServerFolderContextMenu); deleting keeps the servers */
function FolderMenu({ visible, onClose, onEdit, onDelete }: { visible: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const { t } = useLingui();
  return (
    <Sheet visible={visible} onClose={onClose} testID="folder-menu">
      <RowGroup>
        <GroupRow first icon="pencil-simple" label={t`Edit folder`} onPress={onEdit} testID="folder-edit" />
      </RowGroup>
      <RowGroup>
        <GroupRow first icon="trash" danger label={t`Delete folder`} onPress={onDelete} testID="folder-delete" />
      </RowGroup>
    </Sheet>
  );
}

/** Rename a folder or change its colour (web: EditServerFolder) */
function FolderEditSheet({ folder, onClose }: { folder: ServerFolder; onClose: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const { save } = useFolders();
  const [name, setName] = useState(folder.name);
  const [colour, setColour] = useState<string | undefined>(folder.colour);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await save((list) => editFolder(list, folder.id, { name, colour }));
      onClose();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} testID="folder-edit-sheet">
      <SheetHeader icon="folder" title={t`Edit folder`} />
      <TextField label={t`Name`} value={name} onChangeText={setName} testID="folder-name" />
      <AText variant="smallLoose" weight="semibold" color={palette.fg2}>
        {t`Folder colour`}
      </AText>
      <View style={{ gap: 8 }}>
        {FOLDER_COLOURS.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {row.map((value) => {
              const on = colour === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t`Set folder colour to ${value}`}
                  onPress={() => setColour(on ? undefined : value)}
                  style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                >
                  <View style={{ width: 28, height: 28, borderRadius: radius.full, backgroundColor: value, borderWidth: on ? 3 : 0, borderColor: palette.fg }} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {error ? (
        <AText variant="small" color={palette.danger} accessibilityRole="alert">
          {error}
        </AText>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: "center" }}>
          <AText variant="bodyTight" weight="semibold" color={palette.fg2}>
            {t`Cancel`}
          </AText>
        </Pressable>
        <AuthButton status={busy ? "submitting" : "ready"} onPress={() => void submit()} testID="folder-save">
          {t`Save`}
        </AuthButton>
      </View>
    </Sheet>
  );
}

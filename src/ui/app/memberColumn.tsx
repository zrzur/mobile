import { useLingui } from "@lingui/react/macro";
import { useSyncExternalStore } from "react";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from "react-native-reanimated";

import { secureStorage } from "@/lib/secureStorage";
import { useTheme } from "@/theme/ThemeProvider";
import { isRTL } from "@/ui/kit/direction";
import { useReduceMotion } from "@/ui/kit/motion";
import { GroupMemberList, MemberList } from "@/ui/profile/MemberList";

import { MEMBER_WIDTH } from "./useWide";

/**
 * Whether the member list shows beside the chat in the desktop layout (web
 * LAYOUT_SECTIONS.MEMBER_SIDEBAR: on by default, the header's Member list
 * button turns it off and on, and the choice is kept).
 */
const KEY = "zrzur.memberColumn";
let shown = true;
const listeners = new Set<() => void>();

secureStorage.get(KEY).then((value) => {
  if (value === "0" || value === "1") {
    shown = value === "1";
    for (const l of listeners) l();
  }
});

export const memberColumn = {
  get: () => shown,
  toggle() {
    shown = !shown;
    void secureStorage.set(KEY, shown ? "1" : "0");
    for (const l of listeners) l();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useMemberColumn(): boolean {
  return useSyncExternalStore(memberColumn.subscribe, memberColumn.get);
}

/** Which channels have a member list (web canIHasSidebar: not Saved notes, not a DM) */
export function hasMemberList(type: string | undefined): boolean {
  return !!type && type !== "SavedMessages" && type !== "DirectMessage";
}

/**
 * The member list beside the chat (web MemberSidebar, 240 px, a hairline on
 * its start side). `overlay`: the tablet layout, where it lies over the
 * chat's end side on demand with the popover shadow (web: below the desktop
 * breakpoint side panels overlay the chat instead of squeezing it).
 */
export function MemberColumn({ channelId, serverId, overlay }: { channelId: string; serverId?: string; overlay?: boolean }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const reduce = useReduceMotion();
  // the panel comes in from the end edge (the left one in right-to-left)
  const rtl = isRTL();
  const enter = reduce ? FadeIn.duration(160) : (rtl ? SlideInLeft : SlideInRight).duration(220);
  const exit = reduce ? FadeOut.duration(160) : (rtl ? SlideOutLeft : SlideOutRight).duration(180);
  return (
    <Animated.View
      testID="member-column"
      accessibilityLabel={t`Member list`}
      entering={overlay ? enter : undefined}
      exiting={overlay ? exit : undefined}
      style={[
        {
          width: MEMBER_WIDTH,
          maxWidth: "100%",
          backgroundColor: palette.frame,
          borderStartWidth: 1,
          borderStartColor: palette.borderSubtle,
        },
        overlay
          ? {
              position: "absolute",
              top: 0,
              bottom: 0,
              end: 0,
              zIndex: 20,
              shadowColor: palette.shadow,
              shadowOpacity: 0.3,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 4 },
              elevation: 8,
            }
          : null,
      ]}
    >
      <View style={{ flex: 1 }}>{serverId ? <MemberList serverId={serverId} channelId={channelId} /> : <GroupMemberList channelId={channelId} />}</View>
    </Animated.View>
  );
}

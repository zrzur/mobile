import { type Href, router } from "expo-router";
import { Dimensions } from "react-native";

import { isWide } from "./useWide";

/**
 * Open a page from the side menu. On a phone it is pushed (Back returns to
 * the list); in the wide layout the list stays beside the page, so the page
 * takes the place of the one shown (web: a click in the sidebar changes the
 * page, history does not pile up behind it).
 */
export function openFromMenu(href: Href) {
  // read when tapped, so a window resized since the last render counts
  const { width, height } = Dimensions.get("window");
  if (isWide(width, height)) router.replace(href);
  else router.push(href);
}

/**
 * The Designs addresses (web Designs.tsx View) and the phone screen each
 * opens. Pure: the deep links and the screens share one reading.
 *
 *   /designs                 the sky and the whole wall
 *   /designs/<kind>          the wall, one kind (looks, decorations, nameplates,
 *                            effects, frames, colours, name, community)
 *   /designs/<design>        one design's page (look-…, decoration-…, an id)
 *   /designs/favourites      the designs you saved
 *   /designs/creators,       the creators' pages are gone (web, 2026-11-30):
 *   /designs/creator/<id>    an old link opens Designs; a creator's name
 *                            opens their profile
 *   /designs/studio          Creator Studio: a web page on a phone (its
 *                            tab opens STUDIO_URL in the browser), so the
 *                            address opens the gallery here
 */
import { isDesignSlug } from "./designSlug";
import { type WallFilter, isWallFilter } from "./gallery";
import { ART_ORIGIN } from "./style";

/** Creator Studio on the web: creators work there, a phone opens it in the browser */
export const STUDIO_URL = `${ART_ORIGIN}/designs/studio`;

/** The in-app path for what follows `/designs` in an address */
export function designsHref(rest: string[]): string {
  const [first] = rest;
  if (!first) return "/designs";
  if (first === "favourites") return `/designs/${first}`;
  if (isWallFilter(first) || isDesignSlug(first))
    return `/designs/${encodeURIComponent(first)}`;
  return "/designs";
}

/** What a `/designs/<slug>` screen shows */
export type SlugView =
  | { page: "wall"; filter: Exclude<WallFilter, "all"> }
  | { page: "design"; slug: string }
  | { page: "home" };

export function slugView(slug: string | undefined): SlugView {
  if (!slug) return { page: "home" };
  if (isWallFilter(slug))
    return { page: "wall", filter: slug as Exclude<WallFilter, "all"> };
  if (isDesignSlug(slug)) return { page: "design", slug };
  return { page: "home" };
}

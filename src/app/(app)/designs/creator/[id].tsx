import { Redirect } from "expo-router";

/** The creators' pages are gone (web, 2026-11-30): an old link opens Designs */
export default function DesignsCreatorPage() {
  return <Redirect href={"/designs" as never} />;
}

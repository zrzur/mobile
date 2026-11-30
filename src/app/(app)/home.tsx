import { router } from "expo-router";

import { ConversationList } from "@/ui/app/ConversationList";
import { MenuScreen } from "@/ui/app/MenuScreen";
import { useWide } from "@/ui/app/useWide";
import { HomePage } from "@/ui/home/HomePage";

/**
 * First screen after login. A phone: the rail and the Messages list. A
 * tablet: the list is in the side menu already, so the page beside it is
 * the web's Home (greeting, what is waiting, servers, friends online).
 */
export default function Home() {
  const wide = useWide();
  if (wide) return <HomePage />;
  return (
    <MenuScreen tab="messages">
      <ConversationList onAddFriend={() => router.push("/friends?add=1")} onCreateGroup={() => router.push("/new-group")} />
    </MenuScreen>
  );
}

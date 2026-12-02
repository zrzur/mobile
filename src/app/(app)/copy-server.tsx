import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme } from "@/theme/ThemeProvider";
import { ServerImportFlow } from "@/ui/invite/ServerImportFlow";

/** "Copy a server setup" from Discord (web: the create-server dialog's copy step) */
export default function CopyServer() {
  const { palette } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ServerImportFlow />
    </SafeAreaView>
  );
}

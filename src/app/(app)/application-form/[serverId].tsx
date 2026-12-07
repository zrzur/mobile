import { useLocalSearchParams } from "expo-router";

import { FormEditor } from "@/ui/applications/FormEditor";

/** Make an application form, or edit one (`id`) */
export default function ApplicationForm() {
  const { serverId, id } = useLocalSearchParams<{ serverId: string; id?: string }>();
  return <FormEditor serverId={serverId} formId={id || undefined} />;
}

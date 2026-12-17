import { App } from "@/components/App";
import { hasKey } from "@/lib/claude";

// Read the key when the page is opened, not when the app is built.
export const dynamic = "force-dynamic";

export default function Page() {
  return <App hasKey={hasKey()} />;
}

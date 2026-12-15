import Chat from "@/components/Chat";
import {
  KEEP_RECENT,
  MAX_INPUT_TOKENS,
  MAX_TOTAL_TOKENS,
  SUMMARIZE_EVERY,
} from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Chat
      maxInputTokens={MAX_INPUT_TOKENS}
      maxTotalTokens={MAX_TOTAL_TOKENS}
      summarizeEvery={SUMMARIZE_EVERY}
      keepRecent={KEEP_RECENT}
    />
  );
}

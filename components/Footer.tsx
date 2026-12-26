import type { RefObject, Dispatch, SetStateAction } from "react";

interface FooterProps {
  limitReached: boolean;
  maxTotalTokens: number;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  send: () => Promise<void>;
  busy: boolean;
  abortRef: RefObject<AbortController | null>;
  tooLong: boolean;
  maxInputTokens: number;
  inputEstimate: number;
}

function Footer({
  limitReached,
  maxTotalTokens,
  inputRef,
  input,
  setInput,
  send,
  busy,
  abortRef,
  tooLong,
  maxInputTokens,
  inputEstimate,
}: FooterProps) {
  return (
    <footer className="mx-auto w-full max-w-3xl px-4 pb-4">
      {limitReached && (
        <p className="mb-2 text-sm text-warn">
          You have used all {maxTotalTokens.toLocaleString()} tokens. Start a
          new chat to continue.
        </p>
      )}
      <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 focus-within:border-accent">
        <textarea
          ref={inputRef}
          value={input}
          rows={1}
          disabled={limitReached}
          placeholder="Write a message"
          aria-label="Message"
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 outline-none placeholder:text-muted disabled:opacity-50"
        />
        {busy ? (
          <button
            onClick={() => abortRef.current?.abort()}
            className="rounded-xl border border-ink px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Stop
          </button>
        ) : (
          <button
            onClick={() => void send()}
            disabled={!input.trim() || tooLong || limitReached}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Send
          </button>
        )}
      </div>
      <p
        className={`mt-1.5 text-xs tabular-nums ${tooLong ? "text-warn" : "text-muted"}`}
      >
        {tooLong
          ? `About ${inputEstimate} tokens. Shorten your message to ${maxInputTokens} or fewer.`
          : `Enter to send, Shift+Enter for a new line. Limit ${maxInputTokens} tokens per message.`}
      </p>
    </footer>
  );
}

export default Footer;

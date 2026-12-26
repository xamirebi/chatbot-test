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
  const disabled = !input.trim() || tooLong || limitReached;

  return (
    <footer className="sticky bottom-0 z-10 w-full border-t border-line/50 bg-surface/90 px-4 pb-4 pt-3 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-3xl">
        {limitReached && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
            <span className="font-semibold">!</span>
            <p>
              You've reached the {maxTotalTokens.toLocaleString()} token limit.
              Start a new chat to continue.
            </p>
          </div>
        )}

        <div
          className={`group flex items-end gap-3 rounded-2xl border bg-surface p-2.5 shadow-sm transition-all duration-200 ${
            tooLong
              ? "border-warn/60"
              : "border-line focus-within:border-accent focus-within:shadow-md focus-within:shadow-accent/5"
          }`}
        >
          <textarea
            ref={inputRef}
            value={input}
            rows={1}
            disabled={limitReached}
            placeholder="Message your AI assistant..."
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
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-6 text-ink outline-none placeholder:text-muted disabled:opacity-50"
          />

          {busy ? (
            <button
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop generating"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink transition hover:border-warn hover:bg-warn/10 hover:text-warn active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="size-3 rounded-sm bg-current" />
            </button>
          ) : (
            <button
              onClick={() => void send()}
              disabled={disabled}
              aria-label="Send message"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 19V5" />
                <path d="m5 12 7-7 7 7" />
              </svg>
            </button>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-3 px-1">
          <p className="text-[11px] text-muted">
            {tooLong
              ? `Message is too long. Maximum: ${maxInputTokens.toLocaleString()} tokens.`
              : "Enter to send · Shift + Enter for new line"}
          </p>

          <span
            className={`shrink-0 text-[11px] font-medium tabular-nums ${
              tooLong ? "text-warn" : "text-muted"
            }`}
          >
            {inputEstimate.toLocaleString()} / {maxInputTokens.toLocaleString()}
          </span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;

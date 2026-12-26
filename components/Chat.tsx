"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, StreamEvent } from "@/lib/types";
import ThemeToggle from "@/components/ThemeToggle";

interface Props {
  maxInputTokens: number;
  maxTotalTokens: number;
  summarizeEvery: number;
  keepRecent: number;
}

type Msg = ChatMessage & { id: string; kind?: undefined };
type Note = { id: string; kind: "note" | "error"; content: string };
type Item = Msg | Note;

const uid = () => Math.random().toString(36).slice(2);
const isMsg = (i: Item): i is Msg => i.kind === undefined;
const toApi = (m: Msg): ChatMessage => ({ role: m.role, content: m.content });
// Rough live estimate; the server does the exact count.
const estimateTokens = (s: string) => Math.ceil(s.length / 4);
const CHARS_PER_TICK = 5;
const TICK_MS = 30;
export default function Chat({
  maxInputTokens,
  maxTotalTokens,
  summarizeEvery,
  keepRecent,
}: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState("");
  const [contextStart, setContextStart] = useState(0);
  const [usage, setUsage] = useState({ input: 0, output: 0 });

  const turns = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const total = usage.input + usage.output;
  const limitReached = total >= maxTotalTokens;
  const inputEstimate = estimateTokens(input);
  const tooLong = inputEstimate > maxInputTokens;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items]);

  const addUsage = (i: number, o: number) =>
    setUsage((u) => ({ input: u.input + i, output: u.output + o }));

  const addNote = (kind: Note["kind"], content: string) =>
    setItems((prev) => [...prev, { id: uid(), kind, content }]);

  async function summarize(all: Msg[]) {
    const context = all.slice(contextStart);
    const older = context.slice(0, Math.max(0, context.length - keepRecent));
    if (older.length === 0) return;

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, messages: older.map(toApi) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Summarization failed");
      setSummary(data.summary);
      setContextStart(all.length - keepRecent);
      addUsage(data.input, data.output);
      addNote("note", "Earlier messages were summarized to save tokens.");
    } catch {
      // Non-fatal: the full context is simply kept
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy || limitReached || tooLong) return;

    setInput("");
    setBusy(true);

    const userMsg: Msg = { id: uid(), role: "user", content: text };
    const botId = uid();
    const base = items.filter(isMsg);
    const context = [...base, userMsg].slice(contextStart).map(toApi);

    setItems((prev) => [
      ...prev,
      userMsg,
      { id: botId, role: "assistant", content: "" },
    ]);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let reply = ""; // everything received from the server so far
    let shown = 0; // characters revealed on screen
    let streamDone = false;
    let failed = false;

    // Reveals `reply` gradually until the stream is finished and fully shown
    const reveal = new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (ctrl.signal.aborted) {
          clearInterval(timer);
          resolve();
          return;
        }
        if (shown < reply.length) {
          shown = Math.min(reply.length, shown + CHARS_PER_TICK);
          const text = reply.slice(0, shown);
          setItems((prev) =>
            prev.map((i) => (i.id === botId ? { ...i, content: text } : i)),
          );
        } else if (streamDone) {
          clearInterval(timer);
          resolve();
        }
      }, TICK_MS);
    });

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: context,
          summary,
          totalTokens: total,
        }),
        signal: ctrl.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error ?? `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as StreamEvent;
          if (ev.type === "delta") {
            reply += ev.text; // the timer above reveals it gradually
          } else if (ev.type === "usage") {
            addUsage(ev.input, ev.output);
          } else if (ev.type === "error") {
            throw new Error(ev.message);
          }
        }
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        reply = reply.slice(0, shown); // keep only what the user actually saw
      } else {
        failed = true;
        addNote(
          "error",
          e instanceof Error ? e.message : "Something went wrong.",
        );
      }
    } finally {
      streamDone = true;
    }

    await reveal;

    // Make sure the final text on screen matches what we keep in history
    setItems((prev) =>
      prev.map((i) => (i.id === botId ? { ...i, content: reply } : i)),
    );

    // Drop an empty assistant bubble (error or stopped before any text)
    if (!reply) {
      setItems((prev) => prev.filter((i) => i.id !== botId));
    }

    abortRef.current = null;
    setBusy(false);
    inputRef.current?.focus();

    if (!failed && reply) {
      turns.current += 1;
      if (turns.current % summarizeEvery === 0) {
        await summarize([
          ...base,
          userMsg,
          { id: botId, role: "assistant", content: reply },
        ]);
      }
    }
  }

  function reset() {
    abortRef.current?.abort();
    setItems([]);
    setSummary("");
    setContextStart(0);
    setUsage({ input: 0, output: 0 });
    turns.current = 0;
    setInput("");
  }

  const pct = Math.min(100, (total / maxTotalTokens) * 100);

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="shrink-0 whitespace-nowrap text-lg font-semibold tracking-tight">
              Chat bot
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div
              className="w-36"
              title={`${usage.input} input / ${usage.output} output tokens`}
            >
              <div className="flex justify-between text-xs text-muted tabular-nums">
                <span>Tokens used</span>
                <span>
                  {total.toLocaleString()} / {maxTotalTokens.toLocaleString()}
                </span>
              </div>
              <div
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={maxTotalTokens}
                aria-valuenow={total}
              >
                <div
                  className={`h-full transition-[width] ${pct > 85 ? "bg-warn" : "bg-accent"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
            <ThemeToggle />
            <button
              onClick={reset}
              className="shrink-0 whitespace-nowrap rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              New chat
            </button>
          </div>
        </div>
      </header>
      <main
        className="flex-1 overflow-y-auto scrollbar-gutter-both"
        aria-live="polite"
      >
        <div className="mx-auto w-full max-w-3xl px-4 py-6">
          {items.length === 0 ? (
            <div className="mt-16 max-w-md">
              <h2 className="text-2xl font-semibold tracking-tight">
                Ask anything to get started . . .
              </h2>
              {/* <p className="mt-2 text-muted">
                Messages are limited to {maxInputTokens} tokens. Every{" "}
                {summarizeEvery} turns, older messages are summarized so the
                conversation stays within budget.
              </p> */}
            </div>
          ) : (
            <ul className="space-y-5">
              {items.map((item) =>
                item.kind ? (
                  <li
                    key={item.id}
                    className={`border-t pt-2 text-center text-sm ${
                      item.kind === "error"
                        ? "border-warn text-warn"
                        : "border-line text-muted"
                    }`}
                  >
                    {item.content}
                  </li>
                ) : item.role === "user" ? (
                  <li key={item.id} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-paper">
                      {item.content}
                    </p>
                  </li>
                ) : (
                  <li key={item.id} className="max-w-[85%]">
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {item.content || (
                        <span className="text-muted">Thinking…</span>
                      )}
                    </p>
                  </li>
                ),
              )}
            </ul>
          )}
          <div ref={endRef} />
        </div>
      </main>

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
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, StreamEvent } from "@/lib/types";
import ThemeToggle from "@/components/ThemeToggle";
import ChatMessages from "./ChatMessages";
import Footer from "./Footer";

interface Props {
  maxInputTokens: number;
  maxTotalTokens: number;
  summarizeEvery: number;
  keepRecent: number;
}

type Msg = ChatMessage & { id: string; kind?: undefined };
type Note = { id: string; kind: "note" | "error"; content: string };
export type Item = Msg | Note;

const uid = () => crypto.randomUUID();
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
      <header className="sticky top-0 z-20 border-b border-line/70 bg-surface/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
          {/* Branding */}
          <div className="flex min-w-0 items-center gap-3">
            {/* <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white shadow-sm">
              <span className="text-lg font-bold">N</span>
            </div> */}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight text-ink">
                Chatbot
              </h1>
              <p className="text-xs text-muted">AI Assistant</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {/* Token usage */}
            <div
              className="hidden w-36 sm:block"
              title={`${usage.input} input / ${usage.output} output tokens`}
            >
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted tabular-nums">
                <span>Token usage</span>
                <span className="font-medium text-ink">
                  {total.toLocaleString()} / {maxTotalTokens.toLocaleString()}
                </span>
              </div>

              <div
                className="h-1.5 overflow-hidden rounded-full bg-line"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={maxTotalTokens}
                aria-valuenow={total}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pct > 85 ? "bg-warn" : "bg-accent"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="h-7 w-px bg-line hidden sm:block" />

            <ThemeToggle />

            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:opacity-90 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="text-lg leading-none">+</span>
              <span className="hidden sm:inline">New chat</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </div>
        {/* Mobile token usage */}
        <div className="px-4 pb-2 sm:hidden">
          {" "}
          <div className="mb-1 flex justify-between text-[10px] text-muted tabular-nums">
            {" "}
            <span>Token usage</span>{" "}
            <span>
              {total.toLocaleString()} / {maxTotalTokens.toLocaleString()}
            </span>{" "}
          </div>{" "}
          <div className="h-1 overflow-hidden rounded-full bg-line">
            {" "}
            <div
              className={`h-full transition-all ${pct > 85 ? "bg-warn" : "bg-accent"}`}
              style={{ width: `${pct}%` }}
            />{" "}
          </div>{" "}
        </div>{" "}
      </header>
      <main
        className="relative flex-1 overflow-y-auto scrollbar-gutter-both"
        aria-live="polite"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-8">
          {items.length === 0 ? (
            /* Welcome screen */
            <div className="flex flex-1 flex-col items-center justify-center pb-20 text-center">
              {/* <div className="mb-6 flex size-16 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <span className="text-3xl font-semibold">N</span>
              </div> */}

              <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                What can I help you with?
              </h2>

              <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
                Ask a question, explore an idea, or start a conversation.
              </p>

              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {[
                  "Explain a concept",
                  "Write some code",
                  "Brainstorm ideas",
                ].map((suggestion) => (
                  <span
                    key={suggestion}
                    className="rounded-full border border-line bg-surface px-4 py-2 text-xs text-muted transition hover:border-accent/50 hover:text-ink"
                  >
                    {suggestion}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            /* Conversation */
            <ul className="flex flex-col gap-6 pb-6">
              {items.map((item) => (
                <ChatMessages key={item.id} item={item} />
              ))}
            </ul>
          )}

          <div ref={endRef} />
        </div>
      </main>
      <Footer
        limitReached={limitReached}
        maxTotalTokens={maxTotalTokens}
        inputRef={inputRef}
        input={input}
        setInput={setInput}
        send={send}
        busy={busy}
        abortRef={abortRef}
        tooLong={tooLong}
        maxInputTokens={maxInputTokens}
        inputEstimate={inputEstimate}
      />
    </div>
  );
}

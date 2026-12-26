import { NextRequest } from "next/server";
import { getGroq } from "@/lib/groq";
import {
  MAX_INPUT_TOKENS,
  MAX_TOTAL_TOKENS,
  MODEL,
  SYSTEM_PROMPT,
} from "@/lib/config";
import { countTokens } from "@/lib/tokens";
import { parseMessages } from "@/lib/validate";
import type { StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!process.env.GROQ_API_KEY) {
    return fail("GROQ_API_KEY is not set. Add it to .env.local.", 500);
  }

  const body = await req.json().catch(() => null);
  const messages = parseMessages(body?.messages);
  const summary: string | undefined =
    typeof body?.summary === "string" && body.summary
      ? body.summary
      : undefined;
  const totalTokens = Number(body?.totalTokens ?? 0);

  const last = messages?.at(-1);
  if (!messages || !last || last.role !== "user") {
    return fail(
      "Invalid request: expected messages ending with a user turn.",
      400,
    );
  }

  const inputTokens = countTokens(last.content);
  if (inputTokens > MAX_INPUT_TOKENS) {
    return fail(
      `Input too long (${inputTokens} tokens). Limit is ${MAX_INPUT_TOKENS} tokens.`,
      413,
    );
  }
  if (totalTokens >= MAX_TOTAL_TOKENS) {
    return fail(
      `Token limit of ${MAX_TOTAL_TOKENS} reached. Start a new chat.`,
      429,
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));

      try {
        const upstream = await getGroq().chat.completions.create(
          {
            model: MODEL,
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              ...(summary
                ? [
                    {
                      role: "system" as const,
                      content: `Summary of the conversation so far: ${summary}`,
                    },
                  ]
                : []),
              ...messages,
            ],
            temperature: 2,
            stream: true,
            reasoning_effort: "low",
            stream_options: { include_usage: true },
          },
          { signal: req.signal },
        );

        let input = 0;
        let output = 0;

        for await (const chunk of upstream) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) send({ type: "delta", text });

          // Groq reports usage either on the chunk or under x_groq
          const usage =
            chunk.usage ??
            (chunk as { x_groq?: { usage?: typeof chunk.usage } }).x_groq
              ?.usage;
          if (usage) {
            input = usage.prompt_tokens;
            output = usage.completion_tokens;
          }
        }

        send({ type: "usage", input, output });
      } catch (err) {
        if (!req.signal.aborted) {
          send({
            type: "error",
            message: err instanceof Error ? err.message : "Upstream error",
          });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "Content-Encoding": "none",
    },
  });
}

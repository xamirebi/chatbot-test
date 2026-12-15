import { NextRequest } from "next/server";
import { getGroq } from "@/lib/groq";
import { MODEL, SUMMARY_PROMPT } from "@/lib/config";
import { parseMessages } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const messages = parseMessages(body?.messages);
  const previous: string | undefined =
    typeof body?.summary === "string" && body.summary
      ? body.summary
      : undefined;

  if (!messages || messages.length === 0) {
    return Response.json({ error: "Nothing to summarize." }, { status: 400 });
  }

  // Fold the previous summary and the older messages into one transcript
  const transcript = messages
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  try {
    const res = await getGroq().chat.completions.create({
      model: MODEL,
      temperature: 0.5,
      messages: [
        { role: "system", content: SUMMARY_PROMPT },
        {
          role: "user",
          content:
            (previous ? `Earlier summary: ${previous}\n\n` : "") +
            `Conversation:\n${transcript}`,
        },
      ],
    });

    return Response.json({
      summary: res.choices[0]?.message?.content?.trim() ?? "",
      input: res.usage?.prompt_tokens ?? 0,
      output: res.usage?.completion_tokens ?? 0,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Summarization failed" },
      { status: 502 },
    );
  }
}

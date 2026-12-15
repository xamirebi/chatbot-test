# Chat bot (Next.js)

A Next.js + TypeScript + Tailwind port of the Python Groq chat bot.

## Run

```bash
npm install
cp .env.example .env.local   # add your GROQ_API_KEY
npm run dev
```

Open http://localhost:3000.

## How the Python script maps over

| Python | Next.js |
| --- | --- |
| `ChatBot.bot()` streaming | `app/api/chat/route.ts` streams NDJSON events; `components/Chat.tsx` renders them |
| `summarize()` every 6 turns | `app/api/summarize/route.ts`, triggered by the client every 6 turns; the last 6 messages are kept verbatim |
| Input token limit | Checked server-side with `gpt-tokenizer`, with a live estimate in the UI |
| Total token limit | Tracked from API usage; the UI shows a meter and locks input at the limit |
| `.env` / API key | Server only (`GROQ_API_KEY` in `.env.local`) |

Limits live in `lib/config.ts` and can be overridden with `MAX_INPUT_TOKENS` and `MAX_TOTAL_TOKENS`.

## Notes

- Conversation state lives in the browser, so the total-token limit is a demo-level guard. For real enforcement, store usage per user or session on the server.
- The summary now covers everything older than the last 6 messages, plus any previous summary.

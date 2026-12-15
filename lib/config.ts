export const MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";

export const SYSTEM_PROMPT =
  "You are a helpful assistant. keep your responses concise and informative and avoid unnecessary details.";

export const SUMMARY_PROMPT =
  "You are a helpful assistant. Summarize the conversation so far in a concise manner.";

// Limits (the original script used tiny values for testing; these are configurable)
export const MAX_INPUT_TOKENS = Number(process.env.MAX_INPUT_TOKENS ?? 300);
export const MAX_TOTAL_TOKENS = Number(process.env.MAX_TOTAL_TOKENS ?? 20000);

// Summarize every N turns, keeping the last K messages verbatim
export const SUMMARIZE_EVERY = 6;
export const KEEP_RECENT = 6;

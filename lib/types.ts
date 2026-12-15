export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

/** Newline-delimited JSON events streamed from /api/chat */
export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "usage"; input: number; output: number }
  | { type: "error"; message: string };

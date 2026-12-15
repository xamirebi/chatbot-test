import { encode } from "gpt-tokenizer";

/** Server-side token count (o200k tokenizer, the family used by gpt-oss). */
export function countTokens(text: string): number {
  return encode(text).length;
}

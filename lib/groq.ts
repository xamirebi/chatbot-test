import OpenAI from "openai";

let client: OpenAI | null = null;

// Created on first use so a missing key surfaces as a normal API error
export function getGroq(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
    });
  }
  return client;
}

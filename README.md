AI Chatbot

Live Demo: https://chatbot-test-nt8r.onrender.com/

A simple AI chatbot built with Next.js, TypeScript, and Tailwind CSS, using the Groq API for generating responses.

The main goal of this project was to experiment with LLM integration, streaming responses, and managing conversation history without sending the entire chat to the model every time.

Features

- Real-time streaming responses.
- Automatic conversation summarization every 6 messages.
- Keeps recent messages while using summaries to preserve older conversation context.
- Token usage tracking and limits.
- Live token estimation while typing.
- Light and dark themes.
- Responsive chat interface.
- Ability to stop an ongoing response.

Tech Stack

- Next.js
- React
- TypeScript
- Tailwind CSS
- Groq API
- gpt-tokenizer

How it works

When a message is sent, it's passed to the backend, which sends the conversation to the Groq API and streams the response back to the frontend.

One thing I wanted to work on was conversation history management. Instead of sending every previous message with each request, the application periodically summarizes older messages.

Every 6 new messages, a separate LLM call generates an updated summary. The most recent messages are kept as they are, while the older conversation is represented by the summary. This helps reduce token usage without losing the overall context of the conversation.

The app also tracks token usage and has configurable limits to prevent conversations from exceeding the allowed usage.

Running Locally

Clone the repository:

git clone https://github.com/xamirebi/chatbot-test.git
cd chatbot-test

Install dependencies:

npm install

Create a ".env.local" file in the root directory and add your Groq API key:

GROQ_API_KEY=your_api_key

Start the development server:

npm run dev

Open http://localhost:3000 to use the application.

Author

Amir-Hossein Seyed Ebrahimi

"GitHub" (https://github.com/xamirebi)
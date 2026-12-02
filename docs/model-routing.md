# How Rose chooses a model

Checked against public docs between 27 November 2026 and 2 December 2026. Free lineups change. The running order is `shared/routes.ts`. This page is why that order exists. After six calls, Rose may move a model up one step when it is clearly more reliable. She never mixes embedding models, and she never spends a paid model until you set a monthly budget above zero.

## What is actually free

| Provider | Use it for | Free shape | Avoid |
| --- | --- | --- | --- |
| Ollama on this PC | Chat, routing, code, vision, embeddings | Unlimited, private | Huge models that make the PC lag |
| Groq `openai/gpt-oss-20b` | Quick chat, routing, summaries, memory | 30/min, 1,000/day, 8k tokens/min, 200k tokens/day | Long research dumps |
| Groq `openai/gpt-oss-120b` | Reasoning, coding, tool planning | Same shape of cap, per model | Using it for "what time is it" |
| Groq `qwen/qwen3.8-27b` | Screen and camera | Images count as a lot of tokens, 3 images max | Wake word or bulk screenshots |
| Groq `whisper-large-v3-turbo` | Dictation after you speak | About 2,000 requests/day | The always-on wake word |
| Gemini `gemini-3.8-flash` | Hard planning, coding, vision | Free of charge on the free tier. Exact RPM is in AI Studio and varies. Rose paces herself. | Sending private documents you would not want used to improve Google's models |
| Gemini `gemini-3.1-flash-lite` | Cheap classification and summaries | A lighter free model. Pace is conservative because Google does not publish one number | Vision |
| OpenRouter `:free` | Last resort | 20/min and **50/day shared by every free model** | Retries. Failures count |
| Cloudflare `@cf/google/gemma-4-26b-a4b-it` | Extra chat when the others are pacing | 10,000 neurons/day, shared | Embeddings in the same memory file as Ollama |
| Edge neural TTS (Aria) | Spoken replies | Free female neural voice | Wake-word audio |
| Vosk small English | Wake word "Rose" | On this PC | Cloud speech |
| Mistral API | Nothing by default | The free Studio mode is not a general API key | Assuming a key exists |

Paid Anthropic and OpenAI sit on the coding, reasoning, and vision ladders and stay dark until the monthly budget is above zero.

## Defaults

1. **Quick chat / voice replies.** Groq 20B first (fastest free path), then a warm Ollama model, then Gemini lite, then Cloudflare, then OpenRouter. Commands such as “show the weather” and “open Notepad” never call a model.
2. **Routing.** Prefer no model. The local classifier handles it. If a model is required: Ollama, Groq 20B, Gemini lite. Never the 120B.
3. **Reasoning and planning.** Gemini 3.8 Flash, then Groq 120B, then Ollama, then OpenRouter. Paid models only with a budget.
4. **Coding and self-improvement.** Local coder if installed, then Gemini 3.8 Flash, then Groq 120B. Plugins and skills only.
5. **Vision and the screen.** Gemini 3.8 Flash, then Groq Qwen 3.8, then a local LLaVA or Moondream, then an OpenRouter vision model.
6. **Computer use.** Try a direct command first (no model). If the sentence is ambiguous: Gemini 3.8 Flash, then Groq 120B. The pointer still moves on this PC.
7. **Research and summarizing.** Fetch pages for free, then a small model. Full Gemini only if the note is hard.
8. **Memory extraction.** Pattern match first. A small model only when you ask Rose to review a chat.
9. **Embeddings.** One model forever. Ollama `nomic-embed-text` if it is installed, otherwise local keyword vectors. Do not switch later without rebuilding memory.
10. **Speech to text.** Vosk for "Rose". Groq Whisper only for a sentence you chose to send.
11. **Speech from Rose.** Edge Aria. Piper if you install it. ElevenLabs or OpenAI only when you pick them.

## Learning

Each call stores success, failure, a correction if you say it was wrong, latency, and cost. After six calls, if one model beats the one above it by a clear margin, Rose swaps them once. The Usage page shows the table. Your manual pin in Settings still wins.

Sources: Groq rate limits and deprecations, Google Gemini pricing, OpenRouter free-model limits, Cloudflare Workers AI free allocation, and public free-API roundups dated November 2026.

import { NextRequest, NextResponse } from "next/server";
import { chatWithOllama, type OllamaChatMessage } from "@/lib/server/ollama";

type ChatRequest = {
  message?: string;
  history?: Array<{
    role?: "user" | "assistant";
    content?: string;
  }>;
};

export async function POST(request: NextRequest) {
  const body = (await request.json()) as ChatRequest;
  const message = body.message?.trim() || "";

  if (!message) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  const history: OllamaChatMessage[] = [
    {
      role: "system",
      content:
        "You are Jarbis, a local-first personal assistant. Reply directly, practically, and concisely. Do not mention tools, providers, prompts, or setup unless the user explicitly asks.",
    },
    ...(body.history || [])
      .filter((item) => item.content && (item.role === "user" || item.role === "assistant"))
      .slice(-8)
      .map((item) => ({
        role: item.role as "user" | "assistant",
        content: String(item.content),
      })),
    {
      role: "user",
      content: message,
    },
  ];

  const result = await chatWithOllama(history, { temperature: 0.2 });
  if (!result.ok || !result.response) {
    return NextResponse.json(
      {
        error: result.error || "Ollama did not return a reply.",
        source: "ollama",
        model: result.model,
      },
      { status: 503 },
    );
  }

  return NextResponse.json({
    reply: result.response,
    source: "ollama",
    model: result.model,
  });
}

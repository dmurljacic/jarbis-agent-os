"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/app/page-header";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { sendChat, type ChatMessage } from "@/lib/chat";

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "I’m ready. Ask about planning, recipes, groceries, tasks, money, or anything else you want Jarbis to help with.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [providerLabel, setProviderLabel] = useState("Ollama");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const inputRef = useRef<HTMLInputElement>(null);

  const canSend = useMemo(() => input.trim().length > 0 && !loading, [input, loading]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();

    const trimmed = input.trim();
    if (!trimmed || loading) {
      return;
    }

    const userMessage: ChatMessage = {
      role: "user",
      content: trimmed,
    };
    const nextMessages = [...messages, userMessage];

    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    setMessage("");

    try {
      const data = await sendChat(trimmed, messages);
      setProviderLabel(`Ollama · ${data.model}`);
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: data.reply,
        },
      ]);
      setMessage("Local model reply received.");
      setMessageTone("success");
    } catch (error) {
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: "I couldn’t get a reply from the local model. Check Ollama in Settings and try again.",
        },
      ]);
      setMessage(error instanceof Error ? error.message : "Failed to reach the local model.");
      setMessageTone("error");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ask"
        title="Chat with Jarbis"
        description="This page now talks to the app’s Ollama-backed chat route instead of a separate hardcoded backend URL."
        actions={<div className="text-sm text-muted-foreground">{providerLabel}</div>}
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">Conversation</CardTitle>
          <CardDescription>Messages stay local to this session and are sent to your configured Ollama model.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-h-[58vh] space-y-4 overflow-y-auto rounded-2xl border border-border bg-background p-3 sm:max-h-[60vh] sm:p-4">
            {messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${idx}`}
                className={`max-w-[95%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[90%] ${
                  msg.role === "user"
                    ? "ml-auto bg-primary text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}
              >
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-70">
                  {msg.role === "user" ? "You" : "Jarbis"}
                </div>
                <div>{msg.content}</div>
              </div>
            ))}

            {loading ? (
              <div className="max-w-[90%] rounded-2xl bg-muted px-4 py-3 text-sm text-foreground">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-70">Jarbis</div>
                <div>Thinking with your local model…</div>
              </div>
            ) : null}
          </div>

          <form onSubmit={onSubmit} className="safe-bottom-padding flex flex-col gap-3 md:flex-row">
            <Input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask Jarbis something..."
              className="h-12 flex-1 rounded-2xl text-base"
            />
            <Button type="submit" disabled={!canSend} className="h-12 rounded-2xl px-6 text-base">
              {loading ? "Sending..." : "Send"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
export const dynamic = "force-dynamic";

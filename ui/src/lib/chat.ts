export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function sendChat(message: string, history: ChatMessage[]) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message,
      history,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    let parsedError = "Failed to reach Jarbis backend";

    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) {
        parsedError = parsed.error;
      }
    } catch {
      if (text) {
        parsedError = text;
      }
    }

    throw new Error(parsedError);
  }

  return (await res.json()) as { reply: string; source: string; model: string };
}

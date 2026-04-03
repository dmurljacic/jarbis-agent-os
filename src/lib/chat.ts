export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function sendChat(message: string, history: ChatMessage[]) {
  const res = await fetch("http://127.0.0.1:8000/chat", {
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
    throw new Error("Failed to reach Jarbis backend");
  }

  return (await res.json()) as { reply: string };
}
